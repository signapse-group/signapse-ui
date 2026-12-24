"use server"
import { z } from "zod"
import { previewSchema } from "./conditions/reading"
import { fetchAuthenticatedWithStatus } from "@/app/api/auth/action"
import {
  getCurrentMe,
  getCurrentPermissions,
  getCurrentWorkspaceSummary,
} from "@/app/lib/permissions-server"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import {
  createSchema,
  conditionSchema,
  expirySchema,
  type ExpirationInput,
  responseSchema,
  usageSchema,
  rejectionSchema,
  toRow,
  newerAlert,
  type CreateRequest,
} from "./contract"

async function allowed(workspaceId: number, expectedUserId?: number) {
  if (
    expectedUserId !== undefined &&
    (!Number.isSafeInteger(expectedUserId) ||
      expectedUserId <= 0 ||
      (await getCurrentMe())?.id !== expectedUserId)
  )
    return false
  return (
    Number.isSafeInteger(workspaceId) &&
    workspaceId > 0 &&
    (await getCurrentWorkspaceSummary())?.id === workspaceId &&
    canAccessMarketChartWorkbench(await getCurrentPermissions())
  )
}
function path(id: number) {
  return "/market-charts/workspaces/" + id + "/alerts"
}
function failure(error: unknown) {
  const status =
    error instanceof Object && "status" in error ? error.status : null
  return status === 404
    ? "unavailable"
    : status === 401 || status === 403
      ? "permission"
      : "error"
}
export async function loadAlerts(
  workspaceId: number,
  detailId?: number,
  expectedUserId?: number
) {
  try {
    if (!(await allowed(workspaceId, expectedUserId)))
      return { kind: "permission" } as const
    const url = path(workspaceId)
    if (
      detailId !== undefined &&
      (!Number.isSafeInteger(detailId) || detailId <= 0)
    )
      return { kind: "unavailable" } as const
    const urls = [url, url + "/usage"]
    if (detailId) urls.push(url + "/" + detailId)
    const reads = await Promise.allSettled(
      urls.map((p) =>
        fetchAuthenticatedWithStatus<unknown>(p, {
          method: "GET",
          cache: "no-store",
        })
      )
    )
    // A transport failure must not mask a concurrent denial or out-of-scope id.
    const errors = reads.map((read) =>
      failure(read.status === "rejected" ? read.reason : read.value)
    )
    if (errors.includes("permission")) return { kind: "permission" } as const
    if (errors.includes("unavailable")) return { kind: "unavailable" } as const
    const [list, usage, detail] = reads.map((read) =>
      read.status === "fulfilled" && read.value.status === 200
        ? read.value
        : undefined
    )
    const records = list && responseSchema.array().parse(list.data)
    const item = detail && responseSchema.parse(detail.data)
    if (
      records?.some((row) => row.workspaceId !== workspaceId) ||
      (item && (item.workspaceId !== workspaceId || item.id !== detailId))
    )
      return { kind: "unavailable" } as const
    if (!records || !usage || (detailId && !item))
      return { kind: "error" } as const
    const rows = records.map(toRow)
    if (item) {
      const index = records.findIndex((row) => row.id === detailId)
      if (index < 0) return { kind: "unavailable" } as const
      rows[index] = newerAlert(rows[index], toRow(item))
    }
    const { active, limit, workspaceName } = usageSchema.parse(usage.data)
    return {
      kind: "ready" as const,
      rows,
      usage: { workspace: workspaceName, active, limit },
    }
  } catch (error) {
    return { kind: failure(error) } as const
  }
}
const slotSchema = z.object({
  alert: responseSchema,
  paused: responseSchema.nullish(),
  usage: usageSchema,
})
const invalid = { kind: "INVALID_FIELD", field: "body" } as const
const unknownResult = { kind: "unknown" } as const
const validId = (n: number) => Number.isSafeInteger(n) && n > 0
function writeFailure(error: unknown) {
  const kind = failure(error)
  return { kind: kind === "error" ? "unknown" : kind } as const
}
function rejection(data: unknown) {
  const { code, field } = rejectionSchema.parse(data)
  return { kind: code, field } as const
}
function setExpiration(
  query: URLSearchParams,
  { expiration, expiresAt }: Partial<ExpirationInput>
) {
  if (expiration) query.set("expiration", expiration)
  if (expiresAt) query.set("expiresAt", expiresAt)
}
function queryString(query: URLSearchParams) {
  return query.size ? "?" + query : ""
}
type SaveOptions =
  { id: number; revision: number } | { slot: "paused" | number }
