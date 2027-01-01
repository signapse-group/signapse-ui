// @vitest-environment jsdom
import { render, cleanup, screen } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { useSampleMessage } from "@/app/[lang]/(main)/telegram/templates/editor/sample-message"
import { Preview } from "@/app/[lang]/(main)/telegram/templates/editor/template-editor"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"
import type { TemplateSample } from "@/app/[lang]/(main)/telegram/templates/editor/sample-format"

afterEach(cleanup)
const selection = { asset: "XAU/USD", scenario: "FULL" }
const sample: TemplateSample = {
  ...selection,
  analysisTime: "2026-11-23T09:00:00+07:00",
  priceTime: "2026-11-23T08:59:45+07:00",
  timezone: "Asia/Bangkok",
  precision: 2,
  eventCurrency: null,
  evidence: {},
  projections: [],
  zones: {
    V17: [
      {
        lower: "3400.00",
        upper: "3425.00",
        timeframe: "D1",
        source: "RANGE_BOUNDARY_FALLBACK",
      },
    ],
  },
  variables: {
    V07: { state: "AVAILABLE", raw: "3600.32", en: "3600.32", vi: "3600.32" },
    V17: { state: "AVAILABLE", raw: null, en: "Support", vi: "Hỗ trợ" },
    V10: { state: "AVAILABLE", raw: "WAIT", en: "Wait", vi: "Chờ" },
  },
}
const price = { id: "price", type: "DATA", field: "V07" }
const onSelect = vi.fn()
function Harness({
  blocks,
  language = "VI",
  includeChart = true,
  denied = false,
}: {
  blocks: Block[]
  language?: string
  includeChart?: boolean
  denied?: boolean
}) {
  const preview = useSampleMessage({
    samples: [sample],
    blocks,
    language,
    includeChart,
    selection,
    onSelect,
    denied,
  })
  return <Preview preview={preview} />
}
function view(props: Parameters<typeof Harness>[0]) {
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <Harness {...props} />
    </LocalizationProvider>
  )
}
it("uses the template language, mirrors edits and never substitutes a different output language", () => {
  const stance = {
    type: "DATA",
    id: "v",
    field: "V10",
    options: { display: "LABEL" },
  }
  const code = { type: "DATA", id: "v", field: "V10" }
  const { rerender } = render(view({ blocks: [stance] }))
  expect(screen.getByText("Chờ")).toBeVisible()
  rerender(view({ blocks: [code] }))
  expect(screen.getByText("WAIT")).toBeVisible()
  expect(screen.getByText("3400.00–3425.00")).toBeVisible()
  rerender(view({ blocks: [price], includeChart: false }))
  expect(screen.getByText("3600.32")).toBeVisible()
  expect(screen.queryByRole("figure")).toBeNull()
  rerender(view({ blocks: [stance], language: "" }))
  expect(screen.queryByText(en.telegramIllustration.language)).toBeNull()
  expect(screen.getByText(en.telegramIllustration.chooseLanguage)).toBeVisible()
  rerender(view({ blocks: [stance], language: "ja" }))
  expect(screen.getByText(en.telegramIllustration.language)).toBeVisible()
  expect(screen.queryByText("Wait")).toBeNull()
  rerender(view({ blocks: [price], denied: true }))
  expect(screen.queryByText("3600.32")).toBeNull()
  expect(onSelect).not.toHaveBeenCalled()
})
it("distinguishes placeholder AI, skipped static text and incomplete conditions", () => {
  const { rerender } = render(
    view({ blocks: [{ id: "a", type: "AI", instruction: "Custom" }] })
  )
  expect(screen.getByText(en.telegramIllustration.pending)).toBeVisible()
  expect(screen.getByText("[Nội dung AI minh họa]")).toBeVisible()
  expect(screen.queryByText(en.telegramPreview.skipped)).toBeNull()
  rerender(view({ blocks: [{ id: "a", type: "TEXT", text: "Title" }] }))
  expect(screen.getByText("Title")).toBeVisible()
  expect(screen.getByText(en.telegramPreview.skipped)).toBeVisible()
  rerender(
    view({
      blocks: [{ ...price, condition: { field: "", operator: "EQUALS" } }],
    })
  )
  expect(screen.getByText(en.telegramIllustration.incomplete)).toBeVisible()
})
