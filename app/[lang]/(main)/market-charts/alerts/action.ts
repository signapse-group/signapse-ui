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
  return status === 401 || status === 403 ? "permission" : "error"
}
export async function loadAlerts(workspaceId: number) {
  try {
    if (!(await allowed(workspaceId))) return { kind: "permission" } as const
    const url = path(workspaceId)
    const [list, usage] = await Promise.all(
      [url, url + "/usage"].map((p) =>
        fetchAuthenticatedWithStatus<unknown>(p, {
          method: "GET",
          cache: "no-store",
        })
      )
    )
    if (list.status !== 200 || usage.status !== 200)
      return { kind: "error" } as const
    const records = responseSchema.array().parse(list.data)
    if (records.some((row) => row.workspaceId !== workspaceId))
      return { kind: "error" } as const
    const { active, limit, workspaceName } = usageSchema.parse(usage.data)
    return {
      kind: "ready" as const,
      rows: records.map(toRow),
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
      JSON.stringify(record.condition) !== JSON.stringify(body.data.condition)
    )
      return { kind: "unknown" } as const
    return {
      kind: status === 201 ? ("created" as const) : ("duplicate" as const),
      row: toRow(record),
    }
  } catch (error) {
    return {
      kind:
        failure(error) === "permission"
          ? ("permission" as const)
          : ("unknown" as const),
    }
  }
}
