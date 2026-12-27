import { z } from "zod"
import { conditionSchema, timingSchema } from "../contract"

const id = z.number().int().positive()
const time = z.iso.datetime({ offset: true })
const result = z.enum(["TRUE", "FALSE", "UNKNOWN"])
const measurement = z.object({
  kind: z.enum(["PRICE_LEVEL", "PRICE_ZONE", "MOVEMENT", "CANDLE_CLOSE"]),
  operator: z.enum([
    "GT",
    "GTE",
    "LT",
    "LTE",
    "INSIDE",
    "OUTSIDE",
    "RISE",
    "FALL",
    "ABSOLUTE",
  ]),
  unit: z.enum(["QUOTE", "PERCENT"]).optional(),
  minutes: id.optional(),
  threshold: z.number().optional(),
  upper: z.number().optional(),
  actual: z.number().optional(),
  current: z.number().optional(),
  at: time.optional(),
  base: z.number().optional(),
  baseAt: time.optional(),
  missing: z
    .enum([
      "QUOTE_UNAVAILABLE",
      "EXPECTED_END",
      "CLOSE_UNAVAILABLE",
      "INVALID_PRICE",
    ])
    .optional(),
  missingAt: time.optional(),
})
const state = z.object({
  id: z.string(),
  beforeNot: result,
  value: result,
  measurement: measurement.optional(),
  timing: timingSchema.optional(),
  get children(): z.ZodArray<typeof state> {
    return z.array(state)
  },
})
export type Evidence = z.infer<typeof state>
export const eventSchema = z
  .object({
    eventId: z.uuid(),
    workspaceId: id,
    alertId: id,
    assetId: id,
    symbol: z.string().min(1),
    name: z.string().min(1),
    revision: z.number().int().nonnegative(),
    condition: conditionSchema,
    frequency: z.enum(["ONLY_ONCE", "EVERY_OCCURRENCE"]),
    cooldownMinutes: z.literal([0, 1, 5, 15, 60]).optional(),
    expiration: z.enum([
      "NEVER",
      "ONE_HOUR",
      "ONE_DAY",
      "SEVEN_DAYS",
      "CUSTOM",
    ]),
    expiresAt: time.optional(),
    telegram: z.boolean(),
    marketTime: time,
    processedAt: time,
    outcome: z.enum(["TRIGGERED", "SUPPRESSED"]),
    reason: z.enum(["MATCHED", "COOLDOWN"]),
    remainingMicros: id.optional(),
    anchor: z.enum([
      "TICK",
      "CANDLE_CLOSE",
      "MARKET_EVENT",
      "ECONOMIC_CALENDAR",
      "STATE",
    ]),
    previous: z.number().optional(),
    previousAt: time.optional(),
    current: z.number().optional(),
    timing: timingSchema.optional(),
    filter: state.optional(),
    inAppStatus: z.enum(["PENDING", "RECEIVED", "SUPPRESSED"]),
    telegramStatus: z.enum([
      "OFF",
      "PENDING",
      "SENT",
      "RETRYING",
      "FAILED",
      "CANCELLED",
    ]),
  })
  .refine((e) => {
    const suppressed = e.outcome === "SUPPRESSED"
    const event =
      e.condition.type === "COMBINED" ? e.condition.event : e.condition
    if (e.condition.type === "COMBINED" && !e.filter) return false
    if (suppressed && e.telegramStatus !== "OFF") return false
    const priced = e.anchor === "TICK" || e.anchor === "CANDLE_CLOSE"
    if (priced !== (e.current !== undefined)) return false
    switch (event?.operator) {
      case "NEW_EVENT":
        if (e.anchor !== "MARKET_EVENT" || !e.timing?.detectedAt) return false
        break
      case "RELEASED":
      case "BEFORE_RELEASE":
        if (e.anchor !== "ECONOMIC_CALENDAR" || !e.timing?.scheduledAt)
          return false
        if (
          event.operator === "RELEASED" &&
          (!e.timing.firstActualSeenAt || e.timing.actual === undefined)
        )
          return false
        break
      default:
        if (e.timing || (!priced && (e.anchor !== "STATE" || !e.filter)))
          return false
    }
    return (
      suppressed === (e.reason === "COOLDOWN") &&
      suppressed === (e.remainingMicros !== undefined) &&
      suppressed === (e.inAppStatus === "SUPPRESSED") &&
      (e.frequency === "EVERY_OCCURRENCE") ===
        (e.cooldownMinutes !== undefined) &&
      (!event?.operator.startsWith("CROSSES_") ||
        (e.previous !== undefined && !!e.previousAt))
    )
  })
export type HistoryRecord = z.infer<typeof eventSchema>
export const ownerSchema = z.object({ userId: id, workspaceId: id })
export type Owner = z.infer<typeof ownerSchema>
export const pageSize = 50
export const querySchema = z.object({
  page: z.number().int().nonnegative(),
  outcome: z.enum(["TRIGGERED", "SUPPRESSED", "ALL"]),
  assetId: id.optional(),
  eventIds: z.array(z.uuid()).min(1).max(pageSize).optional(),
  eventId: z.uuid().optional(),
})
export type HistoryQuery = z.infer<typeof querySchema>
export const deliverySchema = z
  .object({
    eventId: z.uuid(),
    status: eventSchema.shape.telegramStatus,
    nextAttemptAt: time.nullable(),
    cancellationReason: z
      .enum([
        "DESTINATION_CHANGED",
        "ROUTE_OFF",
        "ALERT_DELETED",
        "OPTED_OUT",
        "CONDITION_CHANGED",
        "NEWER_SENT",
        "ACCESS_LOST",
        "ACCESS_CHANGED",
      ])
      .nullable(),
    attempts: z
      .array(
        z.object({
          attempt: id.max(4),
          startedAt: time,
          finishedAt: time,
          error: z
            .enum([
              "UNCONFIRMED",
              "RATE_LIMITED",
              "ACCESS_LOST",
              "REJECTED",
              "UNAVAILABLE",
            ])
            .nullable(),
          retryAt: time.nullable(),
        })
      )
      .max(4),
  })
  .refine(
    (d) =>
      (d.status === "RETRYING") === (d.nextAttemptAt !== null) &&
      (d.status === "CANCELLED") === (d.cancellationReason !== null) &&
      d.attempts.every(
        (a, i) =>
          a.attempt === i + 1 &&
          Date.parse(a.finishedAt) >= Date.parse(a.startedAt)
      )
  )
export type DeliveryRecord = z.infer<typeof deliverySchema>
