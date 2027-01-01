import { expect, it } from "vitest"
import { starterCatalogSchema } from "@/app/lib/telegram/templates"
import originals from "../fixtures/telegram-template-starters.json"
import {
  formatSample,
  type TemplateSample,
} from "@/app/[lang]/(main)/telegram/templates/editor/sample-format"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"

const value = (raw: string, en = raw, vi = en) => ({
  state: "AVAILABLE" as const,
  raw,
  en,
  vi,
})
const time = "2026-11-23T09:00:00+07:00"
const near = {
  lower: "3475.96",
  upper: "3529.74",
  timeframe: "H4",
  source: "PIVOT_CLUSTER",
}
const far = {
  lower: "3400.00",
  upper: "3425.00",
  timeframe: "D1",
  source: "RANGE_BOUNDARY_FALLBACK",
}
const above =
  "Above 3805.50–3879.34, watch 3920.00–3950.00. Invalidated at 3475.96–3529.74."
const below =
  "Below 3475.96–3529.74, watch 3400.00–3425.00. Invalidated at 3805.50–3879.34."
const missing = { state: "MISSING" as const, raw: null, en: null, vi: null }
const sample: TemplateSample = {
  asset: "XAU/USD",
  scenario: "FULL",
  precision: 2,
  analysisTime: time,
  timezone: "Asia/Bangkok",
  priceTime: "2026-11-23T08:59:45+07:00",
  eventCurrency: "USD",
  variables: {
    V01: value("XAU/USD"),
    V03: value("COMMODITY", "Commodity", "Hàng hóa"),
    V04: value(time),
    V05: value(time),
    V06: value("Asia/Bangkok", "UTC+07:00"),
    V07: value("3600.32"),
    V08: value("USD"),
    V09: value("2026-11-23T08:59:45+07:00"),
    V10: value("WAIT"),
    V11: value("2", "2 days", "2 ngày"),
    V12: value("BEARISH", "Bearish", "Giảm"),
    "V12:D1": value("BULLISH", "Bullish", "Tăng"),
    V13: value("STABLE", "Stable"),
    "V13:D1": value("EXPANDING", "Expanding"),
    V14: value("MIXED", "Mixed", "Đan xen"),
    V15: value("ABOVE_RANGE", "Above range"),
    V16: value("BEARISH", "Bearish"),
    V17: value("3475.96–3529.74, 3400.00–3425.00"),
    V20: value("US services PMI", "US services PMI", "PMI dịch vụ Mỹ"),
    V21: value("2026-11-23T21:45:00+07:00"),
    V22: value("HIGH", "High", "Cao"),
    V23: value("51.20"),
    V24: value("50.80"),
    V25: value(above + " " + below),
    "V25:BREAKS_ABOVE": value(above),
    "V25:BREAKS_BELOW": value(below),
    V26: value("Summary", "Summary", "Tổng quan"),
    V27: value("Drivers"),
    V28: value("H4 Bearish"),
    V29: value("Watch support"),
    V30: value("Risk"),
  },
  zones: { V17: [near, far] },
  projections: (["BREAKS_ABOVE", "BREAKS_BELOW"] as const).map((direction) => ({
    direction,
    trigger: near,
    expected: far,
    invalidation: near,
  })),
  evidence: { S02: ["WAIT"], S04: ["H4 Bearish"] },
}
const field = (
  id: string,
  field: string,
  options: Record<string, string> = {}
) => ({ id, type: "DATA", field, options })
it("keeps precision and comparison data independent of each position", () => {
  const blocks = [
    field("p", "price.requestedPrice", { unit: "ON", grouping: "ON" }),
    field("bare", "V07"),
    field("symbol", "asset.symbol", { display: "NO_SLASH" }),
  ]
  const before = structuredClone(sample)
  const { data } = formatSample(sample, blocks, "vi")
  expect(data["@p"]).toMatchObject({ text: "3,600.32 USD", raw: "3600.32" })
  expect(data["@bare"].text).toBe("3600.32")
  expect(data["@symbol"]).toMatchObject({ raw: "XAU/USD", text: "XAUUSD" })
  expect(sample).toEqual(before)
  const fx = formatSample(
    {
      ...sample,
      precision: 5,
      variables: { ...sample.variables, V07: value("1.12030") },
    },
    blocks,
    "en"
  )
  expect(fx.data["@p"].text).toBe("1.12030 USD")
})
it("uses the provided offset, time and release metadata rather than the host timezone", () => {
  const { data } = formatSample(
    sample,
    [
      field("date", "V04", { pattern: "yyyy-MM-dd" }),
      field("day", "V04", { pattern: "dd/MM" }),
      field("month", "V04", { pattern: "dd MMM yyyy" }),
      field("clock", "analysisTime", { clock: "12H", seconds: "ON" }),
      field("timezone", "V06", { display: "ZONE_NAME" }),
      field("updated", "V09", { date: "ON" }),
      field("event", "V20", { currency: "ON" }),
      field("release", "V21", { timezone: "ON", display: "TIME" }),
      field("previous", "V24"),
    ],
    "en"
  )
  expect(
    Object.entries(data)
      .filter(([key]) => key.startsWith("@"))
      .map(([, v]) => v.text)
  ).toEqual([
    "2026-11-23",
    "23/11",
    "23 Nov 2026",
    "09:00:00 AM",
    "Asia/Bangkok",
    "23/11/2026 08:59",
    "US services PMI USD",
    "21:45 UTC+07:00",
    "50.80",
  ])
})
it("localizes structured labels without translating codes and preserves daily raw values", () => {
  const { data } = formatSample(
    sample,
    [
      field("stance", "V10", { display: "ICON_LABEL" }),
      field("trend", "V12", { timeframe: "D1" }),
      field("bias", "V14", { display: "ICON_LABEL" }),
      field("impact", "V22", { display: "CODE" }),
      field("days", "V11", { unit: "OFF" }),
    ],
    "VI"
  )
  expect(data["@stance"]).toMatchObject({ raw: "WAIT", text: "🟡 Chờ" })
  expect(data["@trend"]).toMatchObject({ raw: "BULLISH", text: "Tăng" })
  expect(data.V12.raw).toBe("BEARISH")
  expect(data["@bias"].text).toBe("🟡 Đan xen")
  expect(data["@impact"].text).toBe("HIGH")
  expect(data["@days"].text).toBe("2")
})
it("formats every alternative without reordering source bands or mixing projection directions", () => {
  const blocks = [
    {
      type: "GROUP",
      id: "g",
      blocks: [
        field("zones", "reactionZones.support", {
          layout: "LINES",
          display: "LOWER",
          source: "ON",
          timeframe: "ON",
          unit: "ON",
        }),
      ],
      branches: [
        {
          blocks: [
            field("nearest", "V17", {
              selection: "NEAREST_ONE",
              display: "UPPER",
            }),
          ],
        },
      ],
      otherwise: [
        field("down", "V25", { direction: "BREAKS_BELOW", icon: "ON" }),
        field("both", "V25", { layout: "LIST" }),
      ],
    },
  ]
  const { data } = formatSample(sample, blocks, "en")
  expect(data["@zones"].text).toBe(
    "3475.96 USD H4 high/low cluster\n3400.00 USD D1 20-candle boundary"
  )
  expect(data["@nearest"].text).toBe("3529.74")
  expect(data["@down"].text).toBe("↘ " + below)
  expect(data["@both"].text).toBe("• " + above + "\n• " + below)
})
it("never uses a preset outside the chosen sources or for a new instruction", () => {
  const input: TemplateSample = {
    ...sample,
    evidence: { S08: ["PMI"] },
    variables: {
      ...sample.variables,
      V28: value("H4"),
      V29: { ...missing, state: "NO_SIGNAL" },
    },
  }
  const result = formatSample(
    input,
    [
      { type: "AI", id: "plain", field: "V28" },
      { type: "AI", id: "macro", field: "V28", sources: ["S08"] },
      { type: "AI", id: "custom", field: "V28", instruction: "Fed only" },
      { type: "AI", id: "absent", field: "V28", sources: ["S04"] },
      { type: "AI", id: "masked", field: "V29", sources: ["S08"] },
      { type: "AI", id: "negative", field: "V29", sources: ["S09"] },
    ],
    "en"
  )
  expect(result.unresolvedAi).toEqual(new Set(["macro", "custom", "masked"]))
  expect(result.ai?.plain.text).toBe("H4")
  expect(result.ai?.absent.state).toBe("MISSING")
  expect(result.ai?.negative.state).toBe("NO_SIGNAL")
})
it("distinguishes classified negatives, missing data and AI that has no illustration", () => {
  const blocks: Block[] = [
    { id: "a", type: "AI", contentId: "shared" },
    { id: "b", type: "AI", field: "V29", contentId: "shared" },
    { id: "c", type: "AI", field: "V28" },
    { id: "d", type: "AI", name: "Custom" },
    { id: "overview", type: "AI", sources: ["quickView", "calendar"] },
    {
      id: "conversation",
      type: "AI",
      sources: ["price.requestedPrice", "asset.name"],
    },
    field("event", "V20", { currency: "ON" }),
    field("technical", "V12", { timeframe: "D1" }),
  ]
  const result = formatSample(
    {
      ...sample,
      variables: {
        ...sample.variables,
        V29: { ...missing, state: "NO_SIGNAL", en: "No signal" },
        V28: missing,
        "V12:D1": missing,
        V20: { ...missing, state: "NO_EVENT", en: "No event" },
      },
    },
    blocks,
    "en"
  )
  expect(result.data["@event"]).toMatchObject({
    state: "NO_EVENT",
    text: "No event",
  })
  expect(result.data["@technical"].state).toBe("MISSING")
  expect(result.ai?.shared.state).toBe("NO_SIGNAL")
  expect(result.ai?.c.state).toBe("MISSING")
  expect(result.data.quickView.state).toBe("AVAILABLE")
  expect(result.unresolvedAi).toEqual(
    new Set(["d", "overview", "conversation"])
  )
})
it("checks legacy instructions against the original catalog before showing an illustration", () => {
  const starters = starterCatalogSchema.parse(
    originals.filter((item) => item.content.language === "EN")
  )
  const blocks = starters.find((item) => item.key === "MORNING_BRIEF")!.content
    .configuration?.blocks
  if (!Array.isArray(blocks)) throw new Error("Missing starter")
  const original = blocks.find(
    (item) =>
      typeof item === "object" &&
      item !== null &&
      "id" in item &&
      item.id === "overview"
  )!
  expect(
    formatSample(sample, [original], "en", starters).ai?.overview.text
  ).toBe("Summary")
  expect(
    formatSample(sample, [original], "en").unresolvedAi?.has("overview")
  ).toBe(true)
  const edited: Block = {
    id: "overview",
    type: "AI",
    sources: ["quickView", "calendar"],
    instruction: "Only discuss the Fed",
  }
  expect(
    formatSample(sample, [edited], "en", starters).unresolvedAi?.has("overview")
  ).toBe(true)
})
