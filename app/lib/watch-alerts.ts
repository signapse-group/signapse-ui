import { z } from "zod"

const key = z.uuid()
const index = z.int().nonnegative()
const instant = z.iso.datetime({ offset: true })
const price = z.string().regex(/^-?\d+(\.\d+)?$/)
const language = z.enum(["en", "vi"])
const route = z.union([
  z.literal("fixture-private"),
  z.string().regex(/^[a-f0-9]{64}$/),
])
export const fixtureMarkets = {
  1: {
    symbol: "XAU/USD",
    priceBasis: "BID",
    streamId: "VantageMarkets-Live 13/XAUUSD/BID",
  },
  2: {
    symbol: "BTC/USDT",
    priceBasis: "LAST",
    streamId: "BINANCE_SPOT/BTCUSDT/LAST",
  },
} as const
export type FixtureAsset = keyof typeof fixtureMarkets
export function fixtureMarket(assetId: number) {
  return assetId === 1 || assetId === 2 ? fixtureMarkets[assetId] : null
}
export const scope = z.strictObject({
  workspaceId: z.int().positive(),
  assetId: z.int().positive(),
})
export type Scope = z.infer<typeof scope>
export const analysis = z.object({
  stage: z.string().min(1),
  gate: z.string().min(1),
  level: price.nullable(),
  atr: price.nullable(),
  version: index,
  digest: z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .nullable(),
  summary: z.string().nullable(),
  entry: z.string().nullable(),
  stoppedAt: z.iso.datetime({ offset: true }).nullish(),
  history: z
    .object({
      cutoff: z.iso.datetime({ offset: true }),
      start: z.iso.datetime({ offset: true }),
      bars: z.int().min(0).max(4),
      outcome: z.enum([
        "ACTIVE",
        "UNKNOWN",
        "COMPLETED",
        "INVALIDATED",
        "EXPIRED",
        "CANCELLED",
      ]),
      level: price.nullish(),
      atr: price.nullish(),
    })
    .nullish(),
  closed: z
    .object({
      seed: z.iso.datetime({ offset: true }),
      end: z.iso.datetime({ offset: true }),
      close: price,
      atr14: price.nullish(),
      ema20: price.nullish(),
    })
    .nullish(),
})
export type Analysis = z.infer<typeof analysis>
const deliveryState = z.enum([
  "PENDING",
  "RESERVED",
  "SENDING",
  "SENT",
  "UNKNOWN",
  "RETRY_WAIT",
  "EXPIRED",
  "CANCELLED",
  "FAILED",
  "SUPERSEDED",
])
export const task = z.object({
  sourceGeneration: z.int().positive().optional(),
  deliveries: z
    .array(
      z.object({
        occurred: instant,
        status: deliveryState.nullish(),
        reason: z
          .enum([
            "MUTED",
            "TASK",
            "SETUP",
            "SOURCE",
            "PERMISSION",
            "DESTINATION",
            "REVISION",
            "GATES",
            "CATCH_UP",
            "TTL",
            "ABANDONED",
            "NO_ACK",
            "REJECTED_TEMPORARY",
            "REJECTED_PERMANENT",
            "REVIEW",
          ])
          .nullish(),
        attempts: index,
        retryAt: instant.nullish(),
        resend: z.boolean(),
      })
    )
    .max(12)
    .optional(),
  analysis: analysis.nullish(),
  priceHistory: z
    .object({
      cutoff: z.iso.datetime({ offset: true }),
      trades: z.int().min(0).max(500),
      lastAt: z.iso.datetime({ offset: true }).nullish(),
      last: price.nullish(),
      enteredAt: z.iso.datetime({ offset: true }).nullish(),
      tradeId: z.string().regex(/^\d+$/).nullish(),
      price: price.nullish(),
    })
    .nullish(),
  streamId: z.string().min(1),
  symbol: z.enum(["XAU/USD", "BTC/USDT"]),
  priceBasis: z.enum(["BID", "LAST"]),
  id: key,
  control: index,
  status: z.enum([
    "PREVIEW",
    "ACTIVE",
    "BLOCKED",
    "PAUSED",
    "EXPIRED",
    "CANCELLED",
    "COMPLETED",
    "INVALIDATED",
  ]),
  gap: z.string().nullable(),
  verified: instant.nullable(),
  muted: z.boolean(),
  drawingId: key.nullable(),
  version: index,
  setRevision: index,
  changed: z.boolean(),
  lower: price,
  upper: price,
  deadline: instant,
  language,
  destination: z.union([route, z.literal("private-test"), z.literal("LOCAL")]),
  delivery: deliveryState.nullable(),
  occurred: instant.nullable(),
  attempts: index,
  revision: index,
})
export type Task = z.infer<typeof task>
export const list = z
  .array(task)
  .refine(
    (tasks) =>
      tasks.every((t) => t.status !== "PREVIEW") &&
      new Set(tasks.map((t) => t.id)).size === tasks.length
  )
export const snapshot = z.object({ tasks: list, primary: analysis.nullable() })
const command = scope.extend({ requestId: key })
const control = command.extend({ id: key, control: index })
const source = z.strictObject({ drawingId: key, version: z.int().positive() })
const binding = command.extend({
  sourceGeneration: z.int().positive().optional(),
  ...source.shape,
  monitor: z
    .strictObject({
      buffer: price,
      tolerance: price,
      previewBars: z.int().min(2).max(4).optional(),
      digest: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional(),
    })
    .optional(),
  setRevision: index,
  deadline: instant,
  language,
  destination: route,
  sharedOptIn: z.boolean().optional(),
})
const existing = binding.extend({ id: key, control: index })
const impact = scope.extend({ setRevision: index })
const target = z.union([impact, impact.extend(source.shape)])
export type Target = z.infer<typeof target>
const resolution = {
  requestId: key,
  unlinkedOnly: z.boolean(),
  choices: z.array(
    z.strictObject({
      id: key,
      control: index,
      decision: z.enum(["RETAIN", "PAUSE", "CANCEL"]),
    })
  ),
}
export const operations = {
  preview: z.union([binding, existing]),
  create: binding.extend({ confirmed: z.literal(true) }),
  pause: control,
  resume: control,
  mute: control,
  unmute: control,
  cancel: control,
  resend: control.extend({ confirmed: z.literal(true) }),
  rebind: existing.extend({ confirmed: z.literal(true) }),
  "drawing-impact": target,
  "drawing-delete": z.union([
    impact.extend(resolution),
    impact.extend({ ...source.shape, ...resolution }),
  ]),
}
export type Action = keyof typeof operations
export type Command<A extends Action> = z.infer<(typeof operations)[A]>
export const impactResult = z.object({
  tasks: z.array(task),
  unlinked: index,
  canRetain: z.boolean(),
})
export type Impact = z.infer<typeof impactResult>
export const deleted = z.object({ revision: index })
export function responseFor(action: Action) {
  return action === "drawing-impact"
    ? impactResult
    : action === "drawing-delete"
      ? deleted
      : task
}
