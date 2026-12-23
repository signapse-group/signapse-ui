// @vitest-environment jsdom
import { render, screen, cleanup, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { it, expect, vi, afterEach } from "vitest"
import { vi as dictionary } from "@/app/lib/i18n/dictionaries/vi"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  PresetPanel,
  useIndicatorPresets,
} from "@/app/[lang]/(main)/market-charts/market-chart-presets"
const send = vi.hoisted(() => vi.fn())
vi.mock("@/app/api/market-charts/indicator-presets", () => ({
  indicatorPresets: send,
}))
afterEach(() => {
  cleanup()
  send.mockReset()
})
const indicators = [
  {
    id: crypto.randomUUID(),
    name: "ATR" as const,
    calcParams: [14],
    visible: true,
  },
]
const preset = { id: 3, name: "Demo", config: { schemaVersion: 1, indicators } }
const data = { revision: 5, presets: [preset], defaultPresetId: 3 }
function mount() {
  const initialize = vi.fn(),
    apply = vi.fn()
  function App() {
    const controller = useIndicatorPresets(1, initialize)
    return (
      <PresetPanel items={indicators} controller={controller} apply={apply} />
    )
  }
  render(
    <LocalizationProvider locale="vi" dictionary={dictionary}>
      <App />
    </LocalizationProvider>
  )
  return { initialize, apply, user: userEvent.setup() }
}
it("initializes once, applies locally and preserves the name draft across a revision conflict", async () => {
  send
    .mockResolvedValueOnce({ data })
    .mockResolvedValueOnce({ error: "conflict" })
    .mockResolvedValueOnce({ data: { ...data, revision: 6 } })
    .mockResolvedValueOnce({
      data: { ...data, revision: 7, presets: [{ ...preset, name: "Next" }] },
    })
  const { user, initialize, apply } = mount()
  await user.click(await screen.findByText("Áp dụng"))
  expect(initialize).toHaveBeenCalledWith(indicators)
  expect(apply).toHaveBeenCalledWith(indicators)
  expect(send).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole("button", { name: "Đổi tên Demo" }))
  const field = screen.getByRole("textbox")
  await user.clear(field)
  await user.type(field, "Next")
  await user.click(screen.getByText("Xác nhận"))
  expect(await screen.findByRole("alert")).toHaveTextContent(
    dictionary.marketCharts.presets.errors.conflict
  )
  expect(field).toHaveValue("Next")
  expect(send).toHaveBeenCalledTimes(3)
  await user.click(screen.getByText("Xác nhận"))
  await screen.findByText("Next")
  expect(send.mock.calls[3][1]).toMatchObject({
    expectedRevision: 6,
    name: "Next",
    op: "rename",
  })
  expect(send.mock.calls[3][1].requestId).not.toBe(
    send.mock.calls[1][1].requestId
  )
  expect(initialize).toHaveBeenCalledTimes(1)
})
it("allows recovery after a failed initial read and blocks duplicate names", async () => {
  send
    .mockResolvedValueOnce({ error: "failure" })
    .mockResolvedValueOnce({ data })
  const { user } = mount()
  await user.click(await screen.findByText("Thử lại"))
  await user.click(await screen.findByText("Lưu bộ mới"))
  await user.type(screen.getByRole("textbox"), "demo")
  await user.click(screen.getByText("Xác nhận"))
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      dictionary.marketCharts.presets.errors.duplicate
    )
  )
  expect(send).toHaveBeenCalledTimes(2)
})
