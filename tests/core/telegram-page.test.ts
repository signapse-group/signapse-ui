import type { ReactElement } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  getCurrentPermissions: vi.fn(),
  getCurrentWorkspaceSummary: vi.fn(),
  getActiveWorkspaceForCurrentUser: vi.fn(),
  getTelegramFeatureSettings: vi.fn(),
  getLanguages: vi.fn(),
  getSystemDefaultLanguage: vi.fn(),
}))

vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentPermissions: mocks.getCurrentPermissions,
  getCurrentWorkspaceSummary: mocks.getCurrentWorkspaceSummary,
}))
vi.mock("@/app/lib/workspaces/current", () => ({
  getActiveWorkspaceForCurrentUser: mocks.getActiveWorkspaceForCurrentUser,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getServerDictionary: vi.fn(async () => ({})),
}))
vi.mock("@/app/api/languages/action", () => ({
  getLanguages: mocks.getLanguages,
  getSystemDefaultLanguage: mocks.getSystemDefaultLanguage,
}))
vi.mock("@/app/api/telegram/action", () => ({
  getTelegramBotConnections: vi.fn(),
  getTelegramDestinations: vi.fn(),
  getTelegramFeatureSettings: mocks.getTelegramFeatureSettings,
  getTelegramMarketAnalysisSchedules: vi.fn(),
}))
vi.mock("@/app/api/watchlists/action", () => ({
  getAllWorkspaceWatchlistAssets: vi.fn(),
}))
vi.mock("@/app/[lang]/(main)/telegram/telegram-configuration", () => ({
  TelegramConfigurationPage: () => null,
  TelegramConfigurationSkeleton: () => null,
}))

import TelegramPage from "@/app/[lang]/(main)/telegram/page"
import type { TelegramConfigurationData } from "@/app/lib/telegram/definitions"

async function loadConfiguration() {
  const page = await TelegramPage()
  const child = page.props.children as ReactElement
  const load = child.type as (
    props: unknown
  ) => Promise<ReactElement<{ data: TelegramConfigurationData }>>
  return (await load(child.props)).props.data
}

describe("Signal Engine workspace loading", () => {
  beforeEach(() => {
    mocks.getCurrentPermissions.mockResolvedValue([
      "signal-engine:use",
      "workspace:read",
    ])
    mocks.getActiveWorkspaceForCurrentUser.mockRejectedValue(
      new Error("Workspace list unavailable")
    )
    mocks.getCurrentWorkspaceSummary.mockResolvedValue({
      id: 7,
      name: "Current workspace",
    })
    mocks.getTelegramFeatureSettings.mockResolvedValue([])
    mocks.getLanguages.mockResolvedValue({
      currentLanguage: "vi",
      preferredLanguage: null,
      languages: [],
    })
    mocks.getSystemDefaultLanguage.mockResolvedValue("vi")
  })

  it("uses the current-user workspace when the workspace list fails", async () => {
    const data = await loadConfiguration()

    expect(data.signalEngineWorkspace).toEqual({
      id: 7,
      name: "Current workspace",
    })
    expect(data.signalEngineLoadError).toBe(false)
    expect(mocks.getTelegramFeatureSettings).toHaveBeenCalledWith({
      workspaceId: 7,
      featureKey: "SIGNAL_ENGINE",
    })
  })

  it("does not fetch a route without a current workspace", async () => {
    mocks.getCurrentWorkspaceSummary.mockResolvedValue(null)
    const data = await loadConfiguration()

    expect(data.signalEngineWorkspace).toBeNull()
    expect(data.signalEngineLoadError).toBe(true)
    expect(mocks.getTelegramFeatureSettings).not.toHaveBeenCalled()
  })

  it("uses the system default, not the response locale, when no preference is saved", async () => {
    mocks.getLanguages.mockResolvedValue({
      currentLanguage: "en",
      preferredLanguage: null,
      languages: [],
    })

    expect((await loadConfiguration()).defaultOutputLanguageIsoCode).toBe("vi")
    expect(mocks.getSystemDefaultLanguage).toHaveBeenCalled()
  })

  it("uses the saved Telegram preference without another catalog request", async () => {
    mocks.getLanguages.mockResolvedValue({
      currentLanguage: "vi",
      preferredLanguage: "en",
      languages: [],
    })

    expect((await loadConfiguration()).defaultOutputLanguageIsoCode).toBe("en")
    expect(mocks.getSystemDefaultLanguage).not.toHaveBeenCalled()
  })

  it("leaves the default language unverified when its lookup fails", async () => {
    mocks.getSystemDefaultLanguage.mockRejectedValue(new Error("Unavailable"))

    const data = await loadConfiguration()
    expect(data.defaultOutputLanguageIsoCode).toBeNull()
    expect(data.languageCatalogError).toBe(false)
  })
})
