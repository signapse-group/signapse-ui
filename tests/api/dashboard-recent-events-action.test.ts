import { beforeEach, describe, expect, it, vi } from "vitest"

const {
  fetchAuthenticated,
  getCurrentDashboardEntry,
  getCurrentPermissions,
  getDictionary,
  getRequestLocale,
  readWorkspaceContext,
} = vi.hoisted(() => ({
  fetchAuthenticated: vi.fn(),
  getCurrentDashboardEntry: vi.fn(),
  getCurrentPermissions: vi.fn(),
  getDictionary: vi.fn(),
  getRequestLocale: vi.fn(),
  readWorkspaceContext: vi.fn(),
}))

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated }))
vi.mock("@/app/lib/i18n/dictionaries", () => ({ getDictionary }))
vi.mock("@/app/lib/i18n/server", () => ({ getRequestLocale }))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentDashboardEntry,
  getCurrentPermissions,
}))
vi.mock("@/app/lib/workspaces/current", () => ({ readWorkspaceContext }))

import { retryDashboardRecentEvents } from "@/app/api/dashboard/action"

const recentEvents = {
  state: "EMPTY",
  items: [],
  errorCode: null,
}

const summary = {
  asOf: "2026-12-05T00:00:00Z",
  timezone: "UTC",
  scope: { workspaceId: 8, watchlistAssetCount: 1 },
  nextKeyEvent: { state: "EMPTY", data: null, errorCode: null },
  recentEvents,
  marketEvents24h: {
    state: "EMPTY",
    count: null,
    window: null,
    errorCode: null,
  },
  activeNarratives: {
    state: "EMPTY",
    count: null,
    statuses: [],
    errorCode: null,
  },
  marketNarratives: { state: "EMPTY", items: [], errorCode: null },
  latestNews6h: {
    state: "EMPTY",
    count: null,
    window: null,
    errorCode: null,
  },
  assetsInFocus: { state: "EMPTY", items: [], errorCode: null },
}

describe("retryDashboardRecentEvents action", () => {
  beforeEach(() => {
    fetchAuthenticated.mockReset().mockResolvedValue(summary)
    getCurrentDashboardEntry.mockReset().mockResolvedValue({
      kind: "ready",
      profile: {
        permissions: [
          "workspace:read",
          "asset:read",
          "watchlist:read",
          "event:read",
        ],
      },
    })
    getCurrentPermissions.mockReset().mockResolvedValue([])
    getDictionary.mockReset().mockResolvedValue({
      workspaceOverview: {
        eventTimeline: { errorDescription: "Events are unavailable." },
        tradingSnapshot: {
          summaryErrorDescription: "The summary is unavailable.",
        },
        workspaceLoadError: "Workspaces are unavailable.",
      },
    })
    getRequestLocale.mockReset().mockResolvedValue("en")
    readWorkspaceContext.mockReset().mockResolvedValue({
      status: "ready",
      workspaces: [
        {
          id: 8,
          name: "Research",
          currentWorkspace: true,
          createdDate: "2026-01-01T00:00:00Z",
          lastModifiedDate: "2026-01-01T00:00:00Z",
        },
      ],
      currentWorkspace: {
        id: 8,
        name: "Research",
        currentWorkspace: true,
        createdDate: "2026-01-01T00:00:00Z",
        lastModifiedDate: "2026-01-01T00:00:00Z",
      },
    })
  })

  it("re-reads the current scoped summary and returns only recent events", async () => {
    await expect(retryDashboardRecentEvents(8)).resolves.toEqual({
      status: "success",
      metric: recentEvents,
    })

    expect(fetchAuthenticated).toHaveBeenCalledTimes(1)
    expect(fetchAuthenticated).toHaveBeenCalledWith("/dashboard/summary")
  })

  it("does not request dashboard data without event permissions", async () => {
    getCurrentDashboardEntry.mockResolvedValueOnce({
      kind: "ready",
      profile: {
        permissions: ["workspace:read", "asset:read", "watchlist:read"],
      },
    })

    await expect(retryDashboardRecentEvents(8)).resolves.toEqual({
      status: "denied",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })

  it("does not return a metric for a workspace that is no longer current", async () => {
    readWorkspaceContext.mockResolvedValueOnce({
      status: "ready",
      workspaces: [],
      currentWorkspace: {
        id: 9,
        name: "Other",
        currentWorkspace: true,
        createdDate: "2026-01-01T00:00:00Z",
        lastModifiedDate: "2026-01-01T00:00:00Z",
      },
    })

    await expect(retryDashboardRecentEvents(8)).resolves.toEqual({
      status: "changed",
    })
    expect(fetchAuthenticated).not.toHaveBeenCalled()
  })
})
