// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { ComponentProps } from "react"

vi.mock("klinecharts", () => ({
  registerOverlay: vi.fn(),
}))

import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { MarketChartEconomicCalendarEventResponse } from "@/app/lib/market-charts/definitions"
import {
  MarketChartCalendarPane,
  MarketChartCalendarPanel,
} from "@/app/[lang]/(main)/market-charts/market-chart-calendar-panel"

const now = Date.parse("2026-09-08T10:00:00.000Z")

const event = (
  id: number,
  title: string,
  time: string
): MarketChartEconomicCalendarEventResponse => ({
  id,
  assetId: 7,
  title,
  currencyCode: "USD",
  impact: "HIGH",
  status: "PENDING",
  scheduledAt: time,
  time,
  actualValue: null,
  forecastValue: "2.0%",
  previousValue: "1.8%",
})

const pastEvent = event(1, "Past publication", "2026-09-08T09:00:00.000Z")
const firstUpcoming = event(
  2,
  "First upcoming publication",
  "2026-09-08T11:00:00.000Z"
)
const secondUpcoming = event(
  3,
  "Second upcoming publication",
  "2026-09-09T11:00:00.000Z"
)

function renderPanel(
  overrides: Partial<ComponentProps<typeof MarketChartCalendarPanel>> = {}
) {
  const props: ComponentProps<typeof MarketChartCalendarPanel> = {
    allEvents: [secondUpcoming, pastEvent, firstUpcoming],
    upcomingEvents: [firstUpcoming, secondUpcoming],
    currentTimestamp: now,
    selectedImpacts: ["HIGH"],
    selectedEventGroup: [],
    loading: false,
    loadError: null,
    onRefresh: vi.fn(),
    onClose: vi.fn(),
    onSelectEvent: vi.fn(),
    ...overrides,
  }

  return render(
    <LocalizationProvider locale="vi" dictionary={viDictionary}>
      <MarketChartCalendarPanel {...props} />
    </LocalizationProvider>
  )
}

