"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { hasPermission } from "@/app/lib/permissions"
import {
  getCurrentDashboardEntry,
  getCurrentPermissions,
} from "@/app/lib/permissions-server"
import { reportValidationFailure } from "@/app/lib/observability/server"
import { OBSERVABILITY_OPERATIONS } from "@/app/lib/observability/semantic"
import { readWorkspaceContext } from "@/app/lib/workspaces/current"
import {
  dashboardSummaryResponseSchema,
  type DashboardRecentEventsRetryResult,
  type DashboardSummaryResponse,
} from "@/app/lib/dashboard/definitions"

export async function getDashboardSummary(): Promise<DashboardSummaryResponse> {
  const dictionary = await getDictionary(await getRequestLocale())
  const response = await fetchAuthenticated<unknown>("/dashboard/summary")
  const parsedResponse = dashboardSummaryResponseSchema.safeParse(response)

  if (!parsedResponse.success) {
    reportValidationFailure(
      OBSERVABILITY_OPERATIONS.dashboardLoad,
      { feature: "dashboard", route: "/dashboard/summary" },
      parsedResponse.error.issues
    )
    throw new Error(
      dictionary.workspaceOverview.tradingSnapshot.summaryErrorDescription
    )
  }

  return parsedResponse.data
}

export async function retryDashboardRecentEvents(
  expectedWorkspaceId: number
): Promise<DashboardRecentEventsRetryResult> {
  const locale = await getRequestLocale()
  const dictionary = await getDictionary(locale)
  if (!Number.isInteger(expectedWorkspaceId) || expectedWorkspaceId <= 0) {
    return {
      status: "error",
      error: dictionary.workspaceOverview.eventTimeline.errorDescription,
    }
  }

  const entry = await getCurrentDashboardEntry()
  if (entry.kind !== "ready" && entry.kind !== "dev-bypass") {
    return { status: "denied" }
  }

  const permissions =
    entry.kind === "ready"
      ? entry.profile.permissions
      : await getCurrentPermissions()
  if (
    !hasPermission(permissions, "workspace:read") ||
    !hasPermission(permissions, "asset:read") ||
    !hasPermission(permissions, "watchlist:read") ||
    !hasPermission(permissions, "event:read")
  ) {
    return { status: "denied" }
  }

  const workspaceContext = await readWorkspaceContext(true)
  if (workspaceContext.status === "error") {
    return {
      status: "error",
      error: dictionary.workspaceOverview.workspaceLoadError,
    }
  }
  if (workspaceContext.status === "denied") {
    return { status: "denied" }
  }
  if (
    workspaceContext.status !== "ready" ||
    workspaceContext.currentWorkspace?.id !== expectedWorkspaceId
  ) {
    return { status: "changed" }
  }

  try {
    const summary = await getDashboardSummary()
    if (summary.scope.workspaceId !== expectedWorkspaceId) {
      return { status: "changed" }
    }

    return { status: "success", metric: summary.recentEvents }
  } catch (error: unknown) {
    return {
      status: "error",
      error:
        error instanceof Error
          ? error.message
          : dictionary.workspaceOverview.eventTimeline.errorDescription,
    }
  }
}
