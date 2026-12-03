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

const gradeSchema = z.literal([0, 5, 10, 15, 20])

const scenarioSchema = z.object({
  score: z.number().int().min(0).max(100),
  emaPoints: z.number().int().min(0).max(40),
  bollingerPoints: z.number().int().min(0).max(40),
  supportGrade: gradeSchema.optional(),
  oppositionGrade: gradeSchema.optional(),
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
})

const vietnameseScenarioSchema = z.object({
  rationale: z.string().trim().min(1),
  basisRationale: z.string().trim().min(1),
  entryRationale: z.string().trim().min(1),
  confirmation: z.string().trim().min(1).nullable(),
  skipCondition: z.string().trim().min(1),
})

const assessmentSchema = z.object({
  id: z.number().int(),
  assetId: z.number().int(),
  timeframe: z.string(),
  scoredAt: z.iso.datetime({ offset: true }),
  newsRevision: z.number().int().nonnegative(),
  pair: z.object({
    schemaVersion: z.enum([
      "SIGNAL_ENGINE_ASSESSMENT_V1",
      "SIGNAL_ENGINE_ASSESSMENT_V2",
    ]),
    summary: z.string().trim().min(1).nullish(),
    vietnamese: z
      .object({
        summary: z.string().trim().min(1),
        buy: vietnameseScenarioSchema,
        sell: vietnameseScenarioSchema,
      })
      .optional(),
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

export function signalEngineAssessmentForLocale(
  assessment: SignalEngineAssessment | null,
  locale: AppLocale
): SignalEngineAssessment | null {
  const translation = assessment?.pair.vietnamese
  if (!assessment || locale !== "vi" || !translation) return assessment

  function translate(
    scenario: SignalEngineScenario,
    copy: z.infer<typeof vietnameseScenarioSchema>
  ): SignalEngineScenario {
    return {
      ...scenario,
      rationale: copy.rationale,
      basisZone: { ...scenario.basisZone, rationale: copy.basisRationale },
      entryCondition: {
        ...scenario.entryCondition,
        rationale: copy.entryRationale,
        confirmation: copy.confirmation,
        skipCondition: copy.skipCondition,
      },
    }
  }
  const { pair } = assessment
  return {
    ...assessment,
    pair: {
      ...pair,
      summary: translation.summary,
      buy: translate(pair.buy, translation.buy),
      sell: translate(pair.sell, translation.sell),
    },
  }
}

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