describe("MarketChartCalendarPanel", () => {
  beforeEach(() => {
    if (!window.PointerEvent) {
      Object.defineProperty(window, "PointerEvent", { value: MouseEvent })
    }
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it("centers Now inside the calendar without changing selection", async () => {
    const onSelectEvent = vi.fn()
    renderPanel({ onSelectEvent })
    vi.stubGlobal("matchMedia", () => ({ matches: true }))
    const nowRow = screen.getByTestId("market-chart-calendar-now")
    const viewport = nowRow.closest('[data-slot="scroll-area-viewport"]')!
    const scrollTo = vi.fn()
    Object.defineProperties(viewport, {
      scrollTo: { value: scrollTo },
      clientHeight: { value: 300 },
    })
    Object.defineProperty(nowRow, "offsetHeight", { value: 20 })
    vi.spyOn(nowRow, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 600, 300, 20)
    )
    await userEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.calendar.locateNow,
      })
    )
    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 460 }))
    expect(onSelectEvent).not.toHaveBeenCalled()
  })

  it("resizes with arrow keys, clamps and resets the panel", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      }
    )
    const width = vi
      .spyOn(Element.prototype, "clientWidth", "get")
      .mockReturnValue(1000)
    try {
      render(
        <LocalizationProvider locale="vi" dictionary={viDictionary}>
          <MarketChartCalendarPane>
            <div />
          </MarketChartCalendarPane>
        </LocalizationProvider>
      )
      const handle = screen.getByRole("separator", {
        name: viDictionary.marketCharts.calendar.resizePanel,
      })
      handle.focus()
      await userEvent.keyboard("{ArrowLeft}")
      expect(handle).toHaveAttribute("aria-valuenow", "396")
      await userEvent.keyboard("{End}{ArrowLeft}")
      expect(handle).toHaveAttribute("aria-valuenow", "660")
      await userEvent.keyboard("{Enter}")
      expect(handle).toHaveAttribute("aria-valuenow", "380")
    } finally {
      width.mockRestore()
    }
  })

  it("orders All events by schedule and places Now between past and future releases", () => {
    renderPanel()

    const rows = screen.getAllByTestId("market-chart-calendar-event-row")
    const titles = rows.map((row) => row.textContent)

    expect(titles[0]).toContain("Past publication")
    expect(titles[1]).toContain("First upcoming publication")
    expect(titles[2]).toContain("Second upcoming publication")
    expect(
      screen
        .getByTestId("market-chart-calendar-now")
        .compareDocumentPosition(rows[1]!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })

  it("shares the minute and currency flag across releases without merging row actions", async () => {
    const other = {
      ...pastEvent,
      id: 11,
      title: "Pound release",
      currencyCode: "GBP",
    }
    const second = {
      ...pastEvent,
      id: 12,
      title: "Second dollar release",
      currencyCode: " usd ",
      description: "Second description",
    }
    const onSelectEvent = vi.fn()
    renderPanel({
      allEvents: [pastEvent, other, second, firstUpcoming],
      onSelectEvent,
    })
    const rows = screen.getAllByTestId("market-chart-calendar-event-row")
    expect(rows[1]).toHaveTextContent(second.title!)
    expect(rows[2]).toHaveTextContent(other.title!)
    expect(rows.map((row) => row.querySelectorAll("svg").length)).toEqual([
      1, 0, 1, 1,
    ])
    expect(rows[1]).toHaveAccessibleName(/USD/)
    expect(rows[1]!.querySelectorAll(".sr-only")).toHaveLength(2)
    expect(rows[2]!.querySelectorAll(".sr-only")).toHaveLength(1)
    await userEvent.click(rows[1]!)
    expect(onSelectEvent).toHaveBeenCalledWith(second)
    await userEvent.click(
      screen.getByRole("button", {
        name: /Second dollar release/,
        expanded: false,
      })
    )
    expect(screen.getByText(second.description)).toBeVisible()
  })

  it("uses an em dash for missing values in calendar rows", () => {
    const missingValues = {
      ...pastEvent,
      actualValue: null,
      forecastValue: " ",
      previousValue: undefined,
    }

    renderPanel({ allEvents: [missingValues] })

    const row = screen.getByTestId("market-chart-calendar-event-row")
    expect(screen.getAllByText("—", { exact: true })).toHaveLength(3)
    expect(row).not.toHaveTextContent(
      viDictionary.marketCharts.calendar.higherThanForecast
    )
    expect(row).not.toHaveTextContent(
      viDictionary.marketCharts.calendar.lowerThanForecast
    )
  })

  it("keeps Upcoming within the supplied rolling window", async () => {
    const user = userEvent.setup()
    renderPanel()

    await user.click(screen.getByRole("tab", { name: "Sắp tới" }))

    const upcomingTab = screen.getByRole("tab", { name: "Sắp tới" })
    const tabPanel = screen.getByRole("tabpanel")
    expect(upcomingTab).toHaveAttribute("aria-controls", tabPanel.id)
    expect(tabPanel).toHaveAttribute("aria-labelledby", upcomingTab.id)

    expect(
      screen.queryByText("Past publication", { exact: false })
    ).not.toBeInTheDocument()
    expect(
      screen.getByText("First upcoming publication", { exact: false })
    ).toBeVisible()
    expect(
      screen.getByText("Second upcoming publication", { exact: false })
    ).toBeVisible()
  })

  it("distinguishes loading, no selected impacts, empty data and retryable failure", async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()

    const { rerender } = renderPanel({
      allEvents: [],
      upcomingEvents: [],
      loading: true,
    })
    expect(screen.getByRole("status")).toHaveTextContent(
      viDictionary.marketCharts.calendar.loadingEvents
    )

    rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartCalendarPanel
          {...{
            ...{
              allEvents: [],
              upcomingEvents: [],
              currentTimestamp: now,
              selectedImpacts: [],
              selectedEventGroup: [],
              loading: false,
              loadError: null,
              onRefresh,
              onClose: vi.fn(),
              onSelectEvent: vi.fn(),
            },
          }}
        />
      </LocalizationProvider>
    )
    expect(screen.getByRole("status")).toHaveTextContent(
      viDictionary.marketCharts.calendar.noSelectedImpacts
    )

    rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartCalendarPanel
          allEvents={[]}
          upcomingEvents={[]}
          currentTimestamp={now}
          selectedImpacts={["HIGH"]}
          selectedEventGroup={[]}
          loading={false}
          loadError={null}
          onRefresh={onRefresh}
          onClose={vi.fn()}
          onSelectEvent={vi.fn()}
        />
      </LocalizationProvider>
    )
    expect(screen.getByRole("status")).toHaveTextContent(
      viDictionary.marketCharts.calendar.noLoadedEvents
    )

    rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartCalendarPanel
          allEvents={[]}
          upcomingEvents={[]}
          currentTimestamp={now}
          selectedImpacts={["HIGH"]}
          selectedEventGroup={[]}
          loading={false}
          loadError={viDictionary.marketCharts.calendar.loadError}
          onRefresh={onRefresh}
          onClose={vi.fn()}
          onSelectEvent={vi.fn()}
        />
      </LocalizationProvider>
    )
    expect(screen.getByRole("alert")).toHaveTextContent(
      viDictionary.marketCharts.calendar.loadError
    )
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.calendar.retry,
      })
    )
    expect(onRefresh).toHaveBeenCalledOnce()
  })

  it("keeps cached rows and retry without duplicate filters", async () => {
    const onRefresh = vi.fn()
    renderPanel({ loadError: "offline", onRefresh })
    expect(screen.getByRole("status")).toHaveTextContent(
      viDictionary.marketCharts.calendar.stale
    )
    expect(
      screen.getAllByTestId("market-chart-calendar-event-row")
    ).toHaveLength(3)
    expect(
      screen.queryByRole("button", {
        name: viDictionary.marketCharts.calendar.filterImpacts,
      })
    ).toBeNull()
    await userEvent.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.calendar.retry,
      })
    )
    expect(onRefresh).toHaveBeenCalledOnce()
  })

  it("highlights a marker group and expands descriptions independently of row clicks", async () => {
    const onSelectEvent = vi.fn()
    const release = { ...pastEvent, description: "Full release text" }
    renderPanel({
      allEvents: [release, firstUpcoming, secondUpcoming],
      selectedEventGroup: [firstUpcoming, secondUpcoming],
      onSelectEvent,
    })
    const rows = screen.getAllByTestId("market-chart-calendar-event-row")
    expect(rows.map((row) => row.getAttribute("aria-pressed"))).toEqual([
      "false",
      "true",
      "true",
    ])
    await userEvent.click(rows[0]!)
    expect(onSelectEvent).toHaveBeenCalledOnce()
    expect(screen.queryByText(release.description)).toBeNull()
    const toggle = screen.getAllByRole("button", { expanded: false })[0]!
    await userEvent.click(toggle)
    expect(screen.getByText(release.description)).toBeVisible()
    await userEvent.click(toggle)
    expect(screen.queryByText(release.description)).toBeNull()
  })

  it("announces Actual direction and shows an arrow only when it differs from Forecast", () => {
    const higher = {
      ...pastEvent,
      actualValue: "3.1%",
      forecastValue: "3.0%",
    }
    const lower = {
      ...firstUpcoming,
      actualValue: "2.9%",
      forecastValue: "3.0%",
    }
    const equal = {
      ...secondUpcoming,
      actualValue: "3.0%",
      forecastValue: "3.0%",
    }

    renderPanel({ allEvents: [higher, lower, equal] })

    const rows = screen.getAllByTestId("market-chart-calendar-event-row")
    const higherRow = rows.find((row) =>
      row.textContent?.includes(higher.title!)
    )!
    const lowerRow = rows.find((row) =>
      row.textContent?.includes(lower.title!)
    )!
    const equalRow = rows.find((row) =>
      row.textContent?.includes(equal.title!)
    )!

    expect(higherRow).toHaveTextContent(
      viDictionary.marketCharts.calendar.higherThanForecast
    )
    expect(higherRow.querySelector("[data-icon]")).toBeInTheDocument()
    expect(lowerRow).toHaveTextContent(
      viDictionary.marketCharts.calendar.lowerThanForecast
    )
    expect(lowerRow.querySelector("[data-icon]")).toBeInTheDocument()
    expect(equalRow.querySelector("[data-icon]")).not.toBeInTheDocument()
  })
})
