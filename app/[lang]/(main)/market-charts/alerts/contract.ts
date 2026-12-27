import { z } from "zod"
import {
  fields,
  conditionType,
  singleRule,
  leaf,
  isEvent,
  leaves,
  type Rule,
  type Leaf,
  type Operator,
} from "./conditions/model"
import type { AlertRow } from "./manager/model"

import {
  signalErrors,
  currencyCodes,
  impacts,
  scopes,
  usesDuration,
} from "./conditions/signals"
const codes = {
  newEvent: "NEW_EVENT",
  withinLast: "WITHIN_LAST",
  beforeRelease: "BEFORE_RELEASE",
  released: "RELEASED",
  upcoming: "UPCOMING",
  recentlyReleased: "RECENTLY_RELEASED",
  eventWindow: "EVENT_WINDOW",
  gt: "GREATER_THAN",
  gte: "GREATER_THAN_OR_EQUAL",
  lt: "LESS_THAN",
  lte: "LESS_THAN_OR_EQUAL",
  reachBelow: "REACHES_FROM_BELOW",
  reachAbove: "REACHES_FROM_ABOVE",
  touch: "TOUCHES_OR_CROSSES",
  crossAbove: "CROSSES_ABOVE",
  crossBelow: "CROSSES_BELOW",
  inside: "INSIDE",
  outside: "OUTSIDE",
  enters: "ENTERS",
  exits: "EXITS",
  up: "UP_BY",
  down: "DOWN_BY",
  moves: "MOVES_BY",
  closes: "CLOSES",
  closesAbove: "CLOSES_ABOVE",
  closesBelow: "CLOSES_BELOW",
  closesInside: "CLOSES_INSIDE",
  closesOutside: "CLOSES_OUTSIDE",
  lastAbove: "LAST_CLOSE_ABOVE",
  lastBelow: "LAST_CLOSE_BELOW",
  lastInside: "LAST_CLOSE_INSIDE",
  lastOutside: "LAST_CLOSE_OUTSIDE",
} as const satisfies Record<Operator, string>
const types = {
  level: "PRICE_LEVEL",
  zone: "PRICE_ZONE",
  movement: "PRICE_MOVEMENT",
  candle: "CANDLE_CLOSE",
  marketEvent: "MARKET_EVENT",
  calendar: "ECONOMIC_CALENDAR",
} as const
const intervals = { "1m": 1, "5m": 5, "15m": 15, "30m": 30, "1h": 60 } as const
const id = z.number().int().positive()
const positive = z.number().positive()
function unique(values: string[]) {
  return new Set(values).size === values.length
}
const condition = z
  .strictObject({
    type: z.enum(types),
    operator: z.enum(codes),
    price: positive.optional(),
    lower: positive.optional(),
    upper: positive.optional(),
    change: positive.optional(),
    minutes: z.int().min(1).max(1440).optional(),
    beforeMinutes: z.int().min(0).max(1440).optional(),
    afterMinutes: z.int().min(0).max(1440).optional(),
    // Normalize unordered filters on both sides of the write and reconciliation checks.
    impacts: z
      .enum(impacts)
      .array()
      .min(1)
      .refine(unique)
      .transform((values) => impacts.filter((i) => values.includes(i)))
      .optional(),
    scope: z.enum(scopes).optional(),
    currencies: z
      .enum(currencyCodes)
      .array()
      .min(1)
      .refine(unique)
      .transform((values) => values.sort())
      .optional(),
    unit: z.enum(["PERCENT", "QUOTE"]).optional(),
  })
  .refine((c) => {
    const op = operatorOf(c.operator)
    const kind = conditionType(op)
    if (
      (kind === "movement" || kind === "candle") &&
      !Object.values(intervals).some((v) => v === c.minutes)
    )
      return false
    if (op === "eventWindow" && !c.beforeMinutes && !c.afterMinutes)
      return false
    const expected = [
      ...(usesDuration(op) ? ["minutes"] : []),
      ...(op === "eventWindow" ? ["beforeMinutes", "afterMinutes"] : []),
      ...(kind === "calendar"
        ? [
            "scope",
            "impacts",
            ...(c.scope === "SELECTED_CURRENCIES" ? ["currencies"] : []),
          ]
        : []),
      "type",
      "operator",
      ...fields(op),
      ...(kind === "movement"
        ? ["unit", "minutes"]
        : kind === "candle"
          ? ["minutes"]
          : []),
    ]
    return (
      types[kind] === c.type &&
      Object.keys(c).length === expected.length &&
      expected.every((k) => c[k as keyof typeof c] !== undefined) &&
      (!c.lower || (!!c.upper && c.lower < c.upper))
    )
  })
