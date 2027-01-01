// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as vietnamese } from "@/app/lib/i18n/dictionaries/vi"
import {
  SamplePreview,
  defaultSampleSelection,
  type SamplePreviewProps,
} from "@/app/[lang]/(main)/telegram/templates/editor/sample-preview"

const t = en.telegramPreview
const scroll = HTMLElement.prototype.scrollIntoView
beforeEach(() => {
  if (!window.PointerEvent) vi.stubGlobal("PointerEvent", MouseEvent)
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  HTMLElement.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  HTMLElement.prototype.scrollIntoView = scroll
})

function Fixture(props: Partial<SamplePreviewProps>) {
  const [selection, onSelect] = useState(defaultSampleSelection)
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <SamplePreview
        selection={selection}
        onSelect={onSelect}
        image={<span>chart</span>}
        body={<b>gold</b>}
        length={4}
        time="09:00"
        {...props}
      />
    </LocalizationProvider>
  )
}

it("keeps the scenario when changing assets, restores focus and updates the message in place", async () => {
  const user = userEvent.setup()
  const { rerender } = render(<Fixture />)
  const asset = screen.getByRole("combobox", { name: t.asset })
  expect(asset).toHaveTextContent("XAU/USD")
  expect(screen.getByText(t.sample)).toBeVisible()
  const advanced = screen.getByRole("button", {
    name: en.telegramPreview.scenario,
  })
  await user.click(advanced)
  expect(await screen.findAllByRole("menuitemradio")).toHaveLength(7)
  expect(
    screen.getByRole("menuitemradio", { name: t.scenarios.FULL })
  ).toHaveAttribute("aria-checked", "true")
  await user.click(
    screen.getByRole("menuitemradio", { name: t.scenarios.NO_EVENT })
  )
  await waitFor(() => expect(advanced).toHaveFocus())
  await user.click(asset)
  expect(
    (await screen.findAllByRole("option")).map((item) => item.textContent)
  ).toEqual(["XAU/USD", "BTC/USDT", "EUR/USD", "WTI"])
  await user.click(screen.getByRole("option", { name: "EUR/USD" }))
  rerender(<Fixture body={<em>1.12030</em>} length={7} />)
  expect(asset).toHaveTextContent("EUR/USD")
  expect(screen.getByText(t.scenarios.NO_EVENT)).toBeVisible()
  expect(screen.getByRole("article")).toHaveTextContent("1.12030")
  expect(screen.getByText("09:00")).toBeVisible()
  expect(screen.getByText("7 / 4,000")).toBeVisible()
  expect(screen.queryByText("gold")).toBeNull()
})

it("supports keyboard selection in Vietnamese without changing the asset", async () => {
  const user = userEvent.setup()
  const onSelect = vi.fn()
  render(
    <LocalizationProvider dictionary={vietnamese} locale="vi">
      <SamplePreview
        selection={defaultSampleSelection}
        onSelect={onSelect}
        body="Vàng"
        length={4}
      />
    </LocalizationProvider>
  )
  const button = screen.getByRole("button", {
    name: vietnamese.telegramPreview.scenario,
  })
  button.focus()
  await user.keyboard("{Enter}")
  await screen.findAllByRole("menuitemradio")
  await user.keyboard("{End}{Enter}")
  expect(onSelect).toHaveBeenCalledWith({
    asset: "XAU/USD",
    scenario: "MISSING_TECHNICAL",
  })
})

it("keeps static text and its count on skipped posts without showing an image or send time", () => {
  const { rerender } = render(<Fixture skipped />)
  expect(screen.getByText(t.skipped)).toBeVisible()
  expect(screen.getByText("gold")).toBeVisible()
  expect(screen.getByText("4 / 4,000")).toBeVisible()
  expect(screen.queryByText("chart")).toBeNull()
  expect(screen.queryByText("09:00")).toBeNull()
  rerender(<Fixture skipped body={null} length={undefined} />)
  expect(screen.getByText(t.skipped)).toBeVisible()
  expect(screen.getByText("0 / 4,000")).toBeVisible()
  expect(screen.queryByRole("article")).toBeNull()
})

it.each(["denied", "loading", "error", "failed"] as const)(
  "hides previous text and image on %s",
  (state) => {
    render(<Fixture {...{ [state]: true }} />)
    expect(screen.getByText(t[state])).toBeVisible()
    expect(screen.queryByText("chart")).toBeNull()
    expect(screen.queryByText("gold")).toBeNull()
    expect(screen.queryByText("09:00")).toBeNull()
    expect(screen.queryByText("4 / 4,000")).toBeNull()
    if (state === "denied") expect(screen.queryByRole("combobox")).toBeNull()
  }
)

it("only requests another sample on explicit retry", async () => {
  const user = userEvent.setup()
  const onRetry = vi.fn()
  render(<Fixture error onRetry={onRetry} />)
  expect(onRetry).not.toHaveBeenCalled()
  await user.click(screen.getByRole("button", { name: en.common.retry }))
  expect(onRetry).toHaveBeenCalledOnce()
})

it.each([3199, 3200, 4000, 4001])(
  "uses the supplied visible character count at %i",
  (length) => {
    render(<Fixture length={length} />)
    expect(
      screen.getByText(length.toLocaleString("en-US") + " / 4,000")
    ).toBeVisible()
    if (length < 3200) expect(screen.queryByRole("status")).toBeNull()
    else
      expect(screen.getByRole("status")).toHaveTextContent(
        length > 4000
          ? en.telegramApply.over.replace("{count}", "1")
          : en.telegramApply.near
      )
  }
)
