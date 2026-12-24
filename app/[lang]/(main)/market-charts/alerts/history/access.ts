import {
  getCurrentMe,
  getCurrentDashboardEntry,
} from "@/app/lib/permissions-server"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import { ownerSchema, type Owner } from "./contract"

export async function alertPath(owner: Owner) {
  const parsed = ownerSchema.safeParse(owner)
  if (!parsed.success) return null
  const me = await getCurrentMe()
  // A temporary /me outage must not revoke the session or discard an open draft.
  if (!me && (await getCurrentDashboardEntry()).kind === "connection-error")
    throw new Error("Profile unavailable")
  if (
    !me ||
    me.id !== parsed.data.userId ||
    me.currentWorkspace?.id !== parsed.data.workspaceId ||
    !canAccessMarketChartWorkbench(me.permissions)
  )
    return null
  return "/market-charts/workspaces/" + me.currentWorkspace.id + "/alerts"
}

export function denied(error: unknown) {
  return (
    error instanceof Object &&
    "status" in error &&
    [401, 403, 404].includes(Number(error.status))
  )
}
