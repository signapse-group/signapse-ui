// @vitest-environment jsdom

vi.mock("@/lib/consent", () => ({
  usePreferences: () => true,
  preferenceStore: (key: "localStorage" | "sessionStorage") => window[key],
}))
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ComponentProps } from "react"

const mocks = vi.hoisted(() => ({
  search: "",
  now: Date.parse("2026-01-05T00:00:00+07:00"),
  push: vi.fn(),
  replace: vi.fn(),
  refresh: vi.fn(),
}))

vi.mock("next/navigation", () => ({
  usePathname: () => "/vi/economic-calendar",
  useRouter: () => ({
    push: mocks.push,
    replace: mocks.replace,
    refresh: mocks.refresh,
  }),
  useSearchParams: () => new URLSearchParams(mocks.search),
}))
vi.mock("@/components/localized-link", () => ({
  LocalizedLink: ({
    href,
    children,
    onClick,
    ...props
  }: ComponentProps<"a">) => (
    <a
      href={href}
      {...props}
      onClick={(event) => {
        onClick?.(event)
        event.preventDefault()
      }}
    >
      {children}
    </a>
  ),
}))
vi.mock("@/components/sort-select", () => ({ SortSelect: () => null }))
vi.mock(
  "@/app/[lang]/(main)/economic-calendar/economic-calendar-filters",
  () => ({
    EconomicCalendarFilters: () => null,
  })
)
vi.mock(
  "@/app/[lang]/(main)/economic-calendar/economic-calendar-search",
  () => ({
    EconomicCalendarSearch: () => null,
  })
)
vi.mock(
  "@/app/[lang]/(main)/economic-calendar/economic-calendar-sync-button",
  () => ({
    EconomicCalendarSyncButton: () => null,
  })
)

import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { EconomicCalendarListResponse } from "@/app/lib/economic-calendar/definitions"
import { EconomicCalendarList } from "@/app/[lang]/(main)/economic-calendar/economic-calendar-list"
import { getEconomicCalendarDateState } from "@/app/[lang]/(main)/economic-calendar/economic-calendar-date"

function entry(
  id: number,
  actualValue: string | null,
  currencyCode: string | null = "USD",
  overrides: Partial<EconomicCalendarListResponse> = {}
): EconomicCalendarListResponse {
  return {
    id,
    title: "Inflation report " + id,
    currencyCode,
    type: null,
    impact: "LOW",
    forecastValue: "0",
    previousValue: null,
    actualValue,
    description: null,
    revision: null,
    newsUrl: null,
    actualBetterWorse: null,
    revisionBetterWorse: null,
    status: actualValue === null ? "PENDING" : "AVAILABLE",
    scheduledAt: "2026-01-04T17:30:00Z",
    syncedAt: null,
    createdDate: "2026-01-04T00:00:00Z",
    lastModifiedDate: null,
    ...overrides,
  }
}

function renderList(
  entries: EconomicCalendarListResponse[],
  search = "",
  selectedDate = "2026-01-05",
  sort: "scheduledAt_asc" | "scheduledAt_desc" = "scheduledAt_asc"
) {
  mocks.search = search
  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <EconomicCalendarList
        economicCalendarEntries={entries}
        dateState={getEconomicCalendarDateState(
          selectedDate,
          new Date(mocks.now)
        )}
        sort={sort}
      />
    </LocalizationProvider>
  )
}

function setNow(value: string | number) {
  mocks.now = typeof value === "string" ? Date.parse(value) : value
  vi.setSystemTime(mocks.now)
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: width,
  })
}

function mockEntryLinkVisibility() {
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockImplementation(
    function (this: HTMLElement) {
      const isEntryLink = Boolean(this.dataset.economicCalendarEntryId)
      const isMobileLink = this.id.includes("-mobile-")
      const isVisible = isEntryLink && window.innerWidth < 768 === isMobileLink

      return { length: isVisible ? 1 : 0 } as DOMRectList
    }
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
  mocks.search = ""
  mocks.now = Date.parse("2026-01-05T00:00:00+07:00")
  vi.setSystemTime(mocks.now)
})

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
  setViewportWidth(1024)
})