function operatorOf(code: string) {
  return (Object.keys(codes) as Operator[]).find((key) => codes[key] === code)!
}
export function encodeCondition(item: Leaf) {
  if (signalErrors(item).size) throw new Error("Invalid alert condition")
  const kind = conditionType(item.operator)
  return condition.parse({
    type: types[kind],
    operator: codes[item.operator],
    ...(usesDuration(item.operator) ? { minutes: Number(item.duration) } : {}),
    ...(item.operator === "eventWindow"
      ? {
          beforeMinutes: Number(item.beforeMinutes),
          afterMinutes: Number(item.afterMinutes),
        }
      : {}),
    ...(kind === "calendar"
      ? {
          scope: item.scope,
          impacts: item.impacts,
          ...(item.scope === "SELECTED_CURRENCIES"
            ? { currencies: item.currencies }
            : {}),
        }
      : {}),
    ...Object.fromEntries(
      fields(item.operator).map((f) => [f, Number(item[f])])
    ),
    ...(kind === "movement"
      ? { unit: item.unit === "%" ? "PERCENT" : "QUOTE" }
      : {}),
    ...(kind === "movement" || kind === "candle"
      ? { minutes: intervals[item.interval] }
      : {}),
  })
}
const stateLeaf = z.strictObject({
  condition: condition.refine((c) => !isEvent(operatorOf(c.operator))),
  negated: z.boolean().default(false),
})
const group = z.strictObject({
  logic: z.enum(["AND", "OR"]),
  negated: z.boolean().default(false),
  children: stateLeaf.array().min(1).max(5),
})
const combined = z
  .strictObject({
    type: z.literal("COMBINED"),
    event: condition.refine((c) => isEvent(operatorOf(c.operator))).optional(),
    state: group.extend({
      children: z.union([stateLeaf, group]).array().min(1).max(5),
    }),
  })
  .refine(
    (c) =>
      c.state.children.reduce(
        (sum, x) => sum + ("children" in x ? x.children.length : 1),
        c.event ? 1 : 0
      ) <= 5
  )
export const conditionSchema = z.union([condition, combined])
function stateItem(item: Leaf) {
  return { condition: encodeCondition(item), negated: item.not }
}
export function encodeRule(rule: Rule): z.infer<typeof conditionSchema> {
  const items = leaves(rule)
  if (
    items.length === 1 &&
    !rule.not &&
    !items[0].not &&
    !rule.children.some((x) => "children" in x && x.not)
  )
    return encodeCondition(items[0])
  return combined.parse({
    type: "COMBINED",
    ...(rule.event ? { event: encodeCondition(rule.event) } : {}),
    state: {
      logic: rule.logic,
      negated: rule.not,
      children: rule.children.map((x) =>
        "children" in x
          ? {
              logic: x.logic,
              negated: x.not,
              children: x.children.map(stateItem),
            }
          : stateItem(x)
      ),
    },
  })
}
const cooldowns = { 0: "off", 1: "1m", 5: "5m", 15: "15m", 60: "1h" } as const
const minutes = z.literal([0, 1, 5, 15, 60])
const frequency = z.enum(["ONLY_ONCE", "EVERY_OCCURRENCE"])
export function encodeFrequency(row: Pick<AlertRow, "frequency" | "cooldown">) {
  if (row.frequency === "once") return { frequency: "ONLY_ONCE" } as const
  const value = [...minutes.values].find((n) => cooldowns[n] === row.cooldown)
  if (value === undefined) throw new Error("Invalid cooldown")
  return { frequency: "EVERY_OCCURRENCE", cooldownMinutes: value } as const
}
const expiration = z.enum([
  "NEVER",
  "ONE_HOUR",
  "ONE_DAY",
  "SEVEN_DAYS",
  "CUSTOM",
])
const instant = z.iso.datetime({ offset: true })
export const timingSchema = z.object({
  title: z.string().optional(),
  occurredAt: instant.optional(),
  detectedAt: instant.optional(),
  scheduledAt: instant.optional(),
  firstActualSeenAt: instant.optional(),
  currency: z.string().optional(),
  impact: z.enum(impacts).optional(),
  actual: z.string().optional(),
  forecast: z.string().optional(),
  previous: z.string().optional(),
  startsAt: instant.optional(),
  endsAt: instant.optional(),
  nextEvaluationAt: instant.optional(),
  unavailable: z.enum(["NO_COVERAGE", "INCOMPLETE", "STALE"]).optional(),
})
export const expirySchema = z
  .strictObject({ expiration, expiresAt: instant.optional() })
  .refine((r) => (r.expiration === "CUSTOM") === (r.expiresAt !== undefined))
