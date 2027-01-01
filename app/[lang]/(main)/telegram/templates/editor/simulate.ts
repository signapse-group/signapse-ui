import { isAiVariable, isVariableId } from "./catalog"
import { record, type Block } from "./composer-value"
import { completeRule, conditionField } from "./condition-model"
import { breaks } from "./content-range"

export type SampleValue = {
  state: "AVAILABLE" | "NO_SIGNAL" | "NO_EVENT" | "MISSING" | "FAILED"
  raw?: string | null
  text?: string | null
}

export type SimulationSample = {
  data: Readonly<Record<string, SampleValue>>
  // Already classified AI outputs, keyed by contentId (or the definition's id).
  ai?: Readonly<Record<string, SampleValue>>
  unresolvedAi?: ReadonlySet<string>
  defaults: Record<"MISSING" | "NO_SIGNAL" | "NO_EVENT", string>
  includeChart?: boolean
}

type Segment = { id: string; text: string; state: SampleValue["state"] }
type Failure = "INVALID_DOCUMENT" | "GENERATION_FAILED" | "CONTENT_TOO_LONG"
export type SimulationResult = {
  decision: "PUBLISH" | "SKIP" | "FAILED"
  reason: "MARKET_CONTENT" | "NO_VISIBLE_MARKET_CONTENT" | Failure
  segments: Segment[]
  includeChart: boolean
}

type Placement = Segment & { offset: number; fixed: boolean; market: boolean }
type Node = Record<string, Block>
const missing: SampleValue = { state: "MISSING" }

function lookup(values: SimulationSample["data"] | undefined, key: string) {
  return values && Object.hasOwn(values, key) ? values[key] : missing
}

function aiKey(block: Node) {
  return typeof block.contentId === "string" && block.contentId.trim()
    ? block.contentId
    : String(block.id)
}

function source(
  field: string,
  block: Node,
  children: Block | undefined,
  sample: SimulationSample
): SampleValue | undefined {
  const variable = conditionField(field)
  if (!isVariableId(variable)) {
    const starter =
      block.type === "AI" &&
      block.contentId == null &&
      Array.isArray(block.sources) &&
      block.sources.includes(field) &&
      !/^S\d\d$/.test(field)
    if (!starter && sample.unresolvedAi?.has(field)) return undefined
    return lookup(starter ? sample.data : sample.ai, field)
  }
  if (isAiVariable(variable)) {
    const placement =
      block.field === field
        ? block
        : Array.isArray(children) &&
          children.find(
            (child) =>
              record(child) && child.condition == null && child.field === field
          )
    if (placement && record(placement)) {
      if (sample.unresolvedAi?.has(aiKey(placement))) return undefined
      return lookup(sample.ai, aiKey(placement))
    }
  }
  if (variable === "V25" && block.field === variable && record(block.options)) {
    const direction = block.options.direction
    if (direction === "BREAKS_ABOVE" || direction === "BREAKS_BELOW")
      return lookup(sample.data, variable + ":" + direction)
  }
  const daily =
    (variable === "V12" || variable === "V13") &&
    variable === block.field &&
    record(block.options) &&
    block.options.timeframe === "D1"
  return lookup(sample.data, daily ? variable + ":D1" : variable)
}

// Only authored line breaks define scope. A generated paragraph, replacement
// or missing marker occupies one position, regardless of displayed length.
function hideScopes(
  layout: string,
  markers: number[],
  separator: RegExp,
  hidden: Uint8Array
) {
  let marker = 0,
    start = 0,
    preceding = 0
  if (!markers.length) return
  for (const boundary of layout.matchAll(separator)) {
    const end = boundary.index + boundary[0].length
    if (markers[marker] < boundary.index) {
      hidden.fill(1, start, end)
      while (markers[marker] < end) marker++
      if (marker === markers.length) return
    } else preceding = boundary.index
    start = end
  }
  hidden.fill(1, preceding)
}

function failed(reason: Failure): SimulationResult {
  return { decision: "FAILED", reason, segments: [], includeChart: false }
}

// Local simulation of a validated document, not a substitute for Apply checks.
// No generation, formatting, data fetching or delivery occurs here.
export function simulateTemplate(
  blocks: Block[],
  sample: SimulationSample
): SimulationResult {
  const result = evaluate(blocks, sample)
  if (result.decision === "SKIP") return { ...result, segments: [] }
  if (
    result.segments.reduce((length, item) => length + item.text.length, 0) >
    4000
  )
    return failed("CONTENT_TOO_LONG")
  return result
}

