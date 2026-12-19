import { z } from "zod"
import { list, scope } from "@/app/lib/watch-alerts"

export const signalV2 = process.env.NEXT_PUBLIC_SIGNAL_ENGINE_V2 === "1"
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
  "LEAVE",
  "INITIALIZE",
  "ANALYZE_AGAIN",
])
export const signalSnapshot = z.object({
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
        /^[a-f0-9]{64}$/.test(item.destination)
    )
  ),
  background: z.boolean(),
  autoSend: z.boolean(),
  target: z
    .object({
      destination: z.string().regex(/^[a-f0-9]{64}$/),
      label: z.string(),
      type: z.enum(["PRIVATE", "GROUP", "SUPERGROUP", "CHANNEL"]),
    })
    .nullish(),
})
export type SignalSnapshot = z.infer<typeof signalSnapshot>
