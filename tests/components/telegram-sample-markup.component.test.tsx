// @vitest-environment jsdom
import { render, cleanup, screen } from "@testing-library/react"
import { afterEach, expect, it } from "vitest"
import {
  sampleMarkup,
  SampleText,
} from "@/app/[lang]/(main)/telegram/templates/editor/sample-markup"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"
import type { SimulationSample } from "@/app/[lang]/(main)/telegram/templates/editor/simulate"

afterEach(cleanup)
const sample: SimulationSample = {
  data: {
    V07: { state: "AVAILABLE", raw: "1.12030", text: "1.12030" },
    V10: { state: "AVAILABLE", raw: "WAIT", text: "Chờ" },
  },
  defaults: {
    MISSING: "Unavailable",
    NO_SIGNAL: "No signal",
    NO_EVENT: "No event",
  },
}
const price = { type: "DATA", field: "V07", id: "price" }
const text = (id: string, text: string) => ({ type: "TEXT", id, text })
const display = (blocks: Block[], input = sample) =>
  sampleMarkup(blocks, input, "[AI]")

it("keeps link and compatible marks only over the conflicting run without editing the draft", () => {
  const url = "https://example.org/path?a=1&b=2"
  const blocks: Block[] = [
    {
      type: "GROUP",
      id: "g",
      format: "MONOSPACE",
      blocks: [
        text("before", "abc"),
        {
          ...text("link", "<img>"),
          url,
          marks: ["ITALIC", "UNDERLINE", "STRIKETHROUGH"],
        },
        { ...price, format: "BOLD" },
        text("after", "123"),
      ],
    },
  ]
  const original = structuredClone(blocks)
  const { runs, length } = display(blocks)
  const { container } = render(<SampleText language="vi" runs={runs} />)
  expect(container.textContent).toBe("abc<img>1.12030123")
  expect(length).toBe(container.textContent?.length)
  expect(
    Array.from(container.querySelectorAll("code"), (node) => node.textContent)
  ).toEqual(["abc", "123"])
  expect(screen.getByRole("link")).toHaveAttribute("href", url)
  expect(container.querySelector("a s u em")).toHaveTextContent("<img>")
  expect(container.querySelector("strong")).toHaveTextContent("1.12030")
  expect(container.querySelector("img")).toBeNull()
  expect(blocks).toEqual(original)
})
it("keeps unsafe links inert and quote formatting on the active branch", () => {
  const { runs } = display([
    {
      type: "GROUP",
      id: "g",
      condition: { field: "V10", operator: "EQUALS", value: "BUY" },
      marks: ["MONOSPACE", "QUOTE"],
      blocks: [text("hidden", "Hidden")],
      otherwise: [{ ...price, url: "javascript:alert(1)" }],
    },
  ])
  const { container } = render(<SampleText language="en" runs={runs} />)
  expect(container.querySelector("blockquote")).toHaveTextContent("1.12030")
  expect(container.querySelector("a, code")).toBeNull()
})
it.each([3199, 3200, 4000, 4001])(
  "counts %i UTF-16 units after hiding and replacing fields including visible list prefixes",
  (size) => {
    const blocks: Block[] = [
      text("hide", "Old"),
      { ...price, id: "gone", field: "V12", onMissing: "HIDE_LINE" },
      text("newline", "\n"),
      { ...text("a", "😀"), format: "NUMBERED" },
      { ...price, format: "NUMBERED" },
      { ...text("tail", "x".repeat(size - 17)), format: "BULLET" },
    ]
    const result = display(blocks)
    expect(result.runs.map((item) => item.text).join("")).toBe(
      "1. 😀2. 1.12030• " + "x".repeat(size - 17)
    )
    expect(result.length).toBe(size)
  }
)
it("keeps static text even when actual publishing would be skipped", () => {
  expect(display([text("a", "Heading")])).toMatchObject({
    reason: "NO_VISIBLE_MARKET_CONTENT",
    length: 7,
    pending: false,
  })
})
it("does not infer missing data or choose Otherwise when custom content has not been generated", () => {
  const input = { ...sample, unresolvedAi: new Set(["idea"]) }
  const group = {
    id: "group",
    type: "GROUP",
    condition: { field: "idea", operator: "ABSENT" },
    blocks: [price],
    otherwise: [text("else", "False")],
  }
  const result = display(
    [{ type: "AI", id: "idea", fallback: "Missing" }, group],
    input
  )
  expect(result.pending).toBe(true)
  expect(result.runs.map((run) => run.text)).toEqual(["[AI]", "[AI]"])
})
it("checks directional projections without using the opposite direction", () => {
  const input: SimulationSample = {
    ...sample,
    data: {
      V25: { state: "AVAILABLE", text: "Both" },
      "V25:BREAKS_BELOW": { state: "MISSING" },
    },
  }
  const result = display(
    [
      {
        id: "p",
        type: "DATA",
        field: "V25",
        options: { direction: "BREAKS_BELOW" },
        condition: { field: "V25", operator: "PRESENT" },
      },
    ],
    input
  )
  expect(result.runs).toEqual([])
})