export type ExpirationInput = z.infer<typeof expirySchema>
export const createSchema = z
  .strictObject({
    frequency,
    cooldownMinutes: minutes.optional(),
    assetId: id,
    name: z.string().trim().min(1),
    condition: conditionSchema,
    telegram: z.boolean().optional(),
    expiration: expiration.optional(),
    expiresAt: instant.optional(),
    confirmDuplicate: z.literal(true).optional(),
  })
  .refine((r) => (r.expiration === "CUSTOM") === (r.expiresAt !== undefined))
  .refine(
    (r) =>
      (r.frequency === "EVERY_OCCURRENCE") ===
      (r.cooldownMinutes !== undefined),
    { path: ["cooldownMinutes"] }
  )
export const responseSchema = z
  .object({
    id,
    workspaceId: id,
    assetId: id,
    symbol: z.string().min(1),
    name: z.string().min(1),
    condition: conditionSchema,
    revision: id,
    status: z.enum(["ACTIVE", "COMPLETED", "PAUSED", "EXPIRED"]),
    waitingReason: z.string().nullable(),
    missingAt: z.iso.datetime({ offset: true }).nullable(),
    baseAt: z.iso.datetime({ offset: true }).nullable(),
    currentAt: z.iso.datetime({ offset: true }).nullable(),
    basePrice: z.number().nullable(),
    currentPrice: z.number().nullable(),
    frequency,
    cooldownMinutes: minutes.nullable(),
    cooldownUntil: z.iso.datetime({ offset: true }).nullable(),
    expiration,
    expiresAt: instant.nullable(),
    inApp: z.literal(true),
    telegram: z.boolean(),
    createdDate: z.iso.datetime({ offset: true }),
    lastModifiedDate: z.iso.datetime({ offset: true }).nullable(),
  })
  .refine((r) => (r.expiration === "NEVER") === (r.expiresAt === null))
  .refine((r) =>
    r.frequency === "ONLY_ONCE"
      ? r.cooldownMinutes === null && r.cooldownUntil === null
      : r.cooldownMinutes !== null &&
        (r.cooldownMinutes > 0 || r.cooldownUntil === null)
  )
export const usageSchema = z.object({
  active: z.number().int().nonnegative(),
  limit: z.number().int().nonnegative(),
  workspaceName: z.string().min(1),
  over: z.number().int().nonnegative(),
})
export const rejectionSchema = z.object({
  code: z.enum([
    "INVALID_FIELD",
    "ASSET_NOT_FOUND",
    "NOT_IN_WATCHLIST",
    "UNSUPPORTED_SOURCE",
    "QUOTA_EXCEEDED",
    "STALE_REVISION",
    "INVALID_STATUS",
    "OVER_LIMIT",
    "SLOT_CHANGED",
    "EXPIRED",
    "TELEGRAM_NOT_CONFIGURED",
  ]),
  field: z.string(),
})
export type CreateRequest = z.infer<typeof createSchema>
export type SavedAlert = AlertRow & { assetId: number; version: number }
// Tracking updates may share a revision. Never move a confirmed window backwards.
export function newerAlert(previous: SavedAlert | undefined, next: SavedAlert) {
  if (!previous || next.version > previous.version) return next
  if (next.version < previous.version) return previous
  if (next.status !== previous.status) return next
  const before = previous.movement
  const after = next.movement
  if (!before?.latestTime) return next
  if (!after?.latestTime) return previous
  const delta = Date.parse(after.latestTime) - Date.parse(before.latestTime)
  if (delta !== 0) return delta > 0 ? next : previous
  // Same 1m close: a late response cannot undo recovery of either endpoint.
  if (
    (before.reference !== null && after.reference === null) ||
    (before.latest !== null && after.latest === null)
  )
    return previous
  return next
}

