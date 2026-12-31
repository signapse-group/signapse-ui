import { expect, it } from "vitest"
import {
  partition,
  selectedRange,
  tokenRange,
} from "@/app/[lang]/(main)/telegram/templates/editor/content-range"
import {
  toValue,
  record,
} from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"

const tag = { id: "price", type: "DATA", field: "V07" }
const lead = {
  id: "lead",
  type: "TEXT",
  text: "☀️\n\nA\nB",
  marks: ["BOLD"],
  url: "https://example.org",
}
const tail = { id: "tail", type: "TEXT", text: "!\n" }
const last = { id: "end", type: "TEXT", text: "\nEnd" }
const blocks = [lead, tag, tail, last]
it.each(["\r", "\r\n", "\u2028", "\u2029", "\u0085"])(
  "isolates a line separated by %j",
  (separator) => {
    const input = [
      { ...lead, text: "A" + separator },
      tag,
      { ...tail, text: separator + "B" },
    ]
    expect(partition(input, tokenRange(input, 1), "line")?.selected).toEqual([
      tag,
    ])
  }
)
it("keeps line and paragraph boundaries across runs, including links and blank lines", () => {
  const range = tokenRange(blocks, 1)
  expect(partition(blocks, range, "item")?.selected).toEqual([tag])
  const line = partition(blocks, range, "line")!
  expect(line.before).toEqual([{ ...lead, text: "☀️\n\nA\n" }])
  expect(line.selected).toEqual([
    { ...lead, id: expect.any(String), text: "B" },
    tag,
    { ...tail, text: "!" },
  ])
  expect(line.after).toEqual([
    { ...tail, id: expect.any(String), text: "\n" },
    last,
  ])
  const paragraph = partition(blocks, range, "paragraph")!
  expect(paragraph.selected[0]).toMatchObject({ text: "A\nB" })
  expect(paragraph.after).toEqual([
    { ...tail, id: expect.any(String), text: "\n" },
    last,
  ])
})
it("splits both ends of a selection without duplicating ids or tearing an emoji", () => {
  const input = [{ ...lead, text: "😀abcdef" }]
  expect(partition(input, { start: 1, end: 2 }, "item")).toBeNull()
  const { before, selected, after } = partition(
    input,
    { start: 2, end: 5 },
    "item"
  )!
  const runs = [...before, ...selected, ...after].filter(record)
  expect(runs.map((b) => b.text)).toEqual(["😀", "abc", "def"])
  expect(new Set(runs.map((b) => b.id)).size).toBe(3)
  expect(input[0].text).toBe("😀abcdef")
})
it("accounts for padding, reversed selection, inline voids and Enter", () => {
  const value = [...toValue([tag, tag]), ...toValue([tail])]
  expect(
    selectedRange(value, {
      anchor: { path: [1, 0], offset: 1 },
      focus: { path: [0, 2], offset: 0 },
    })
  ).toEqual({ start: 1, end: 4 })
  expect(selectedRange(value, null)).toBeNull()
  expect(partition(blocks, { start: 2, end: 4 }, "item")).toBeNull()
})
