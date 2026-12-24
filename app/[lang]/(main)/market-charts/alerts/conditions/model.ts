import type { AppLocale } from "@/app/lib/i18n/config"
import { formatNumber } from "@/app/lib/i18n/format"
import { copy } from "./copy"

export const operators = {
  level: [
    "gt",
    "gte",
    "lt",
    "lte",
    "reachBelow",
    "reachAbove",
    "touch",
    "crossAbove",
    "crossBelow",
  ],
  zone: ["inside", "outside", "enters", "exits"],
  movement: ["up", "down", "moves"],
  candle: [
    "closes",
    "closesAbove",
    "closesBelow",
    "closesInside",
    "closesOutside",
    "lastAbove",
    "lastBelow",
    "lastInside",
    "lastOutside",
  ],
} as const
export type Kind = keyof typeof operators
export type Operator = (typeof operators)[Kind][number]
export const intervals = ["1m", "5m", "15m", "30m", "1h"] as const
export type Leaf = {
  id: string
  operator: Operator
  price: string
  lower: string
  upper: string
  change: string
  interval: (typeof intervals)[number]
  unit: "%" | "price"
  not: boolean
}
type Logic = { logic: "AND" | "OR"; not: boolean }
export type Group = Logic & { id: string; children: Leaf[] }
export type Rule = Logic & { event?: Leaf; children: (Leaf | Group)[] }
export type PickTarget = { id: string; field: "price" | "lower" | "upper" }
export type Result = boolean | null
export type Preview = {
  time: string
  price?: number
  source?: string
  outcome?: Result
  latest?: { time: string; price?: number }
  invalidIds?: string[]
  duplicateIds?: string[]
  status:
    | "next"
    | "trigger"
    | "conditions"
    | "pending"
    | "skipped"
    | "event"
    | "waiting"
  eventTime?: boolean
  rows: Record<
    string,
    { result: Result; detail: string; skippedDetail?: string }
  >
  groups: Record<string, { before: Result; after: Result }>
  issue?: "contradictory" | "always"
}

