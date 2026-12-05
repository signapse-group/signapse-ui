import {
  Children,
  Suspense,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentPermissions: vi.fn(),
  getDashboardSummary: vi.fn(),
  getNewsArticles: vi.fn(),
  getRequestLocale: vi.fn(),
  getRequestTimeZone: vi.fn(),
  getWorkspaceContext: vi.fn(),
  getWorkspaceWatchlistAssets: vi.fn(),
}))

vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentPermissions: mocks.getCurrentPermissions,
}))
vi.mock("@/app/lib/workspaces/current", () => ({
  getWorkspaceContext: mocks.getWorkspaceContext,
  loadWorkspaceDataForCurrentContext: vi.fn(),
}))
vi.mock("@/app/lib/i18n/time-zone-server", () => ({
  getRequestTimeZone: mocks.getRequestTimeZone,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: mocks.getRequestLocale,
}))
vi.mock("@/app/lib/observability/journeys", () => ({
  observeDashboardLoad: (load: () => Promise<ReactNode>) => load(),
}))
vi.mock("@/app/api/dashboard/action", () => ({
  getDashboardSummary: mocks.getDashboardSummary,
}))
vi.mock("@/app/api/news-articles/action", () => ({
  getNewsArticles: mocks.getNewsArticles,
}))
vi.mock("@/app/api/watchlists/action", () => ({
  getWorkspaceWatchlistAssets: mocks.getWorkspaceWatchlistAssets,
}))

import DashboardPage from "@/app/[lang]/(main)/dashboard/page"
import { AssetCatalogLookup } from "@/app/[lang]/(main)/dashboard/asset-catalog-lookup"

function findElementType(
  node: ReactNode,
  target: unknown
): ReactElement | null {
  for (const child of Children.toArray(node)) {
    if (!isValidElement(child)) continue
    if (child.type === target) return child

    const nested = findElementType(
      (child.props as { children?: ReactNode }).children,
      target
    )
    if (nested) return nested
  }

  return null
}

describe("Dashboard asset catalog placement", () => {
  beforeEach(() => {
    mocks.getCurrentPermissions.mockReset()
    mocks.getDashboardSummary.mockReset()
    mocks.getNewsArticles.mockReset()
    mocks.getRequestLocale.mockReset()
    mocks.getRequestTimeZone.mockReset()
    mocks.getWorkspaceContext.mockReset()
    mocks.getWorkspaceWatchlistAssets.mockReset()

    mocks.getRequestLocale.mockResolvedValue("en")
    mocks.getCurrentPermissions.mockResolvedValue(["asset:read"])
    mocks.getRequestTimeZone.mockResolvedValue({
      timeZone: "UTC",
      known: false,
    })
    mocks.getWorkspaceContext.mockResolvedValue({ status: "denied" })
  })

  it("shows lookup with asset:read when workspace access is unavailable", async () => {
    const page = (await DashboardPage()) as ReactElement<{
      children?: ReactNode
    }>
    const suspense = Children.toArray(page.props.children).find(
      (child) => isValidElement(child) && child.type === Suspense
    )

    expect(isValidElement(suspense)).toBe(true)
    if (!isValidElement(suspense)) throw new Error("Dashboard boundary missing")

    const overviewElement = Children.toArray(
      (suspense.props as { children?: ReactNode }).children
    )[0]
    expect(isValidElement(overviewElement)).toBe(true)
    if (!isValidElement(overviewElement)) {
      throw new Error("Dashboard overview missing")
    }

    const resolveOverview = overviewElement.type as (
      props: Record<string, unknown>
    ) => Promise<ReactNode>
    const overview = await resolveOverview(
      overviewElement.props as Record<string, unknown>
    )
    const catalog = findElementType(overview, AssetCatalogLookup)

    expect(mocks.getWorkspaceContext).toHaveBeenCalledWith(false)
    expect(catalog).not.toBeNull()
    expect((catalog?.props as { canReadAsset?: boolean }).canReadAsset).toBe(
      true
    )
    expect(mocks.getWorkspaceWatchlistAssets).not.toHaveBeenCalled()
    expect(mocks.getDashboardSummary).not.toHaveBeenCalled()
    expect(mocks.getNewsArticles).not.toHaveBeenCalled()
  })
})