// Expand the shortest round-trip decimal without re-rounding to chart precision.
function decimal(value: number) {
  const [coefficient, exponent] = String(value).split("e")
  if (!exponent) return coefficient
  const digits = coefficient.replace(".", "")
  const point = 1 + Number(exponent)
  return point <= 0
    ? "0." + "0".repeat(-point) + digits
    : digits.padEnd(point, "0")
}
function decodeLeaf(c: z.infer<typeof condition>, id: string, not = false) {
  const interval = (Object.keys(intervals) as Leaf["interval"][]).find(
    (key) => intervals[key] === c.minutes
  )
  return leaf({
    id,
    not,
    operator: operatorOf(c.operator),
    ...(usesDuration(operatorOf(c.operator))
      ? { duration: String(c.minutes) }
      : interval
        ? { interval }
        : {}),
    ...(c.scope && c.impacts
      ? { scope: c.scope, impacts: c.impacts, currencies: c.currencies ?? [] }
      : {}),
    ...(c.operator === "EVENT_WINDOW"
      ? {
          beforeMinutes: String(c.beforeMinutes),
          afterMinutes: String(c.afterMinutes),
        }
      : {}),
    unit: c.unit === "QUOTE" ? "price" : "%",
    ...Object.fromEntries(
      fields(operatorOf(c.operator)).map((f) => [f, decimal(c[f]!)])
    ),
  })
}
export function decodeRule(c: z.infer<typeof conditionSchema>): Rule {
  if (c.type !== "COMBINED") return singleRule(decodeLeaf(c, "first"))
  let index = 0
  const next = () => "C" + ++index
  const decode = (item: z.infer<typeof stateLeaf>) =>
    decodeLeaf(item.condition, next(), item.negated)
  return {
    logic: c.state.logic,
    not: c.state.negated,
    ...(c.event ? { event: decodeLeaf(c.event, next()) } : {}),
    children: c.state.children.map((x, i) =>
      "children" in x
        ? {
            id: "group-" + i,
            logic: x.logic,
            not: x.negated,
            children: x.children.map(decode),
          }
        : decode(x)
    ),
  }
}
export function toRow(record: z.infer<typeof responseSchema>): SavedAlert {
  const rule = decodeRule(record.condition)
  const items = leaves(rule)
  const active = record.status === "ACTIVE"
  const { baseAt, currentAt, basePrice, currentPrice } = record
  // Use one producer snapshot. Never fill a gap from chart prices or a previous read.
  const movement =
    active &&
    items.length === 1 &&
    conditionType(items[0].operator) === "movement"
  if (
    movement &&
    (!!baseAt !== !!currentAt ||
      (!currentAt && (basePrice !== null || currentPrice !== null)) ||
      (baseAt &&
        currentAt &&
        Date.parse(currentAt) - Date.parse(baseAt) !==
          intervals[items[0].interval] * 60000))
  )
    throw new Error("Invalid alert window")
  return {
    id: String(record.id),
    assetId: record.assetId,
    asset: record.symbol,
    name: record.name,
    version: record.revision,
    status: (
      {
        ACTIVE: "active",
        PAUSED: "paused",
        COMPLETED: "completed",
        EXPIRED: "expired",
      } as const
    )[record.status],
    waiting:
      active &&
      (record.waitingReason !== null ||
        (movement &&
          (!(Number(basePrice) > 0) || !(Number(currentPrice) > 0)))),
    waitingReason: active ? (record.waitingReason ?? undefined) : undefined,
    missingAt: active ? (record.missingAt ?? undefined) : undefined,
    movement: movement
      ? {
          reference: basePrice && basePrice > 0 ? basePrice : null,
          latest: currentPrice && currentPrice > 0 ? currentPrice : null,
          referenceTime: baseAt ?? "",
          latestTime: currentAt ?? "",
        }
      : undefined,
    frequency: record.frequency === "ONLY_ONCE" ? "once" : "every",
    cooldown: cooldowns[record.cooldownMinutes ?? 0],
    cooldownUntil: record.cooldownUntil ?? undefined,
    telegram: record.telegram,
    expiration: record.expiration,
    expiresAt: record.expiresAt ?? undefined,
    rule,
  }
}
