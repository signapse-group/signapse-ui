import { record, type Block } from "./composer-value"
import { isVariableId, type VariableId } from "./catalog"

const aliases: Record<string, VariableId> = {
  "asset.symbol": "V01",
  analysisTime: "V05",
  "price.requestedPrice": "V07",
  "reactionZones.support": "V17",
}
export function variableFor(field: unknown): VariableId | null {
  if (isVariableId(field)) return field
  return typeof field === "string" && Object.hasOwn(aliases, field)
    ? aliases[field]
    : null
}
export function conditionField(field: string) {
  return variableFor(field) ?? field
}

const trend = ["BULLISH", "BEARISH", "MIXED"]
const values: Partial<Record<VariableId, readonly string[]>> = {
  V01: [],
  V03: ["COMMODITY", "CRYPTO", "EQUITY", "ETF", "FX", "INDEX"],
  V10: ["BUY", "SELL", "WAIT"],
  V12: trend,
  V14: trend,
  V16: trend,
  V13: ["FLAT", "EXPANDING", "CONTRACTING", "STABLE"],
  V15: ["ABOVE_RANGE", "BELOW_RANGE", "INSIDE_RANGE"],
  V22: ["HIGH", "MEDIUM"],
}
export function comparisonValues(field: string): readonly string[] | null {
  const id = variableFor(field)
  return id ? (values[id] ?? null) : null
}

export type NodeFields = Record<string, Block>
export function aiSources(blocks: Block[]) {
  const sources = new Map<string, NodeFields>()
  function visit(items: Block[]) {
    for (const item of items) {
      if (!record(item)) continue
      const id = item.contentId ?? item.id
      if (
        item.type === "AI" &&
        typeof id === "string" &&
        id &&
        !variableFor(id) &&
        (!sources.has(id) || item.name || item.field)
      )
        sources.set(id, item)
      for (const key of ["blocks", "branches", "otherwise"]) {
        const children = item[key]
        if (Array.isArray(children)) visit(children)
      }
    }
  }
  visit(blocks)
  return sources
}

export function starterOperand(block: NodeFields) {
  const field = record(block.condition) ? block.condition.field : null
  return block.type === "AI" &&
    block.contentId == null &&
    typeof field === "string" &&
    !variableFor(field) &&
    !/^S\d\d$/.test(field) &&
    Array.isArray(block.sources) &&
    block.sources.includes(field)
    ? field
    : null
}

export function dailyField(block: NodeFields) {
  return (block.field === "V12" || block.field === "V13") &&
    record(block.options) &&
    block.options.timeframe === "D1"
    ? block.field
    : null
}

export function conditionDraft(
  selected: Block[],
  missingOnly: boolean
): NodeFields {
  const item = selected[0]
  if (
    selected.length === 1 &&
    record(item) &&
    !missingOnly &&
    dailyField(item) &&
    item.condition == null
  ) {
    return { ...item, condition: { field: item.field, operator: "PRESENT" } }
  }
  if (
    selected.length === 1 &&
    record(item) &&
    (missingOnly || item.type === "GROUP" || item.condition != null)
  )
    return { ...item }
  // A separate group keeps the selected tokens' own missing-data policy intact.
  return {
    type: "GROUP",
    blocks: selected,
    condition: { field: "", operator: "PRESENT" },
  }
}

export function replacement(
  draft: NodeFields,
  missingOnly: boolean,
  original: NodeFields | null = null
): Block[] {
  const result = { ...draft }
  if (missingOnly) return [result]
  if (result.type === "GROUP") {
    if (!result.id) result.id = crypto.randomUUID()
    return [result]
  }
  // Direct comparisons read the token's own timeframe. A GROUP cannot
  // represent a D1 operand, so the panel keeps such conditions inline.
  const daily = dailyField(result)
  if (
    starterOperand(result) ||
    (daily && record(result.condition) && result.condition.field === daily)
  )
    return [result]
  const separatePolicy =
    original &&
    (original.type === "DATA" || original.type === "AI") &&
    (original.onMissing !== result.onMissing ||
      original.fallback !== result.fallback)
  if (!result.branches && !result.otherwise && !separatePolicy) return [result]
  const group: NodeFields = {
    type: "GROUP",
    id: crypto.randomUUID(),
    blocks: [result],
  }
  for (const key of ["condition", "branches", "otherwise"]) {
    if (Object.hasOwn(result, key)) {
      group[key] = result[key]
      delete result[key]
    }
  }
  // Preserve the token policy when the condition matches but the token
  // itself has no value. Changes here affect the comparison only.
  for (const key of ["onMissing", "fallback"]) {
    if (Object.hasOwn(draft, key)) group[key] = draft[key]
    if (original) {
      if (Object.hasOwn(original, key)) result[key] = original[key]
      else delete result[key]
    }
  }
  return [group]
}

export function changeFallback(item: NodeFields, mode: string) {
  const next: NodeFields = { ...item, onMissing: mode }
  if (mode !== "TEXT") delete next.fallback
  return next
}

export function completeRule(rule: NodeFields) {
  if (typeof rule.field !== "string" || !rule.field.trim()) return false
  if (rule.operator === "PRESENT" || rule.operator === "ABSENT") return true
  if (rule.operator !== "EQUALS" && rule.operator !== "NOT_EQUALS") return false
  const choices = comparisonValues(rule.field)
  return (
    choices !== null &&
    typeof rule.value === "string" &&
    !!rule.value.trim() &&
    (!choices.length || choices.includes(rule.value))
  )
}
