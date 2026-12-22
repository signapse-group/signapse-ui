// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { TelegramReview } from "@/app/[lang]/(main)/market-charts/alerts/history/telegram-review"

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it("previews five messages, cancels rerouting and turns off only Price alerts", async () => {
  vi.stubGlobal("PointerEvent", MouseEvent)
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <TelegramReview lang="en" />
    </LocalizationProvider>
  )
  await user.click(
    screen.getAllByRole("button", { name: "Preview messages" })[1]
  )
  for (const name of [
    "Price Level",
    "Price Zone",
    "Price Movement",
    "Candle Close",
    "Combined alert",
  ])
    expect(await screen.findByText(name)).toBeTruthy()
  await user.keyboard("{Escape}")
  const destination = screen.getByRole("combobox", {
    name: /Price alerts · Destination/,
  })
  await user.click(destination)
  await user.click(await screen.findByRole("option", { name: "Market Desk" }))
  expect(await screen.findByText(/3 alerts will use/)).toBeTruthy()
  await user.click(screen.getByRole("button", { name: "Cancel" }))
  expect(destination.textContent).toContain("Personal chat")
  const toggle = screen.getByRole("switch", { name: /Price alerts/ })
  await user.click(toggle)
  await user.click(await screen.findByRole("button", { name: "Disable" }))
  expect(toggle.getAttribute("aria-checked")).toBe("false")
  expect(
    screen
      .getByRole("switch", { name: /Signal Engine/ })
      .getAttribute("aria-checked")
  ).toBe("true")
})
