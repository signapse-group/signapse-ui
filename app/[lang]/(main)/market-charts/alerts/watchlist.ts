"use server"

import { z } from "zod"
import { fetchAuthenticatedWithStatus } from "@/app/api/auth/action"
import { getUsageLimits } from "@/app/api/usage-limits/action"
import { getMe } from "@/app/api/user/action"
import { canAccessMarketChartWorkbench } from "@/app/lib/market-charts/permissions"
import { hasPermission } from "@/app/lib/permissions"
import { buildPageParams } from "@/app/lib/utils"

const id = z.number().int().positive()
const profile = z.object({
  id,
  currentWorkspace: z.object({ id }).nullable(),
  permissions: z.array(z.string()),
})
const pageSchema = z.object({
  content: z.array(z.object({ assetId: id })),
  number: z.number().int().nonnegative(),
  totalPages: z.number().int().nonnegative(),
})

// GET /watchlists follows the current workspace, unlike PUT which names it.
// Check scope on both sides of the read and before confirming navigation.
async function scope(workspaceId: number, userId: number) {
  const me = profile.parse(await getMe())
  if (
    me.id !== userId ||
    me.currentWorkspace?.id !== workspaceId ||
    !canAccessMarketChartWorkbench(me.permissions)
  )
    return null
  return {
    canReadAsset: hasPermission(me.permissions, "asset:read"),
    canCreateWatchlist: hasPermission(me.permissions, "watchlist:create"),
    canDeleteWatchlist: hasPermission(me.permissions, "watchlist:delete"),
  }
}

async function contains(assetId: number) {
  for (let page = 0; ; page++) {
    const params = buildPageParams({
      page,
      size: 100,
      sort: [{ field: "id", direction: "asc" }],
    })
    const result = await fetchAuthenticatedWithStatus<unknown>(
      "/watchlists?" + params,
      {
        method: "GET",
        cache: "no-store",
      }
    )
    if (result.status !== 200) throw result
    const data = pageSchema.parse(result.data)
    if (data.number !== page) throw new Error("Unexpected watchlist page")
    if (data.content.some((item) => item.assetId === assetId)) return true
    if (page + 1 >= data.totalPages) return false
  }
}

export async function checkAlertAsset(
  workspaceId: number,
  userId: number,
  assetId: number,
  add = false
) {
  if (
    ![workspaceId, userId, assetId].every(
      (value) => id.safeParse(value).success
    ) ||
    typeof add !== "boolean"
  )
    return { kind: "unavailable" } as const
  try {
    const access = await scope(workspaceId, userId)
    if (!access) return { kind: "permission" } as const
    if (add) {
      if (!access.canCreateWatchlist) return { kind: "denied" } as const
      const result = await fetchAuthenticatedWithStatus<unknown>(
        "/watchlists/assets",
        {
          method: "PUT",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            workspaceId,
            addAssetIds: [assetId],
            removeAssetIds: [],
          }),
        },
        [400, 403]
      )
      if (result.status === 403)
        return (await scope(workspaceId, userId))
          ? ({ kind: "denied" } as const)
          : ({ kind: "permission" } as const)
      if (result.status === 400) {
        const { watchlist } = await getUsageLimits()
        const current = watchlist.workspaces.find(
          (item) => item.workspaceId === workspaceId
        )
        if (!(await scope(workspaceId, userId)))
          return { kind: "permission" } as const
        if (current && current.used >= watchlist.limit)
          return { kind: "full", access } as const
      }
      if (result.status !== 204) throw result
    }
    const found = await contains(assetId)
    const verified = await scope(workspaceId, userId)
    if (!verified) return { kind: "permission" } as const
    if (found) return { kind: "listed" } as const
    if (add) return { kind: "error" } as const
    return verified.canCreateWatchlist
      ? ({ kind: "removed" } as const)
      : ({ kind: "denied" } as const)
  } catch (error) {
    const status =
      error instanceof Object && "status" in error ? error.status : undefined
    return {
      kind:
        status === 401 || status === 403
          ? "permission"
          : status === 404
            ? "unavailable"
            : "error",
    } as const
  }
}
