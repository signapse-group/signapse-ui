// @vitest-environment jsdom
import { useState } from "react"
import { render, screen, cleanup } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { IndicatorDialog } from "@/app/[lang]/(main)/market-charts/market-chart-indicator-dialog"
import type { IndicatorConfig } from "@/app/[lang]/(main)/market-charts/market-chart-indicators"
import type { IndicatorEditorData } from "@/app/[lang]/(main)/market-charts/market-chart-canvas"

afterEach(cleanup)

it("adds once across catalogs and commits a separate copy only after Apply", async () => {
  const user = userEvent.setup()
  const changes = vi.fn()
  const data = {
    theme: { lines: [{ color: "#ff9600", size: 1 }] },
    indicator: { figures: [{ key: "atr", type: "line" }] },
  } as unknown as IndicatorEditorData
  function Harness() {
    const [items, setItems] = useState<IndicatorConfig[]>([])
    return (
      <LocalizationProvider dictionary={dictionary} locale="vi">
        <IndicatorDialog
          open
          onOpenChange={() => {}}
          finalFocus={() => true}
          volume
          items={items}
          getEditor={() => data}
          onChange={(next) => {
            changes(next)
            setItems(next)
          }}
        />
      </LocalizationProvider>
    )
  }
  render(<Harness />)
  const button = (name: RegExp) => screen.getByRole("button", { name })
  const tab = (name: RegExp) => user.click(screen.getByRole("tab", { name }))
  await user.click(await screen.findByRole("button", { name: /^ATR / }))
  expect(button(/^ATR /)).toBeDisabled()
  await tab(/^Signapse/)
  expect(button(/^ATR /)).toBeDisabled()
  await tab(/^Đang dùng/)
  await user.click(button(/^Nhân bản ATR/))
  const period = screen.getByRole("spinbutton", { name: /Chu kỳ/ })
  await user.clear(period)
  await user.type(period, "21")
  await user.click(button(/^Hủy$/))
  expect(changes).toHaveBeenCalledTimes(1)
  await user.click(button(/^Nhân bản ATR/))
  const fresh = screen.getByRole("spinbutton", { name: /Chu kỳ/ })
  expect(fresh).toHaveValue(14)
  await user.clear(fresh)
  await user.type(fresh, "21")
  expect(changes).toHaveBeenCalledTimes(1)
  await user.click(button(/^Áp dụng$/))
  const [source, copy] = changes.mock.lastCall![0]
  expect(source.calcParams).toEqual([14])
  expect(copy.calcParams).toEqual([21])
  expect(source.id).not.toBe(copy.id)
  await user.click(button(/^Xóa ATR \(21\)/))
  await user.click(button(/^Ẩn ATR/))
  await tab(/^Tất cả/)
  expect(button(/^ATR /)).toBeDisabled()
  await tab(/^Đang dùng/)
  await user.click(button(/^Xóa ATR/))
  await tab(/^Tất cả/)
  expect(button(/^ATR /)).toBeEnabled()
}, 15000)
