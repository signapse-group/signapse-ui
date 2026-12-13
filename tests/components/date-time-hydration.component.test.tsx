// @vitest-environment jsdom

import { act } from "@testing-library/react"
import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import { expect, it, vi } from "vitest"

import { NewsOutletDateTime } from "@/app/[lang]/(main)/news-outlets/news-outlet-date-time"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider, useLocalization } from "@/app/lib/i18n/provider"

vi.mock("@/app/lib/i18n/time-zone", () => ({
  getBrowserTimeZone: () => "Asia/Ho_Chi_Minh",
}))

function Timestamps() {
  const { formatDateTime } = useLocalization()
  const options = { hour: "2-digit", minute: "2-digit" } as const
  const instant = "2026-01-15T08:00:00Z"
  return (
    <>
      <span>{formatDateTime(instant, options)}</span>
      <span>{formatDateTime(instant, { ...options, timeZone: "UTC" })}</span>
      <NewsOutletDateTime value="2026-08-31T03:07:49.784" />
    </>
  )
}

it("hydrates UTC instants before localizing and preserves outlet wall time", async () => {
  const tree = (
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <Timestamps />
    </LocalizationProvider>
  )
  const container = document.createElement("div")
  const times = () => Array.from(container.children, (node) => node.textContent)
  container.innerHTML = renderToString(tree)
  expect(times()).toEqual(["08:00", "08:00", "03:07 31/08/2026"])
  const onRecoverableError = vi.fn()
  const root = await act(async () =>
    hydrateRoot(container, tree, { onRecoverableError })
  )
  try {
    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(times()).toEqual(["15:00", "08:00", "03:07 31/08/2026"])
  } finally {
    act(() => root.unmount())
  }
})
