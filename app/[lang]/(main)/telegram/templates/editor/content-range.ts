import type { Value, TRange } from "platejs"
import { record, type Block } from "./composer-value"

export type Span = { start: number; end: number }
export type Scope = "item" | "line" | "paragraph"

// Keep offsets in Slate's UTF-16 units. Inline voids count as one character.
export function selectedRange(
  value: Value,
  selection: TRange | null
): Span | null {
  if (!selection) return null
  function offset(point: TRange["anchor"]) {
    let n = 0
    for (const [row, parent] of value.entries()) {
      for (const [index, child] of parent.children.entries()) {
        if (row === point.path[0] && index === point.path[1])
          return n + point.offset
        n += typeof child.text === "string" ? child.text.length : 1
      }
      n++
    }
    return null
  }
  const a = offset(selection.anchor),
    b = offset(selection.focus)
  return a === null || b === null
    ? null
    : { start: Math.min(a, b), end: Math.max(a, b) }
}

function run(block: Block) {
  return record(block) &&
    block.type === "TEXT" &&
    typeof block.text === "string"
    ? block.text
    : "\uFFFC"
}
export function tokenRange(blocks: Block[], index: number) {
  const start = blocks.slice(0, index).map(run).join("").length
  return { start, end: start + run(blocks[index]).length }
}
export const breaks = {
  line: /\r\n|[\r\n\v\f\u0085\u2028\u2029]/g,
  paragraph: /(?:\r\n|\r(?!\n)|[\n\v\f\u0085\u2028\u2029]){2,}/g,
}
export function partition(blocks: Block[], span: Span, scope: Scope) {
  let { start, end } = span
  const text = blocks.map(run).join("")
  if (start < 0 || end > text.length || start > end) return null
  if (scope !== "item") {
    const separator = breaks[scope]
    let before = 0,
      after = text.length
    for (const match of text.matchAll(separator)) {
      const right = match.index + match[0].length
      if (right <= start) before = right
      else if (match.index >= end) {
        after = match.index
        break
      }
    }
    start = before
    end = after
  }
  if (!text.slice(start, end).trim()) return null
  for (const at of [start, end]) {
    if (
      /[\uD800-\uDBFF]/.test(text.charAt(at - 1)) &&
      /[\uDC00-\uDFFF]/.test(text.charAt(at))
    )
      return null
  }
  const before: Block[] = [],
    selected: Block[] = [],
    after: Block[] = []
  let pos = 0
  for (const block of blocks) {
    const content = run(block)
    const limit = pos + content.length
    if (limit <= start) before.push(block)
    else if (pos >= end) after.push(block)
    else if (pos >= start && limit <= end) selected.push(block)
    else if (record(block)) {
      const split = (a: number, b: number) => ({
        ...block,
        id: a === 0 ? block.id : crypto.randomUUID(),
        text: content.slice(a, b),
      })
      const left = Math.max(0, start - pos),
        right = Math.min(content.length, end - pos)
      if (left) before.push(split(0, left))
      selected.push(split(left, right))
      if (right < content.length) after.push(split(right, content.length))
    }
    pos = limit
  }
  return { before, selected, after }
}
