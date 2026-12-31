import type { z } from "zod"
import type { Value, TElement, TText } from "platejs"

export type Block = z.core.util.JSONType
export const tokenType = "templateToken"
export const marks = {
  bold: "BOLD",
  italic: "ITALIC",
  underline: "UNDERLINE",
  strike: "STRIKETHROUGH",
  quote: "QUOTE",
  code: "MONOSPACE",
  list: "BULLET",
  numbered: "NUMBERED",
}
export function record(value: unknown): value is Record<string, Block> {
  return !!value && typeof value === "object" && !Array.isArray(value)
}
export function token(source: Block): TElement {
  return { type: tokenType, source, children: [{ text: "" }] }
}

// The editor model is local. Keep the original snapshot on each run so
// unknown marks, conditions and future block types survive unrelated edits.
export function toValue(blocks: Block[]): Value {
  const children: (TElement | TText)[] = []
  for (const source of blocks) {
    if (
      record(source) &&
      source.type === "TEXT" &&
      typeof source.text === "string"
    ) {
      const leaf: TText = { text: source.text, source }
      for (const [key, mark] of Object.entries(marks)) {
        if (
          source.format === mark ||
          (Array.isArray(source.marks) && source.marks.includes(mark))
        )
          leaf[key] = true
      }
      if (typeof source.url === "string") leaf.link = source.url
      children.push(leaf)
    } else {
      if (typeof children.at(-1)?.text !== "string") children.push({ text: "" })
      children.push(token(source))
    }
  }
  if (typeof children.at(-1)?.text !== "string") children.push({ text: "" })
  return [{ type: "p", children }]
}

function textSource(leaf: TText) {
  const source = record(leaf.source) ? leaf.source : {}
  const result: Record<string, Block> = {
    ...source,
    type: "TEXT",
    text: leaf.text,
  }
  const original = Array.isArray(source.marks) ? source.marks : []
  const next = original.slice()
  for (const [key, mark] of Object.entries(marks)) {
    if (leaf[key] && !original.includes(mark) && source.format !== mark)
      next.push(mark)
    if (!leaf[key]) {
      if (source.format === mark) delete result.format
      while (next.includes(mark)) next.splice(next.indexOf(mark), 1)
    }
  }
  if (next.length || Array.isArray(source.marks)) result.marks = next
  if (typeof leaf.link === "string") result.url = leaf.link
  else if (typeof source.url === "string") delete result.url
  return result
}
export function isPadding(node: TText | TElement) {
  return node.text === "" && !(record(node.source) && node.source.text === "")
}

// Split runs can share the same Slate marks. Give each resulting position
// its own stable local identity without replacing the original position ID.
export function fromValue(value: Value, ids: Map<string, string>): Block[] {
  const blocks: Block[] = []
  // A previous split may have been committed to a new editor snapshot.
  // Its id now belongs to that run and must never be allocated a second time.
  const reserved = new Set<string>()
  for (const parent of value) {
    for (const { source } of parent.children) {
      if (record(source) && typeof source.id === "string")
        reserved.add(source.id)
    }
  }
  const counts = new Map<string, number>()
  function append(leaf: TText) {
    if (isPadding(leaf)) return
    const source = textSource(leaf)
    const key = typeof source.id === "string" ? source.id : ""
    const n = counts.get(key) ?? 0
    counts.set(key, n + 1)
    if (!key || n) {
      const split = JSON.stringify([key, n])
      const prior = ids.get(split)
      if (!prior || reserved.has(prior)) ids.set(split, crypto.randomUUID())
      source.id = ids.get(split)!
    }
    blocks.push(source)
  }
  value.forEach(({ children }, index) => {
    if (index) append({ text: "\n" })
    for (const child of children) {
      if (typeof child.text === "string") append(child as TText)
      else if (child.type === tokenType) blocks.push(child.source as Block)
    }
  })
  return blocks
}