// Preview keeps the visible text even if delivery would skip or exceed the
// limit. An unresolved AI guard cannot choose either branch or a fallback.
export function previewSegments(
  blocks: Block[],
  sample: SimulationSample,
  placeholder: string
) {
  const pending = new Set<string>()
  const result = evaluate(blocks, sample, { pending, placeholder })
  return { ...result, pending }
}
function evaluate(
  blocks: Block[],
  sample: SimulationSample,
  preview?: { pending: Set<string>; placeholder: string }
): SimulationResult {
  const placements: Placement[] = []
  const lines: number[] = [],
    paragraphs: number[] = []
  let layout = ""
  function append(
    id: string,
    text: string | null | undefined,
    state: SampleValue["state"],
    market: boolean,
    fixed = false
  ): undefined {
    if (!text) return
    placements.push({ id, text, state, market, fixed, offset: layout.length })
    layout += fixed ? text : "#"
  }
  function displayText(value: SampleValue) {
    if (
      value.text?.trim() ||
      value.state === "AVAILABLE" ||
      value.state === "FAILED"
    )
      return value.text
    return sample.defaults[value.state]
  }
  function replace(
    block: Node,
    value: SampleValue,
    comparison: boolean
  ): Failure | undefined {
    const policy =
      block.onMissing ??
      (block.fallback != null ? "TEXT" : comparison ? "HIDE" : "DEFAULT")
    switch (policy) {
      case "HIDE":
        return
      case "HIDE_LINE":
      case "HIDE_PARAGRAPH":
        if (policy === "HIDE_LINE") lines.push(layout.length)
        else paragraphs.push(layout.length)
        layout += "#"
        return
      case "TEXT":
        if (typeof block.fallback !== "string" || !block.fallback.trim())
          return "INVALID_DOCUMENT"
        return append(String(block.id), block.fallback, "MISSING", false)
      case "DEFAULT":
        return append(String(block.id), displayText(value), "MISSING", false)
      default:
        return "INVALID_DOCUMENT"
    }
  }
  function unresolved(id: string): Failure | undefined {
    if (!preview) return "INVALID_DOCUMENT"
    preview.pending.add(id)
    return append(id, preview.placeholder, "AVAILABLE", false)
  }
  function display(block: Node, children: Block): Failure | undefined {
    const id = String(block.id)
    if (block.type === "GROUP") return visit(children)
    if (block.type === "TEXT" && typeof block.text === "string")
      return append(id, block.text, "AVAILABLE", false, true)
    const ai = block.type === "AI"
    const field =
      typeof block.field === "string" ? conditionField(block.field) : ""
    if (
      !ai &&
      (block.type !== "DATA" || !isVariableId(field) || isAiVariable(field))
    )
      return "INVALID_DOCUMENT"
    if (ai && sample.unresolvedAi?.has(aiKey(block))) return unresolved(id)
    const value = ai
      ? lookup(sample.ai, aiKey(block))
      : source(field, block, undefined, sample)
    if (!value) return unresolved(id)
    if (value.state === "FAILED") return "GENERATION_FAILED"
    if (value.state === "MISSING") return replace(block, value, false)
    const output =
      !ai && Object.hasOwn(sample.data, "@" + id)
        ? sample.data["@" + id]
        : value
    const market =
      ai ||
      !["V01", "V02", "V03", "V04", "V05", "V06", "V08", "V09", "V11"].includes(
        field
      )
    append(id, displayText(output), value.state, market)
  }
  function select(block: Node): Failure | undefined {
    if (block.condition == null) return display(block, block.blocks)
    if (block.branches != null && !Array.isArray(block.branches))
      return "INVALID_DOCUMENT"
    for (const branch of [block, ...(block.branches ?? [])]) {
      if (!record(branch) || !record(branch.condition))
        return "INVALID_DOCUMENT"
      const { field, operator, value } = branch.condition
      if (typeof field !== "string" || !completeRule(branch.condition))
        return "INVALID_DOCUMENT"
      const input = source(field, block, branch.blocks, sample)
      if (!input) return unresolved(String(block.id))
      if (input.state === "FAILED") return "GENERATION_FAILED"
      const present = input.state !== "MISSING"
      if (operator === "EQUALS" || operator === "NOT_EQUALS") {
        if (!present || !input.raw?.trim()) return replace(block, input, true)
        if ((input.raw === value) === (operator === "EQUALS"))
          return display(block, branch.blocks)
      } else if (operator === "PRESENT" || operator === "ABSENT") {
        if (present === (operator === "PRESENT"))
          return display(block, branch.blocks)
      } else return "INVALID_DOCUMENT"
    }
    return visit(block.otherwise ?? [])
  }
  function visit(nodes: Block): Failure | undefined {
    if (!Array.isArray(nodes)) return "INVALID_DOCUMENT"
    for (const node of nodes) {
      if (!record(node) || typeof node.id !== "string" || !node.id.trim())
        return "INVALID_DOCUMENT"
      const error = select(node)
      if (error) return error
    }
  }
  const error = visit(blocks)
  if (error) return failed(error)
  const hidden = new Uint8Array(layout.length)
  hideScopes(layout, lines, breaks.line, hidden)
  hideScopes(layout, paragraphs, breaks.paragraph, hidden)
  const segments: Segment[] = []
  let publish = false
  for (const item of placements) {
    const { offset, id, state } = item
    if (!item.fixed && hidden[offset]) continue
    const text = item.fixed
      ? item.text
          .split("")
          .filter((_, i) => !hidden[offset + i])
          .join("")
      : item.text
    if (!text) continue
    segments.push({ id, state, text })
    if (item.market && text.trim()) publish = true
  }
  if (!publish)
    return {
      decision: "SKIP",
      reason: "NO_VISIBLE_MARKET_CONTENT",
      includeChart: false,
      segments,
    }
  return {
    decision: "PUBLISH",
    reason: "MARKET_CONTENT",
    includeChart: sample.includeChart ?? true,
    segments,
  }
}
