import { z } from "zod"

import { MARKET_CHART_TIMEFRAMES } from "@/app/lib/market-charts/definitions"
import type { AppLocale } from "@/app/lib/i18n/config"

export function isReadableSignalPrice(
  value: string,
  locale: AppLocale
): boolean {
  if (value.length > 64) return false
  const pattern =
    locale === "vi"
      ? /^-?(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d+)?$/
      : /^-?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d+)?$/
  if (!pattern.test(value)) return false
  const normalized =
    locale === "vi"
      ? value.replaceAll(".", "").replace(",", ".")
      : value.replaceAll(",", "")
  return Number.isFinite(Number(normalized))
}

export const signalEngineRequestSchema = z.object({
  assetId: z.number().int().positive(),
  timeframe: z.enum(MARKET_CHART_TIMEFRAMES),
  opening: z.boolean(),
})

const timelineSchema = z.object({
  supportGrade: z.union([
    z.literal(0),
    z.literal(5),
    z.literal(10),
    z.literal(15),
    z.literal(20),
  ]),
  supportReference: z.string().nullable(),
  supportRationale: z.string(),
  oppositionGrade: z.union([
    z.literal(0),
    z.literal(5),
    z.literal(10),
    z.literal(15),
    z.literal(20),
  ]),
  oppositionReference: z.string().nullable(),
  oppositionRationale: z.string(),
  points: z.number().int().min(-20).max(20),
})

const scenarioSchema = z.object({
  score: z.number().int().min(0).max(100),
  emaPoints: z.number().int().min(0).max(40),
  bollingerPoints: z.number().int().min(0).max(40),
  timeline: timelineSchema,
  basisZone: z.object({
    source: z.enum(["VALID_ZONE", "FALLBACK_20_CANDLES"]),
    zoneId: z.string(),
    lowerPrice: z.number(),
    upperPrice: z.number(),
    rationale: z.string(),
  }),
  entryCondition: z.object({
    mode: z.enum(["ENTRY_ZONE", "WATCH_ZONE"]),
    confirmation: z.string().nullable(),
    priceLimit: z.number().nullable(),
    skipCondition: z.string(),
    rationale: z.string(),
  }),
  stopLoss: z.number(),
  takeProfit: z.number(),
  rationale: z.string(),
  evidenceRefs: z.array(z.string()),
})

const assessmentSchema = z.object({
  id: z.number().int(),
  assetId: z.number().int(),
  timeframe: z.string(),
  scoredAt: z.iso.datetime({ offset: true }),
  newsRevision: z.number().int().nonnegative(),
  pair: z.object({
    schemaVersion: z.literal("SIGNAL_ENGINE_ASSESSMENT_V1"),
    status: z.literal("COMPLETE"),
    snapshotIdentity: z.object({
      assetId: z.number().int(),
      symbol: z.string(),
      timeframe: z.string(),
      asOfTime: z.iso.datetime({ offset: true }),
    }),
    buy: scenarioSchema,
    sell: scenarioSchema,
    missingInputs: z.array(z.string()),
  }),
})

export const signalEnginePollResponseSchema = z.object({
  status: z.enum([
    "ANALYZING",
    "UPDATING",
    "READY",
    "INSUFFICIENT_DATA",
    "ERROR",
  ]),
  assessment: assessmentSchema.nullable(),
  missingInputs: z.array(z.string()),
  errorCode: z.string().nullable(),
})

export type SignalEngineRequest = z.infer<typeof signalEngineRequestSchema>
export type SignalEnginePollResponse = z.infer<
  typeof signalEnginePollResponseSchema
>
export type SignalEngineScenario = z.infer<typeof scenarioSchema>
export type SignalEngineAssessment = z.infer<typeof assessmentSchema>

const destinationSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
})
export const signalEngineTargetSchema = z.object({
  destination: destinationSchema.nullable(),
  outputLanguage: z.string().nullable(),
})
export const signalEngineSendResponseSchema = z.object({
  outcome: z.enum([
    "SENT",
    "DESTINATION_CHANGED",
    "DESTINATION_UNAVAILABLE",
    "FAILED",
    "UNKNOWN",
  ]),
  destination: destinationSchema.nullable(),
  scoredAt: z.iso.datetime({ offset: true }),
})
const price = z.string().min(1).max(64)
export const signalEngineSendRequestSchema = z
  .object({
    workspaceId: z.number().int().positive(),
    assessmentId: z.number().int().positive(),
    destinationId: z.number().int().positive(),
    direction: z.enum(["BUY", "SELL"]),
    edit: z
      .object({
        mode: z.enum(["ENTRY_ZONE", "WATCH_ZONE"]).optional(),
        lowerPrice: price.optional(),
        upperPrice: price.optional(),
        stopLoss: price.optional(),
        takeProfit: price.optional(),
        confirmation: z.string().max(2000).nullable().optional(),
        priceLimit: price.nullable().optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
export type SignalEngineTarget = z.infer<typeof signalEngineTargetSchema>
export type SignalEngineSendRequest = z.infer<
  typeof signalEngineSendRequestSchema
>
export type SignalEngineSendResponse = z.infer<
  typeof signalEngineSendResponseSchema
>
