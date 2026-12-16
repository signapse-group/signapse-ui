import { describe, expect, it, vi } from "vitest"
import type { ReactElement } from "react"

const mocks = vi.hoisted(() => ({
  getCurrentPermissions: vi.fn(),
  getServerDictionary: vi.fn(),
  getAllEconomicCalendarEntries: vi.fn(),
}))

vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentPermissions: mocks.getCurrentPermissions,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getServerDictionary: mocks.getServerDictionary,
}))
vi.mock("@/app/api/economic-calendar/action", () => ({
  getAllEconomicCalendarEntries: mocks.getAllEconomicCalendarEntries,
}))

import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { AccessDenied } from "@/components/access-denied"
import EconomicCalendarPage from "@/app/[lang]/(main)/economic-calendar/(list)/page"

describe("economic calendar page permission boundary", () => {
  it("returns the localized access-denied view without requesting calendar entries", async () => {
    mocks.getCurrentPermissions.mockResolvedValue([])
    mocks.getServerDictionary.mockResolvedValue(viDictionary)

    const element = (await EconomicCalendarPage({
      searchParams: Promise.resolve({}),
    })) as ReactElement<{ description: string; permission: string }>

    expect(element.type).toBe(AccessDenied)
    expect(element.props.description).toBe(
      viDictionary.economicCalendar.readDenied
    )
    expect(element.props.permission).toBe("economic-calendar:read")
    expect(mocks.getAllEconomicCalendarEntries).not.toHaveBeenCalled()
  })

  it("queries only the selected UTC+7 day with the active filters", async () => {
    mocks.getCurrentPermissions.mockResolvedValue(["economic-calendar:read"])
    mocks.getServerDictionary.mockResolvedValue(viDictionary)
    const rows = [{ scheduledAt: "2025-12-31T17:00:00Z" }]
    mocks.getAllEconomicCalendarEntries.mockResolvedValue(rows)
    const page = await EconomicCalendarPage({
      searchParams: Promise.resolve({
        date: "2026-01-01",
        q: "GDP",
        currencyCode: "USD",
        impact: "HIGH",
        sort: "scheduledAt_desc",
      }),
    })
    const content = page.props.children
    const result = await content.type(content.props)
    expect(mocks.getAllEconomicCalendarEntries).toHaveBeenCalledTimes(1)
    expect(mocks.getAllEconomicCalendarEntries).toHaveBeenCalledWith(
      expect.objectContaining({
        scheduledFrom: "2026-01-01T00:00:00+07:00",
        scheduledBefore: "2026-01-02T00:00:00+07:00",
        q: "GDP",
        currencyCode: "USD",
        impact: "HIGH",
      })
    )
    expect(result.props.economicCalendarEntries).toEqual(rows)
  })
})
