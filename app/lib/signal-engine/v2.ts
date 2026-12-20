import { z } from "zod"
import { list, scope } from "@/app/lib/watch-alerts"

export const signalV2 = process.env.NEXT_PUBLIC_SIGNAL_ENGINE_V2 === "1"
export const reviewPolicy = z.strictObject({
  version: z.int().positive(),
  language: z.enum(["en", "vi"]),
  emphasis: z.enum(["SUMMARY", "ASSUMPTION", "CHANGE"]),
  research: z.enum(["STANDARD", "ADAPTIVE"]),
})
export type Policy = z.infer<typeof reviewPolicy>
export const manualNote = scope.extend({
  scope: z.uuid(),
  requestId: z.uuid(),
  version: z.int().positive(),
  note: z.string().trim().min(1).max(2000),
  destination: z.string().regex(/^[a-f0-9]{64}$/),
  language: z.enum(["vi", "en"]),
  confirmed: z.literal(true),
  historical: z.boolean(),
  sharedOptIn: z.boolean(),
})
export const manualOutcome = z.object({
  status: z.enum(["SENT", "FAILED", "UNKNOWN"]),
})
export const signalScope = scope.extend({
  viewer: z.uuid(),
  requestId: z.uuid(),
})
export const sessionAction = z.enum([
  "OPEN",
  "VISIBLE",
  "EVIDENCE",
  "LEAVE",
  "INITIALIZE",
  "ANALYZE_AGAIN",
])
export const monitorForm = z
  .object({
    digest: z.string().regex(/^[a-f0-9]{64}$/),
    fields: z
      .array(
        z.object({
          name: z.enum(["buffer", "tolerance", "bars"]),
          unit: z.string(),
          min: z.number().positive(),
          max: z.number().positive(),
          step: z.number().positive(),
          fixed: z.number().nullish(),
        })
      )
      .length(3),
  })
  .refine(
    ({ fields }) =>
      new Set(fields.map((f) => f.name)).size === 3 &&
      fields.every(
        (f) =>
          f.min <= f.max &&
          (f.name === "bars"
            ? Number.isInteger(f.fixed) &&
              f.fixed! >= f.min &&
              f.fixed! <= f.max
            : f.fixed == null && f.unit === "ATR")
      )
  )
export function validParameter(
  value: string,
  field: z.infer<typeof monitorForm>["fields"][number]
) {
  const n = Number(value)
  return (
    /^0[.]\d{1,2}$/.test(value) &&
    n >= field.min &&
    n <= field.max &&
    Math.abs(n / field.step - Math.round(n / field.step)) < 1e-8
  )
}
export const signalSnapshot = z.object({
  primary: z
    .object({
      scope: z.uuid(),
      task: z.uuid().nullish(),
      name: z.string().nullish(),
      direction: z.enum(["ALL", "BUY", "SELL"]),
      visible: z.boolean(),
    })
    .nullish(),
  monitorForm: monitorForm.optional(),
  stream: z.literal("BINANCE_SPOT/BTCUSDT/LAST"),
  assessment: z
    .object({
      scope: z.uuid(),
      version: z.int().positive(),
      gate: z.string(),
      until: z.iso.datetime({ offset: true }),
      thesis: z.string().nullish(),
      reason: z.string().nullish(),
      reviewed: z.iso.datetime({ offset: true }).nullish(),
      scenarios: z.partialRecord(
        z.enum(["BUY", "SELL"]),
        z.enum(["WAIT", "CONFIRMED"])
      ),
      evidence: z.array(z.string()),
      generation: z.int().positive().optional(),
      interruption: z
        .object({
          inactiveSince: z.iso.datetime({ offset: true }),
          reopened: z.iso.datetime({ offset: true }),
          reviewedSince: z.boolean(),
        })
        .nullish(),
      progress: z
        .object({
          status: z.string(),
          activation: z.iso.datetime({ offset: true }),
          deadline: z.iso.datetime({ offset: true }),
          level: z.string().nullish(),
          atr: z.string().nullish(),
          bars: z.int().nonnegative(),
          gap: z.string().nullish(),
        })
        .nullish(),
      entry: z
        .object({
          status: z.enum([
            "PENDING",
            "AVAILABLE",
            "OUT_OF_RANGE",
            "REVIEW_REQUIRED",
            "REQUEST_REVIEW",
            "UNKNOWN",
            "ENTRY_EXPIRED",
            "COMPLETE",
            "EXPIRE",
            "INVALIDATE",
            "BLOCK_CONFIRM",
          ]),
          confirmed: z.iso.datetime({ offset: true }),
          entryUntil: z.iso.datetime({ offset: true }),
          until: z.iso.datetime({ offset: true }),
          revision: z.int().positive(),
          lower: z.string(),
          upper: z.string(),
          stop: z.string(),
          targets: z.array(z.string()).min(1),
          lastObservation: z.iso.datetime({ offset: true }).nullish(),
        })
        .transform((entry) => {
          if (entry.status !== "AVAILABLE") return entry
          const now = Date.now()
          const last = entry.lastObservation
            ? Date.parse(entry.lastObservation)
            : 0
          return last > now ||
            last + 10000 <= now ||
            Date.parse(entry.entryUntil) <= now ||
            Date.parse(entry.until) <= now
            ? { ...entry, status: "UNKNOWN" as const }
            : entry
        })
        .nullish(),
      reviewState: z.string().nullish(),
      cutoff: z.iso.datetime({ offset: true }).nullish(),
      tradeTime: z.iso.datetime({ offset: true }).nullish(),
      capturedLast: z
        .string()
        .regex(/^\d+(?:\.\d+)?$/)
        .nullish(),
      assumptions: z.array(z.string()).optional(),
    })
    .nullish(),
  tasks: list.refine((items) =>
    items.every(
      (item) =>
        item.symbol === "BTC/USDT" &&
        item.priceBasis === "LAST" &&
        item.streamId === "BINANCE_SPOT/BTCUSDT/LAST" &&
        (/^[a-f0-9]{64}$/.test(item.destination) ||
          (item.destination === "LOCAL" && item.analysis != null))
    )
  ),
  background: z.boolean(),
  autoSend: z.boolean(),
  manualSend: z.boolean().optional(),
  target: z
    .object({
      destination: z.string().regex(/^[a-f0-9]{64}$/),
      label: z.string(),
      type: z.enum(["PRIVATE", "GROUP", "SUPERGROUP", "CHANNEL"]),
    })
    .nullish(),
})
export type SignalSnapshot = z.infer<typeof signalSnapshot>
