import { expect, it } from "vitest"
import {
  simulateTemplate,
  type SampleValue,
  type SimulationSample,
} from "@/app/[lang]/(main)/telegram/templates/editor/simulate"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"

const defaults = {
  MISSING: "Unavailable",
  NO_EVENT: "No event",
  NO_SIGNAL: "No signal",
}
const value = (raw: string, text = raw): SampleValue => ({
  state: "AVAILABLE",
  raw,
  text,
})
const price = { type: "DATA", id: "p", field: "price.requestedPrice" }
const quote = value("1.12030")
const unavailable: SampleValue = { state: "MISSING" }
const failed: SampleValue = { state: "FAILED" }
const text = (id: string, text: string) => ({ id, type: "TEXT", text })
const group = {
  type: "GROUP",
  id: "g",
  condition: { field: "V12", operator: "NOT_EQUALS", value: "BEARISH" },
  blocks: [text("n", "Not down ")],
  otherwise: [text("d", "Down ")],
}
const skip = {
  decision: "SKIP",
  reason: "NO_VISIBLE_MARKET_CONTENT",
  includeChart: false,
  segments: [],
}
function simulate(
  blocks: Block[],
  data: SimulationSample["data"] = {},
  ai?: SimulationSample["ai"]
) {
  return simulateTemplate(blocks, { data, ai, defaults })
}
function output(result: ReturnType<typeof simulate>) {
  return result.segments.map((s) => s.text).join("")
}

