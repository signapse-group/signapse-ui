"use server"
import { fetchAuthenticatedWithStatus } from "@/app/api/auth/action"
import {
  getCurrentPermissions,
  getCurrentWorkspaceSummary,
} from "@/app/lib/permissions-server"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import {
  createSchema,
  responseSchema,
  usageSchema,
  rejectionSchema,
  toRow,
  newerAlert,
  type CreateRequest,
} from "./contract"

async function allowed(workspaceId: number) {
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
export async function loadAlerts(workspaceId: number, detailId?: number) {
  try {
    if (!(await allowed(workspaceId))) return { kind: "permission" } as const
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
export async function createAlert(workspaceId: number, input: CreateRequest) {
  const body = createSchema.safeParse(input)
  if (!body.success) return { kind: "INVALID_FIELD", field: "body" } as const
  try {
    if (!(await allowed(workspaceId))) return { kind: "permission" } as const
    const { status, data } = await fetchAuthenticatedWithStatus<unknown>(
      path(workspaceId),
      {
        method: "POST",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body.data),
      },
      [422]
    )
    if (status === 422) {
      const rejection = rejectionSchema.parse(data)
      return { kind: rejection.code, field: rejection.field } as const
    }
    const record = responseSchema.parse(data)
    if (
      (status !== 200 && status !== 201) ||
      record.workspaceId !== workspaceId ||
      record.assetId !== input.assetId ||
      record.status !== "ACTIVE" ||
      (status === 201 &&
        (record.frequency !== body.data.frequency ||
          record.cooldownMinutes !== (body.data.cooldownMinutes ?? null))) ||
      JSON.stringify(record.condition) !== JSON.stringify(body.data.condition)
    )
      return { kind: "unknown" } as const
    return {
      kind: status === 201 ? ("created" as const) : ("duplicate" as const),
      row: toRow(record),
    }
  } catch (error) {
    const kind = failure(error)
    return { kind: kind === "error" ? "unknown" : kind } as const
  }
}