async function save(
  workspaceId: number,
  input: CreateRequest,
  options?: SaveOptions,
  expectedUserId?: number
) {
  const parsed = createSchema.safeParse(input)
  if (!parsed.success) return invalid
  const update = options && "id" in options ? options : undefined
  const slot = options && "slot" in options ? options.slot : undefined
  if (update && (!validId(update.id) || !validId(update.revision)))
    return invalid
  if (typeof slot === "number" && !validId(slot)) return invalid
  const { expiration, expiresAt, ...body } = parsed.data
  const query = new URLSearchParams()
  if (update) query.set("revision", String(update.revision))
  if (typeof slot === "number") query.set("pauseAlertId", String(slot))
  setExpiration(query, { expiration, expiresAt })
  try {
    if (!(await allowed(workspaceId, expectedUserId)))
      return { kind: "permission" } as const
    const suffix = update ? "/" + update.id : slot ? "/slot" : ""
    const { status, data } = await fetchAuthenticatedWithStatus<unknown>(
      path(workspaceId) + suffix + queryString(query),
      {
        method: update ? "PUT" : "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      update ? [409, 422] : [422]
    )
    if (status === 422) return rejection(data)
    const swapped = slot && status === 201 ? slotSchema.parse(data) : undefined
    const record = swapped?.alert ?? responseSchema.parse(data)
    const duplicate = update ? status === 409 : status === 200
    if (
      record.workspaceId !== workspaceId ||
      record.assetId !== body.assetId ||
      JSON.stringify(record.condition) !== JSON.stringify(body.condition)
    )
      return unknownResult
    if (duplicate) {
      if (
        record.status !== "ACTIVE" ||
        record.id === slot ||
        record.id === update?.id
      )
        return unknownResult
      return { kind: "duplicate", row: toRow(record) } as const
    }
    if (
      record.frequency !== body.frequency ||
      record.cooldownMinutes !== (body.cooldownMinutes ?? null) ||
      ((!update || body.telegram !== undefined) &&
        record.telegram !== (body.telegram ?? false)) ||
      (expiration && record.expiration !== expiration)
    )
      return unknownResult
    if (update) {
      if (
        status !== 200 ||
        record.id !== update.id ||
        record.revision < update.revision
      )
        return unknownResult
      return { kind: "saved", row: toRow(record) } as const
    }
    if (
      status !== 201 ||
      record.status !== (slot === "paused" ? "PAUSED" : "ACTIVE")
    )
      return unknownResult
    if (
      typeof slot === "number" &&
      (swapped?.paused?.id !== slot ||
        swapped.paused.status !== "PAUSED" ||
        swapped.paused.workspaceId !== workspaceId ||
        record.id === slot)
    )
      return unknownResult
    if (slot === "paused" && swapped?.paused) return unknownResult
    return { kind: "created", row: toRow(record) } as const
  } catch (error) {
    return writeFailure(error)
  }
}
export async function createAlert(
  workspaceId: number,
  input: CreateRequest,
  slot?: "paused" | number,
  expectedUserId?: number
) {
  if (slot !== undefined && slot !== "paused" && !validId(slot)) return invalid
  return save(
    workspaceId,
    input,
    slot === undefined ? undefined : { slot },
    expectedUserId
  )
}
export async function updateAlert(
  workspaceId: number,
  id: number,
  revision: number,
  input: CreateRequest,
  expectedUserId?: number
) {
  return save(workspaceId, input, { id, revision }, expectedUserId)
}
type Transition = "pause" | "resume" | "reactivate" | "delete"
async function changeStatus(
  workspaceId: number,
  id: number,
  revision: number,
  action: Transition | "renew",
  confirmDuplicate: boolean,
  expiry?: ExpirationInput,
  expectedUserId?: number
) {
  if (!validId(id) || !validId(revision)) return invalid
  const query = new URLSearchParams({ revision: String(revision) })
  if (expiry) setExpiration(query, expiry)
  if (confirmDuplicate && (action === "resume" || action === "reactivate"))
    query.set("confirmDuplicate", "true")
  const remove = action === "delete"
  try {
    if (!(await allowed(workspaceId, expectedUserId)))
      return { kind: "permission" } as const
    const { status, data } = await fetchAuthenticatedWithStatus<unknown>(
      path(workspaceId) + "/" + id + (remove ? "" : "/" + action) + "?" + query,
      { method: remove ? "DELETE" : "POST", cache: "no-store" },
      [409, 422]
    )
    if (status === 422) return rejection(data)
    if (remove)
      return status === 204 ? ({ kind: "deleted" } as const) : unknownResult
    const renewal = action === "renew" ? slotSchema.parse(data) : undefined
    if (renewal?.paused) return unknownResult
    const record = renewal?.alert ?? responseSchema.parse(data)
    if (
      renewal &&
      (record.revision <= revision || record.expiration !== expiry?.expiration)
    )
      return unknownResult
    if (record.workspaceId !== workspaceId) return unknownResult
    if (
      status === 409 &&
      record.id !== id &&
      record.status === "ACTIVE" &&
      (action === "resume" || action === "reactivate")
    )
      return { kind: "duplicate", row: toRow(record) } as const
    if (
      status !== 200 ||
      record.id !== id ||
      record.revision < revision ||
      record.status !==
        (action === "pause" || action === "renew" ? "PAUSED" : "ACTIVE")
    )
      return unknownResult
    return { kind: "saved", row: toRow(record) } as const
  } catch (error) {
    return writeFailure(error)
  }
}
export async function transitionAlert(
  workspaceId: number,
  id: number,
  revision: number,
  action: Transition,
  confirmDuplicate = false,
  expectedUserId?: number
) {
  if (
    !["pause", "resume", "reactivate", "delete"].includes(action) ||
    typeof confirmDuplicate !== "boolean"
  )
    return invalid
  return changeStatus(
    workspaceId,
    id,
    revision,
    action,
    confirmDuplicate,
    undefined,
    expectedUserId
  )
}
export async function renewAlert(
  workspaceId: number,
  id: number,
  revision: number,
  expiry: ExpirationInput,
  expectedUserId?: number
) {
  const parsed = expirySchema.safeParse(expiry)
  if (!parsed.success || parsed.data.expiration === "NEVER") return invalid
  return changeStatus(
    workspaceId,
    id,
    revision,
    "renew",
    false,
    parsed.data,
    expectedUserId
  )
}

export async function previewAlert(
  workspaceId: number,
  assetId: number,
  draftId: string,
  revision: number,
  input: CreateRequest["condition"],
  expectedUserId?: number
) {
  const condition = conditionSchema.safeParse(input)
  if (
    !condition.success ||
    !validId(assetId) ||
    !validId(revision) ||
    !z.uuid().safeParse(draftId).success
  )
    return invalid
  try {
    if (!(await allowed(workspaceId, expectedUserId)))
      return { kind: "permission" } as const
    const query = new URLSearchParams({
      assetId: String(assetId),
      draftId,
      revision: String(revision),
    })
    const { status, data } = await fetchAuthenticatedWithStatus<unknown>(
      path(workspaceId) + "/preview?" + query,
      {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(condition.data),
      },
      [422]
    )
    if (status === 422) return rejection(data)
    const sample = previewSchema.parse(data)
    if (
      status !== 200 ||
      sample.draftId !== draftId ||
      sample.revision !== revision
    )
      return { kind: "error" } as const
    return { kind: "ready", sample } as const
  } catch (error) {
    return { kind: failure(error) } as const
  }
}