it.each([
  [value("BULLISH", "BEARISH"), "Not down "],
  [value("BEARISH", "Tăng"), "Down "],
  [unavailable, ""],
  [value("", "Down"), ""],
] as const)(
  "checks raw H4 trend without falling through on missing comparisons %j",
  (V12, label) => {
    expect(output(simulate([group, price], { V07: quote, V12 }))).toBe(
      label + quote.text
    )
  }
)
it("orders branches and stops on absent operands before the next condition or otherwise", () => {
  const rule: Block = {
    ...group,
    branches: [
      {
        condition: { field: "V10", operator: "EQUALS", value: "BUY" },
        blocks: [text("buy", "Buy ")],
      },
      {
        condition: { field: "V20", operator: "ABSENT" },
        blocks: [text("none", "Quiet ")],
      },
    ],
    fallback: "Unknown ",
  }
  const run = (V12: SampleValue, V10: SampleValue) =>
    simulate([rule, price], { V07: quote, V12, V10 })
  expect(output(run(value("BULLISH"), failed))).toBe("Not down 1.12030")
  expect(run(value("BEARISH"), unavailable).segments[0]).toEqual({
    id: "g",
    state: "MISSING",
    text: "Unknown ",
  })
  expect(output(run(value("BEARISH"), value("WAIT")))).toBe("Quiet 1.12030")
  expect(output(run(value("BEARISH"), value("BUY")))).toBe("Buy 1.12030")
})
it.each(["V12", "V13"])(
  "keeps D1 separate from H4 and uses @id only for text: %s",
  (field) => {
    const raw = field === "V12" ? "BULLISH" : "EXPANDING"
    const trend = {
      id: "trend",
      type: "DATA",
      field,
      options: { timeframe: "D1" },
      condition: { field, operator: "EQUALS", value: raw },
    }
    const data = {
      [field]: value(raw),
      "@trend": { ...unavailable, text: "Rising" },
    }
    expect(simulate([trend], data)).toEqual(skip)
    expect(
      simulate([trend], {
        ...data,
        [field]: failed,
        [field + ":D1"]: value(raw),
      }).segments
    ).toEqual([{ id: "trend", state: "AVAILABLE", text: "Rising" }])
  }
)
it("distinguishes AI results by content ID, resolves a self guard and reuses the same output", () => {
  const first = {
    type: "AI",
    field: "V28",
    id: "first",
    contentId: "one",
    condition: { field: "V28", operator: "PRESENT" },
  }
  const second = { ...first, id: "second", contentId: "two" }
  const again = { type: "AI", id: "again", contentId: "one" }
  const result = simulate(
    [first, second, again],
    { V28: value("generic") },
    { one: value("A"), two: unavailable }
  )
  expect(output(result)).toBe("AA")
  expect(result.segments.map((s) => s.id)).toEqual(["first", "again"])
})
it("resolves a child guard and keeps legacy evidence and custom AI namespaces separate", () => {
  const item = { type: "AI", id: "risk", field: "V30" }
  const child = {
    ...group,
    condition: { field: "V30", operator: "PRESENT" },
    blocks: [item],
  }
  const starter = {
    id: "overview",
    type: "AI",
    sources: ["quickView", "calendar"],
    condition: { field: "quickView", operator: "PRESENT" },
  }
  const unrelated = {
    type: "GROUP",
    id: "other",
    condition: starter.condition,
    blocks: [price],
  }
  const data = { quickView: value("fact"), V30: unavailable, V07: quote }
  expect(
    output(
      simulate([child, starter, unrelated], data, {
        overview: value("AI"),
        risk: value("Risk "),
      })
    )
  ).toBe("Risk AI")
})
it.each(["NO_SIGNAL", "NO_EVENT"] as const)(
  "publishes explicit %s but never a fallback alone",
  (state) => {
    const field = state === "NO_SIGNAL" ? "V25" : "V20"
    const blocks: Block[] = [
      { id: "asset", type: "DATA", field: "asset.symbol" },
      {
        type: "DATA",
        id: "e",
        field,
        onMissing: "TEXT",
        fallback: defaults[state],
      },
    ]
    const data = { V01: value("Gold") }
    expect(simulate(blocks, data)).toEqual(skip)
    expect(
      simulateTemplate(blocks, {
        data: { ...data, [field]: { state } },
        defaults,
        includeChart: false,
      })
    ).toMatchObject({
      decision: "PUBLISH",
      includeChart: false,
      segments: [{ text: "Gold" }, { state, text: defaults[state] }],
    })
  }
)
it("keeps default and custom replacements missing and omits hidden tokens", () => {
  const event = { type: "DATA", id: "event", field: "V20" }
  const result = simulate(
    [
      event,
      { ...event, id: "custom", fallback: "Later" },
      { ...event, id: "hide", onMissing: "HIDE" },
      price,
    ],
    { V07: quote }
  )
  expect(result.segments).toEqual([
    { id: "event", state: "MISSING", text: defaults.MISSING },
    { id: "custom", state: "MISSING", text: "Later" },
    { id: "p", state: "AVAILABLE", text: quote.text },
  ])
})
const hide = { type: "DATA", field: "V20", id: "h", onMissing: "HIDE_LINE" }
it("hides a whole line even across split CRLF runs and rechecks market eligibility", () => {
  const blocks = [
    text("a", "Intro\r"),
    text("b", "\nEvent "),
    hide,
    { id: "t", type: "DATA", field: "V12" },
    text("c", " suffix\r\nNext "),
    price,
  ]
  expect(output(simulate(blocks, { V12: value("BULLISH"), V07: quote }))).toBe(
    "Intro\r\nNext 1.12030"
  )
  expect(simulate(blocks, { V12: value("BULLISH") })).toEqual(skip)
  expect(
    output(
      simulate(
        [
          price,
          text("a", "\nend"),
          hide,
          text("b", "\nlast"),
          { ...hide, id: "h2" },
        ],
        { V07: quote }
      )
    )
  ).toBe("1.12030")
})
it("uses only fixed blank lines to delimit a hidden paragraph", () => {
  const result = simulate(
    [
      text("a", "Header\r\n"),
      text("b", "\r\nStart\r\n"),
      { type: "AI", id: "ai" },
      { ...hide, onMissing: "HIDE_PARAGRAPH" },
      text("c", "\nEnd\n"),
      text("d", "\nPrice "),
      price,
    ],
    { V07: quote },
    { ai: value("one\n\ntwo") }
  )
  expect(output(result)).toBe("Header\r\n\r\nPrice 1.12030")
})
it("never replaces selected failures or sends a partial result", () => {
  const ai = { type: "AI", id: "ai", fallback: "safe" }
  for (const result of [
    simulate([price, ai], { V07: quote }, { ai: failed }),
    simulate([price, group], { V12: failed, V07: quote }),
    simulate([price], { V07: failed }),
  ]) {
    expect(result).toEqual({
      ...skip,
      decision: "FAILED",
      reason: "GENERATION_FAILED",
    })
  }
})
it("rejects incomplete conditions and counts visible UTF-16 units", () => {
  expect(
    simulate([{ ...group, condition: { field: "V12", operator: "EQUALS" } }])
  ).toEqual({ ...skip, decision: "FAILED", reason: "INVALID_DOCUMENT" })
  expect(simulate([price], { V07: value("😀".repeat(2000)) })).toMatchObject({
    decision: "PUBLISH",
    includeChart: true,
  })
  expect(simulate([price], { V07: value("😀".repeat(2000) + "!") })).toEqual({
    ...skip,
    decision: "FAILED",
    reason: "CONTENT_TOO_LONG",
  })
})
