// @vitest-environment jsdom
import type { ReactNode } from "react"
import {
  render,
  screen,
  cleanup,
  within,
  fireEvent,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, it, expect, vi } from "vitest"
import {
  AlertReview,
  ReviewSession,
} from "@/app/[lang]/(main)/market-charts/alerts/review"
import {
  expiryAt,
  localInput,
} from "@/app/[lang]/(main)/market-charts/alerts/expiry"
import {
  priceMarks,
  CrosshairAlertAction,
} from "@/app/[lang]/(main)/market-charts/alerts/chart-alerts"
import { singleRule } from "@/app/[lang]/(main)/market-charts/alerts/conditions"

vi.mock("@/components/app-sidebar", () => ({ AppSidebar: () => null }))
vi.mock("@/components/app-header", () => ({ AppHeader: () => null }))
vi.mock("@/components/ui/sidebar", () => ({
  SidebarProvider: "div",
  SidebarInset: "div",
}))
vi.mock("@/app/lib/i18n/provider", () => ({
  useLocalization: () => ({ locale: "en" }),
}))
vi.mock(
  "@/app/[lang]/(main)/market-charts/alerts/history/telegram-review",
  () => ({ TelegramReview: () => null })
)
vi.mock("@/app/[lang]/(main)/market-charts/alerts/review-chart", () => ({
  ReviewChart: ({ alerts }: { alerts: { panel: ReactNode } }) => alerts.panel,
}))
afterEach(cleanup)
function open(scenario: string) {
  render(<AlertReview scenario={scenario} />)
  return userEvent.setup()
}
const button = (name: string) => screen.getByRole("button", { name })
const field = () => screen.getByLabelText("Alert name")
it("keeps the repeating draft when adding a condition in the review fixture", async () => {
  const user = open("create")
  fireEvent.change(field(), { target: { value: "Custom threshold" } })
  const price = screen.getByLabelText(/Target price/)
  fireEvent.change(price, { target: { value: "92200" } })
  await user.click(button("Every occurrence"))
  const cooldown = () => screen.getByRole("combobox", { name: "Cooldown" })
  await user.click(cooldown())
  await user.click(await screen.findByRole("option", { name: "15m" }))
  await user.click(button("Add condition"))
  expect(field()).toHaveValue("Custom threshold")
  expect(screen.getAllByLabelText(/Target price/)[0]).toHaveValue("92200")
  expect(button("Every occurrence")).toHaveAttribute("aria-pressed", "true")
  expect(cooldown()).toHaveTextContent("15m")
})
describe("Alert Foundation navigation", () => {
  it("opens sample alerts on the chart without replacing the selected asset or draft", async () => {
    const user = userEvent.setup()
    const focusAsset = vi.fn()
    function session(symbol: string, price: number) {
      return (
        <ReviewSession
          scenario="closed"
          visited={false}
          chart={{
            symbol,
            price,
            precision: 2,
            source: "Spot",
            workspace: "Desk QA",
            focusAsset,
            render: (slot) => (
              <>
                {slot.toggle}
                {slot.panel}
                {slot.overlay}
              </>
            ),
          }}
        />
      )
    }
    const { rerender } = render(session("SOL/USDT", 153.121234))
    await user.click(button("Price alerts"))
    expect(screen.getByText(/Desk QA/)).toBeVisible()
    expect(
      screen.getAllByRole("button", { name: "Breakout confirmation" })
    ).toHaveLength(1)
    await user.click(button("Create alert"))
    expect(screen.getByLabelText(/Target price/)).toHaveValue("153.12")
    expect(screen.getByText("Spot")).toBeVisible()
    rerender(session("ETH/USDT", 3200))
    expect(screen.getByLabelText(/Target price/)).toHaveValue("153.12")
    await user.click(button("Cancel"))
    await user.click(button("Create alert"))
    expect(screen.getByLabelText(/Target price/)).toHaveValue("3200.00")
    expect(focusAsset).not.toHaveBeenCalled()
  })
  it("blocks invalid quota submissions on both paths and allows a paused save", async () => {
    const user = open("manager")
    await user.click(button("Create alert"))
    fireEvent.change(field(), { target: { value: " " } })
    expect(button("Create alert")).toBeDisabled()
    expect(button("Manage active alerts")).toBeDisabled()
    fireEvent.change(field(), { target: { value: "Draft" } })
    await user.click(button("Manage active alerts"))
    const dialog = within(await screen.findByRole("dialog"))
    expect(
      dialog.getByRole("button", { name: "Pause & activate" })
    ).toBeDisabled()
    await user.click(dialog.getByRole("button", { name: "Save as paused" }))
    expect(button("Resume Draft")).toBeVisible()
    expect(screen.getByText("5 / 5")).toBeVisible()
  })
  it("retains duplicate draft through details and quota cancel", async () => {
    const user = open("duplicate")
    const name = (field() as HTMLInputElement).value
    await user.click(button("View existing alert"))
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Back",
      })
    )
    expect(field()).toHaveValue(name)
    await user.click(button("Create anyway"))
    await user.click(
      within(await screen.findByRole("dialog")).getByRole("button", {
        name: "Cancel",
      })
    )
    expect(field()).toHaveValue(name)
  })
  it("keeps automatic naming when a saved draft is edited", async () => {
    const user = open("create")
    const initial = (field() as HTMLInputElement).value
    await user.click(button("Create alert"))
    await user.click(button("Edit " + initial))
    fireEvent.change(screen.getByLabelText(/Target price/), {
      target: { value: "96555" },
    })
    expect(field()).not.toHaveValue(initial)
    await user.click(button("Cancel"))
    expect(button(initial)).toBeVisible()
  })
  it("keeps an edit on conflict and reloads only on request", async () => {
    const user = open("conflict")
    expect(field()).toHaveValue("BTC breakout watch")
    expect(button("Save changes")).toBeDisabled()
    await screen.findByText("This alert was updated elsewhere.")
    await user.click(button("Reload latest"))
    expect(field()).not.toHaveValue("BTC breakout watch")
    expect(button("Save changes")).toBeEnabled()
    await user.keyboard("{Escape}")
    expect(button("Breakout confirmation")).toBeVisible()
  })
  it("retains a custom draft on toast navigation and opens the right event", async () => {
    const user = open("draft-toast")
    fireEvent.change(field(), { target: { value: "My draft" } })
    await user.click(screen.getByText(/View details/))
    expect(
      screen.getByRole("button", { expanded: true }).textContent
    ).toContain("16:01")
    await user.click(button("Resume draft"))
    expect(field()).toHaveValue("My draft")
  })
  it("rejects past, invalid and normalized dates", () => {
    const now = Date.now()
    for (const local of [
      "",
      "2026-02-30T20:00",
      localInput(new Date(now - 60000)),
    ])
      expect(expiryAt({ preset: "custom", local }, now)).toBeNull()
    expect(expiryAt({ preset: "hour", local: "" }, now)).toBe(
      new Date(now + 3600000).toISOString()
    )
  })
  it("exposes only drawable prices, with independent zone handles", async () => {
    expect(priceMarks(singleRule({ operator: "up", change: "2" }))).toEqual([])
    expect(priceMarks(singleRule({ operator: "closes" }))).toEqual([])
    expect(
      priceMarks(
        singleRule({ operator: "inside", lower: "100", upper: "110" })
      ).map((p) => p.target.field)
    ).toEqual(["lower", "upper"])
    const onCreate = vi.fn()
    render(<CrosshairAlertAction lang="en" price="104" onCreate={onCreate} />)
    await userEvent.click(button("Create alert · 104"))
    expect(onCreate).toHaveBeenCalledWith("104")
  })
})