describe("EconomicCalendarList", () => {
  it("shows the count, selected day and a scrollable range spanning the year boundary", () => {
    renderList([entry(1, "0")])
    expect(screen.getByText("1 sự kiện")).toBeVisible()
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      /1.*2026/
    )
    const days = within(screen.getByRole("group")).getAllByRole("button")
    expect(days).toHaveLength(29)
    expect(days[14]).toHaveAttribute("aria-current", "date")
    fireEvent.keyDown(days[14], { key: "PageUp" })
    expect(mocks.push).toHaveBeenCalledWith(
      "/vi/economic-calendar?date=2025-12-29"
    )
  })
  it("groups same-day releases by UTC+07 time and currency and preserves zero versus missing values", () => {
    const { container } = renderList([
      entry(1, "0", "USD", { impact: null }),
      entry(2, null),
    ])

    const table = container.querySelector("table") as HTMLElement
    expect(within(table).getByText("00:30").closest("th")).toHaveAttribute(
      "rowspan",
      "2"
    )
    expect(within(table).getByText("USD").closest("th")).toHaveAttribute(
      "rowspan",
      "2"
    )
    const availableRow = document
      .getElementById("economic-calendar-entry-table-1")
      ?.closest("tr")
    expect(
      within(availableRow as HTMLElement).getByText("-", {
        selector: "td[headers~=economic-calendar-column-impact] span",
      })
    ).toHaveClass("text-muted-foreground")
    const pendingRow = document
      .getElementById("economic-calendar-entry-table-2")
      ?.closest("tr")
    expect(
      within(availableRow as HTMLElement).getAllByText("0", { exact: true })
    ).toHaveLength(2)
    expect(
      within(pendingRow as HTMLElement).getAllByText("-", { exact: true })
    ).toHaveLength(2)
  })

  it("uses distinct groups for a different currency", () => {
    const { container } = renderList([
      entry(1, "1", "USD"),
      entry(2, "2", "JPY"),
    ])

    const table = container.querySelector("table") as HTMLElement
    expect(within(table).getByText("USD").closest("th")).toHaveAttribute(
      "rowspan",
      "1"
    )
    expect(within(table).getByText("JPY").closest("th")).toHaveAttribute(
      "rowspan",
      "1"
    )
  })

  it("associates every table row with only its own time and currency headers", () => {
    setNow("2026-01-04T00:00:00+07:00")
    const sameTime = "2026-01-04T17:30:00Z"
    const { container } = renderList([
      entry(1, "0", "USD", { scheduledAt: sameTime }),
      entry(2, "1", "USD", { scheduledAt: sameTime }),
      entry(3, "2", "JPY", { scheduledAt: sameTime }),
      entry(4, "3", "USD", { scheduledAt: "2026-01-04T18:30:00Z" }),
    ])
    const table = container.querySelector("table") as HTMLElement
    expect(table.querySelector("#economic-calendar-time-0")).toHaveTextContent(
      "00:30"
    )
    expect(
      table.querySelector("#economic-calendar-currency-0-0")
    ).toHaveTextContent("USD")
    expect(
      table.querySelector("#economic-calendar-currency-0-1")
    ).toHaveTextContent("JPY")
    expect(table.querySelector("#economic-calendar-time-1")).toHaveTextContent(
      "01:30"
    )
    expect(
      table.querySelector("#economic-calendar-currency-1-0")
    ).toHaveTextContent("USD")
    const associatedHeaders = (entryId: number) => {
      const row = document
        .getElementById(`economic-calendar-entry-table-${entryId}`)
        ?.closest("tr")

      return Array.from(
        row?.querySelectorAll<HTMLTableCellElement>("td[headers]") ?? []
      ).flatMap((cell) => cell.headers.split(/\s+/))
    }

    expect(associatedHeaders(2)).toContain("economic-calendar-time-0")
    expect(associatedHeaders(2)).toContain("economic-calendar-currency-0-0")
    expect(associatedHeaders(2)).not.toContain("economic-calendar-time-1")
    expect(associatedHeaders(3)).toContain("economic-calendar-time-0")
    expect(associatedHeaders(3)).toContain("economic-calendar-currency-0-1")
    expect(associatedHeaders(4)).toContain("economic-calendar-time-1")
    expect(associatedHeaders(4)).toContain("economic-calendar-currency-1-0")
    expect(table.querySelectorAll('th[scope="rowgroup"]')).toHaveLength(0)
  })

  it("uses title-cased English impact labels while keeping source enum values", () => {
    setNow("2026-01-04T00:00:00+07:00")
    render(
      <LocalizationProvider locale="en" dictionary={enDictionary}>
        <EconomicCalendarList
          economicCalendarEntries={[
            entry(1, "1", "USD", { impact: "HIGH" }),
            entry(2, "1", "JPY", { impact: "MEDIUM" }),
            entry(3, "1", "EUR", { impact: "LOW" }),
          ]}
          dateState={getEconomicCalendarDateState(
            "2026-01-05",
            new Date(mocks.now)
          )}
          sort="scheduledAt_asc"
        />
      </LocalizationProvider>
    )

    expect(screen.getAllByText("High")).not.toHaveLength(0)
    expect(screen.getAllByText("Medium")).not.toHaveLength(0)
    expect(screen.getAllByText("Low")).not.toHaveLength(0)
    expect(screen.queryByText("HIGH")).toBeNull()
  })

  it("shows localized filtered-empty and unfiltered-day messages", () => {
    const view = renderList([], "q=inflation")
    expect(
      screen
        .getAllByRole("status")
        .some((status) =>
          status.textContent?.includes(
            viDictionary.economicCalendar.emptyDescription
          )
        )
    ).toBe(true)
    expect(
      screen.getAllByText(viDictionary.economicCalendar.emptyDescription)
    ).not.toHaveLength(0)
    expect(screen.queryByRole("button", { name: "Về hiện tại" })).toBeNull()

    mocks.search = ""
    view.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <EconomicCalendarList
          economicCalendarEntries={[]}
          dateState={getEconomicCalendarDateState(
            "2026-01-05",
            new Date(mocks.now)
          )}
          sort="scheduledAt_asc"
        />
      </LocalizationProvider>
    )
    expect(
      screen
        .getAllByRole("status")
        .some((status) =>
          status.textContent?.includes(viDictionary.economicCalendar.emptyDay)
        )
    ).toBe(true)
    expect(
      screen.getAllByText(viDictionary.economicCalendar.emptyDay)
    ).not.toHaveLength(0)
  })

  it("compares Actual with Forecast, preserving zero and neutral cases", () => {
    const entries = [
      entry(1, "5.4%", "USD", { forecastValue: "5.1%" }),
      entry(2, "4.9%", "JPY", { forecastValue: "5.1%" }),
      entry(3, "5.1%", "EUR", { forecastValue: "5.1%" }),
      entry(4, "0", "GBP", { forecastValue: "0" }),
      entry(5, "1.2K", "CHF", { forecastValue: "1200" }),
      entry(6, "2.0", "CAD", { forecastValue: null }),
      entry(7, "N/A", "AUD", { forecastValue: "1.0" }),
      entry(8, "-1.000%", "USD", { forecastValue: "-2.00%" }),
      entry(9, "1-2", "USD", { forecastValue: "0-2" }),
    ]
    const { container } = renderList(entries)
    const getActual = (id: number) =>
      container
        .querySelector(`#economic-calendar-entry-table-${id}`)
        ?.closest("tr")
        ?.querySelector('[data-value-column="actual"] span')

    expect(getActual(8)).toHaveTextContent("-1.000%")
    expect(getActual(8)).toHaveClass(
      "font-semibold",
      "text-(color:--badge-success-fg)"
    )
    expect(getActual(9)?.querySelector("svg")).toBeNull()
    expect(getActual(1)).toHaveClass("text-(color:--badge-success-fg)")
    expect(getActual(1)?.querySelector("svg")).toBeInTheDocument()
    expect(getActual(2)).toHaveClass("text-negative-action")
    expect(getActual(2)?.querySelector("svg")).toBeInTheDocument()
    expect(getActual(3)?.querySelector("svg")).toBeNull()
    expect(getActual(4)).toHaveTextContent("0")
    expect(getActual(4)?.querySelector("svg")).toBeNull()
    expect(getActual(5)?.querySelector("svg")).toBeNull()
    expect(getActual(6)?.querySelector("svg")).toBeNull()
    expect(getActual(7)).toHaveTextContent("-")
    expect(getActual(7)?.querySelector("svg")).toBeNull()
  })

  it("places Now by scheduled time in both sorts and counts down to the earliest future event", () => {
    setNow("2026-01-05T05:00:00Z")
    const before = entry(1, null, "USD", {
      scheduledAt: "2026-01-05T01:00:00Z",
      status: "PENDING",
    })
    const after = entry(2, "1", "EUR", {
      scheduledAt: "2026-01-05T09:00:00Z",
    })
    const ascending = renderList([before, after])
    const table = ascending.container.querySelector("table") as HTMLElement
    const nowRow = table.querySelector(
      '[data-current-time-marker="compact"]'
    ) as HTMLTableRowElement
    const beforeRow = document
      .getElementById("economic-calendar-entry-table-1")
      ?.closest("tr") as HTMLTableRowElement
    const afterRow = document
      .getElementById("economic-calendar-entry-table-2")
      ?.closest("tr") as HTMLTableRowElement
    const rows = [...table.querySelectorAll("tbody tr")]

    expect(rows.indexOf(beforeRow)).toBeLessThan(rows.indexOf(nowRow))
    expect(rows.indexOf(nowRow)).toBeLessThan(rows.indexOf(afterRow))
    expect(screen.getAllByText("Còn 4 giờ")).not.toHaveLength(0)

    ascending.rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <EconomicCalendarList
          economicCalendarEntries={[after, before]}
          dateState={getEconomicCalendarDateState(
            "2026-01-05",
            new Date(mocks.now)
          )}
          sort="scheduledAt_desc"
        />
      </LocalizationProvider>
    )

    const descendingTable = ascending.container.querySelector(
      "table"
    ) as HTMLElement
    const descendingNow = descendingTable.querySelector(
      '[data-current-time-marker="compact"]'
    ) as HTMLTableRowElement
    const descendingBefore = document
      .getElementById("economic-calendar-entry-table-1")
      ?.closest("tr") as HTMLTableRowElement
    const descendingAfter = document
      .getElementById("economic-calendar-entry-table-2")
      ?.closest("tr") as HTMLTableRowElement
    const descendingRows = [...descendingTable.querySelectorAll("tbody tr")]

    expect(descendingRows.indexOf(descendingAfter)).toBeLessThan(
      descendingRows.indexOf(descendingNow)
    )
    expect(descendingRows.indexOf(descendingNow)).toBeLessThan(
      descendingRows.indexOf(descendingBefore)
    )
  })

  it("puts Now at the correct list edge before the first or after the last release", () => {
    const first = entry(1, null, "USD", {
      scheduledAt: "2026-01-05T01:00:00Z",
    })
    const last = entry(2, null, "EUR", {
      scheduledAt: "2026-01-05T09:00:00Z",
    })
    const cases = [
      {
        now: "2026-01-05T00:00:00Z",
        sort: "scheduledAt_asc" as const,
        entries: [first, last],
        edgeId: 1,
        beforeEdge: true,
      },
      {
        now: "2026-01-05T00:00:00Z",
        sort: "scheduledAt_desc" as const,
        entries: [last, first],
        edgeId: 1,
        beforeEdge: false,
      },
      {
        now: "2026-01-05T11:00:00Z",
        sort: "scheduledAt_asc" as const,
        entries: [first, last],
        edgeId: 2,
        beforeEdge: false,
      },
      {
        now: "2026-01-05T05:00:00Z",
        sort: "scheduledAt_asc" as const,
        entries: [first, last],
        edgeId: 1,
        beforeEdge: false,
      },
      {
        now: "2026-01-05T05:00:00Z",
        sort: "scheduledAt_desc" as const,
        entries: [last, first],
        edgeId: 1,
        beforeEdge: true,
      },
      {
        now: "2026-01-05T11:00:00Z",
        sort: "scheduledAt_desc" as const,
        entries: [last, first],
        edgeId: 2,
        beforeEdge: true,
      },
    ]

    for (const testCase of cases) {
      setNow(testCase.now)
      const view = renderList(testCase.entries, "", "2026-01-05", testCase.sort)
      const table = view.container.querySelector("table") as HTMLElement
      const rows = [...table.querySelectorAll("tbody tr")]
      const nowRow = table.querySelector(
        '[data-current-time-marker="compact"]'
      ) as HTMLTableRowElement
      const edgeRow = document
        .getElementById(`economic-calendar-entry-table-${testCase.edgeId}`)
        ?.closest("tr") as HTMLTableRowElement

      expect(testCase.beforeEdge).toBe(
        rows.indexOf(nowRow) < rows.indexOf(edgeRow)
      )
      view.unmount()
    }
  })

  it("moves focus and scrolls the current-time marker when Jump to now is used", () => {
    const { container } = renderList([entry(1, null)])
    const marker = container.querySelector(
      '[data-current-time-marker="compact"]'
    ) as HTMLElement
    const scrollIntoView = vi.fn()
    Object.defineProperty(marker, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    })

    fireEvent.click(screen.getByRole("button", { name: "Về hiện tại" }))

    expect(document.activeElement).toBe(marker)
    expect(scrollIntoView).toHaveBeenCalledWith(
      expect.objectContaining({ block: "center" })
    )
  })

  it("updates Now on the scheduled minute and removes the countdown after the last release", () => {
    setNow("2026-01-05T02:59:30Z")
    const due = entry(1, null, "USD", {
      scheduledAt: "2026-01-05T03:00:00Z",
      status: "PENDING",
    })
    const { container } = renderList([due])
    const table = container.querySelector("table") as HTMLElement
    const markerSelector = '[data-current-time-marker="compact"]'
    const releaseRow = document
      .getElementById("economic-calendar-entry-table-1")
      ?.closest("tr") as HTMLTableRowElement
    const rows = () => [...table.querySelectorAll("tbody tr")]
    const markerRow = () =>
      table.querySelector(markerSelector) as HTMLTableRowElement

    expect(rows().indexOf(markerRow())).toBeLessThan(rows().indexOf(releaseRow))
    expect(screen.getAllByText("Còn 1 phút")).not.toHaveLength(0)

    act(() => vi.advanceTimersByTime(29_999))
    expect(markerRow()).toHaveTextContent("09:59")
    act(() => vi.advanceTimersByTime(1))

    expect(rows().indexOf(markerRow())).toBeGreaterThan(
      rows().indexOf(releaseRow)
    )
    expect(
      screen.getAllByText(viDictionary.economicCalendar.noUpcomingEventsToday)
    ).not.toHaveLength(0)
  })

  it("keeps Now but replaces the countdown when no matching releases remain", () => {
    setNow("2026-01-05T16:00:00Z")
    renderList([
      entry(1, null, "USD", {
        scheduledAt: "2026-01-05T15:00:00Z",
        status: "PENDING",
      }),
    ])

    expect(screen.queryByRole("button", { name: "Về hiện tại" })).toBeVisible()
    expect(
      screen.getAllByText(viDictionary.economicCalendar.noUpcomingEventsToday)
    ).not.toHaveLength(0)
  })

  it("hides Now and Jump to now for a different selected day", () => {
    renderList([entry(1, null)], "", "2026-01-06")

    expect(screen.queryByRole("button", { name: "Về hiện tại" })).toBeNull()
    expect(document.querySelectorAll("[data-current-time-marker]").length).toBe(
      0
    )
  })

  it("returns from a detail link to the same query, scroll position, and focused entry", () => {
    setViewportWidth(1024)
    mockEntryLinkVisibility()
    mocks.search =
      "date=2026-01-05&q=inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc"
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 840,
    })
    Object.defineProperty(window, "scrollTo", {
      configurable: true,
      value: vi.fn(),
    })
    Object.defineProperty(window, "requestAnimationFrame", {
      configurable: true,
      value: (callback: FrameRequestCallback) => {
        callback(0)
        return 1
      },
    })

    const first = renderList([entry(1, "1")], mocks.search)
    const detailLink = document.getElementById(
      "economic-calendar-entry-table-1"
    ) as HTMLAnchorElement
    expect(detailLink.getAttribute("href")).toBe(
      "/economic-calendar/1?date=2026-01-05&q=inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc"
    )
    fireEvent.click(detailLink)
    expect(
      window.sessionStorage.getItem("economic-calendar-reading-position")
    ).toContain("economic-calendar-entry-table-1")
    first.unmount()

    renderList([entry(1, "1")], mocks.search)

    expect(window.scrollTo).toHaveBeenCalledWith({
      top: 840,
      behavior: "auto",
    })
    expect(document.activeElement).toBe(
      document.getElementById("economic-calendar-entry-table-1")
    )
  })

  it.each([
    {
      startWidth: 390,
      endWidth: 768,
      clickedId: "economic-calendar-entry-mobile-1",
      expectedFocusId: "economic-calendar-entry-table-1",
    },
    {
      startWidth: 1024,
      endWidth: 767,
      clickedId: "economic-calendar-entry-table-1",
      expectedFocusId: "economic-calendar-entry-mobile-1",
    },
  ])(
    "restores the same event after resizing from $startWidth px to $endWidth px",
    ({ startWidth, endWidth, clickedId, expectedFocusId }) => {
      mockEntryLinkVisibility()
      setViewportWidth(startWidth)
      mocks.search =
        "date=2026-01-05&q=inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc"
      Object.defineProperty(window, "scrollY", {
        configurable: true,
        value: 840,
      })
      Object.defineProperty(window, "scrollTo", {
        configurable: true,
        value: vi.fn(),
      })
      Object.defineProperty(window, "requestAnimationFrame", {
        configurable: true,
        value: (callback: FrameRequestCallback) => {
          callback(0)
          return 1
        },
      })

      const first = renderList([entry(1, "1")], mocks.search)
      const detailLink = document.getElementById(clickedId) as HTMLAnchorElement
      expect(detailLink.getAttribute("href")).toContain(
        "date=2026-01-05&q=inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc"
      )
      fireEvent.click(detailLink)
      expect(
        JSON.parse(
          window.sessionStorage.getItem("economic-calendar-reading-position") ??
            "{}"
        )
      ).toMatchObject({
        entryId: "1",
        listPath:
          "/economic-calendar?date=2026-01-05&q=inflation&currencyCode=USD&impact=HIGH&sort=scheduledAt_desc",
        scrollY: 840,
      })
      first.unmount()

      setViewportWidth(endWidth)
      renderList([entry(1, "1")], mocks.search)

      expect(window.scrollTo).toHaveBeenCalledWith({
        top: 840,
        behavior: "auto",
      })
      expect(document.activeElement).toBe(
        document.getElementById(expectedFocusId)
      )
    }
  )
})