export function conditionType(operator: Operator): Kind {
  if (operators.level.some((x) => x === operator)) return "level"
  if (operators.zone.some((x) => x === operator)) return "zone"
  if (operators.movement.some((x) => x === operator)) return "movement"
  return "candle"
}
export function isEvent(op: Operator) {
  return (
    op.startsWith("closes") ||
    [
      "reachBelow",
      "reachAbove",
      "touch",
      "crossAbove",
      "crossBelow",
      "enters",
      "exits",
    ].includes(op)
  )
}
export function fields(op: Operator) {
  if (op === "closes") return [] as const
  if (conditionType(op) === "movement") return ["change"] as const
  if (
    conditionType(op) === "zone" ||
    op.endsWith("Inside") ||
    op.endsWith("Outside")
  )
    return ["lower", "upper"] as const
  return ["price"] as const
}
export function leaf(data: Partial<Leaf>): Leaf {
  return {
    id: "first",
    operator: "gt",
    price: "",
    lower: "",
    upper: "",
    change: "",
    interval: "5m",
    unit: "%",
    not: false,
    ...data,
  }
}
export function singleRule(data: Partial<Leaf>): Rule {
  const item = leaf(data)
  return {
    logic: "AND",
    not: false,
    ...(isEvent(item.operator)
      ? { event: item, children: [] }
      : { children: [item] }),
  }
}
export function levelRule(
  price: string,
  operator: (typeof operators.level)[number] = "gt"
) {
  return singleRule({ price, operator })
}
export function leaves(rule: Rule) {
  return [
    ...(rule.event ? [rule.event] : []),
    ...rule.children.flatMap((x) => ("children" in x ? x.children : [x])),
  ]
}
export function isAdvanced(rule: Rule) {
  const items = leaves(rule)
  return (
    items.length !== 1 ||
    rule.not ||
    items[0].not ||
    rule.children.some((x) => "children" in x && x.not)
  )
}
export function compact(rule: Rule) {
  if (leaves(rule).length !== 1) return rule
  if (rule.event) return singleRule(rule.event)
  const only = rule.children[0]
  if (only && "children" in only && !only.not)
    return { ...rule, children: only.children }
  return rule
}
export function updateLeaf(rule: Rule, item: Leaf): Rule {
  const wasEvent = rule.event?.id === item.id
  if (isEvent(item.operator)) {
    return {
      ...rule,
      event: { ...item, not: false },
      children: rule.children.filter((x) => x.id !== item.id),
    }
  }
  if (wasEvent)
    return { ...rule, event: undefined, children: [item, ...rule.children] }
  const replace = (x: Leaf) => (x.id === item.id ? item : x)
  return {
    ...rule,
    children: rule.children.map((x) =>
      "children" in x ? { ...x, children: x.children.map(replace) } : replace(x)
    ),
  }
}
export function setPickedPrice(rule: Rule, target: PickTarget, price: string) {
  const item = leaves(rule).find((x) => x.id === target.id)
  return item && fields(item.operator).some((f) => f === target.field)
    ? updateLeaf(rule, { ...item, [target.field]: price })
    : rule
}
export function fieldError(
  item: Leaf,
  field: "price" | "lower" | "upper" | "change"
) {
  const value = item[field]
  if (
    !/^\d*\.?\d+$/.test(value) ||
    !Number.isFinite(Number(value)) ||
    Number(value) <= 0
  )
    return "positive"
  if (field === "upper" && Number(item.lower) >= Number(value)) return "bounds"
}
export function validRule(rule: Rule, preview?: Preview) {
  const items = leaves(rule)
  if (
    items.length < 1 ||
    items.length > 5 ||
    preview?.issue === "contradictory" ||
    (preview?.issue === "always" && !rule.event)
  )
    return false
  if (rule.event && (!isEvent(rule.event.operator) || rule.event.not))
    return false
  if (
    rule.children.some((x) =>
      "children" in x
        ? !x.children.length || x.children.some((y) => isEvent(y.operator))
        : isEvent(x.operator)
    )
  )
    return false
  return items.every(
    (x) =>
      operators[conditionType(x.operator)].some((op) => op === x.operator) &&
      fields(x.operator).every((field) => !fieldError(x, field))
  )
}
export function signature(item: Leaf) {
  const type = conditionType(item.operator)
  return [
    item.operator,
    item.not,
    ...fields(item.operator).map((f) => Number(item[f])),
    type === "movement" ? item.unit : "",
    type === "movement" || type === "candle" ? item.interval : "",
  ].join("|")
}
export function priceText(price: number, lang: AppLocale) {
  return formatNumber(price, lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 10,
    ...(price > 0 && price < 1e-10 ? { maximumSignificantDigits: 15 } : {}),
  })
}
export function conditionName(rule: Rule, asset: string, lang: AppLocale) {
  return asset + " · " + conditionSummary(rule, lang)
}
export function conditionSummary(rule: Rule, lang: AppLocale) {
  const t = copy[lang],
    items = leaves(rule)
  if (items.length !== 1) return items.length + " " + t.count
  const x = items[0],
    kind = conditionType(x.operator)
  const amount = fields(x.operator)
    .map((f) =>
      fieldError(x, f)
        ? "—"
        : f === "change"
          ? formatNumber(
              Number(x[f]),
              lang,
              Number(x[f]) < 1e-10
                ? { maximumSignificantDigits: 15 }
                : { maximumFractionDigits: 10 }
            ) + (x.unit === "%" ? "%" : "")
          : priceText(Number(x[f]), lang)
    )
    .join(" – ")
  return [
    "NOT "
      .repeat(
        Number(rule.not) +
          Number(x.not) +
          Number(rule.children.some((item) => "children" in item && item.not))
      )
      .trim(),
    t[x.operator],
    amount,
    kind === "movement"
      ? t.over + " " + x.interval
      : kind === "candle"
        ? x.interval
        : "",
  ]
    .filter(Boolean)
    .join(" ")
}
