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
import { getMarketChartCalendarEventKey } from "@/app/[lang]/(main)/market-charts/market-chart-calendar-helpers"
import { MarketChartCalendarPanel } from "@/app/[lang]/(main)/market-charts/market-chart-calendar-panel"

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
    selectedEvent: null,
    selectedEventGroup: [],
    selectedEventKey: null,
    detailInChart: false,
    loading: false,
    refreshing: false,
    loadError: null,
    onImpactChange: vi.fn(),
    onRefresh: vi.fn(),
    onClose: vi.fn(),
    onBackToList: vi.fn(),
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

  afterEach(() => cleanup())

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

  it("keeps Upcoming within the supplied rolling window", async () => {
    const user = userEvent.setup()
    renderPanel()

    await user.click(screen.getByRole("tab", { name: "Sắp tới" }))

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
              selectedEvent: null,
              selectedEventGroup: [],
              selectedEventKey: null,
              detailInChart: false,
              loading: false,
              refreshing: false,
              loadError: null,
              onImpactChange: vi.fn(),
              onRefresh,
              onClose: vi.fn(),
              onBackToList: vi.fn(),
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
          selectedEvent={null}
          selectedEventGroup={[]}
          selectedEventKey={null}
          detailInChart={false}
          loading={false}
          refreshing={false}
          loadError={null}
          onImpactChange={vi.fn()}
          onRefresh={onRefresh}
          onClose={vi.fn()}
          onBackToList={vi.fn()}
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
          selectedEvent={null}
          selectedEventGroup={[]}
          selectedEventKey={null}
          detailInChart={false}
          loading={false}
          refreshing={false}
          loadError={viDictionary.marketCharts.calendar.loadError}
          onImpactChange={vi.fn()}
          onRefresh={onRefresh}
          onClose={vi.fn()}
          onBackToList={vi.fn()}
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

  it("keeps cached rows on refresh error and shares the impact filter callback", async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()
    const onImpactChange = vi.fn()
    renderPanel({
      loadError: viDictionary.marketCharts.calendar.loadError,
      refreshing: true,
      onRefresh,
      onImpactChange,
    })

    expect(screen.getByRole("status")).toHaveTextContent(
      viDictionary.marketCharts.calendar.stale
    )
    expect(screen.getByText("Past publication", { exact: false })).toBeVisible()

    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.calendar.filterImpacts,
      })
    )
    await user.click(
      screen.getByRole("checkbox", {
        name: viDictionary.marketCharts.controls.impactOptionLabels.HIGH,
      })
    )
    expect(onImpactChange).toHaveBeenCalledWith("HIGH", false)
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.marketCharts.calendar.refreshCalendar,
      })
    )
    expect(onRefresh).toHaveBeenCalledOnce()
  })

  it("shows one selected detail and lets the user move within the marker group", async () => {
    const user = userEvent.setup()
    const onSelectEvent = vi.fn()
    const selectedEventKey = getMarketChartCalendarEventKey(firstUpcoming)
    const { rerender } = renderPanel({
      selectedEvent: firstUpcoming,
      selectedEventGroup: [firstUpcoming, secondUpcoming],
      selectedEventKey,
      detailInChart: false,
      onSelectEvent,
    })

    expect(
      screen.getByRole("heading", { name: "First upcoming publication" })
    ).toBeVisible()
    expect(
      screen.queryByRole("heading", { name: "Second upcoming publication" })
    ).not.toBeInTheDocument()

    await user.click(
      screen.getByRole("button", { name: "Second upcoming publication" })
    )
    expect(onSelectEvent).toHaveBeenCalledWith(secondUpcoming, [
      firstUpcoming,
      secondUpcoming,
    ])

    rerender(
      <LocalizationProvider locale="vi" dictionary={viDictionary}>
        <MarketChartCalendarPanel
          allEvents={[secondUpcoming, pastEvent, firstUpcoming]}
          upcomingEvents={[firstUpcoming, secondUpcoming]}
          currentTimestamp={now}
          selectedImpacts={["HIGH"]}
          selectedEvent={secondUpcoming}
          selectedEventGroup={[firstUpcoming, secondUpcoming]}
          selectedEventKey={getMarketChartCalendarEventKey(secondUpcoming)}
          detailInChart={false}
          loading={false}
          refreshing={false}
          loadError={null}
          onImpactChange={vi.fn()}
          onRefresh={vi.fn()}
          onClose={vi.fn()}
          onBackToList={vi.fn()}
          onSelectEvent={onSelectEvent}
        />
      </LocalizationProvider>
    )
    expect(
      screen.getByRole("heading", { name: "Second upcoming publication" })
    ).toBeVisible()
  })
})
