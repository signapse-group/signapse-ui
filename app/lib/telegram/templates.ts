import { z } from "zod"

const status = z.enum(["DRAFT", "APPLIED", "UNPUBLISHED_CHANGES"])
const id = z.int().positive()
const lastModifiedDate = z.iso.datetime({ offset: true, local: true })
const nullableText = z.string().nullable()

const appliedTemplateSchema = z.strictObject({
  id,
  name: z.string().trim().min(1),
  language: z.string().trim().min(1),
})
export type AppliedTemplate = z.infer<typeof appliedTemplateSchema>
export const appliedTemplatesSchema = z
  .array(appliedTemplateSchema)
  .refine((rows) => new Set(rows.map((row) => row.id)).size === rows.length)

const deletionSchedule = z.object({
  id,
  name: z.string(),
  workspaceId: id,
  workspaceName: z.string(),
  status: z.enum(["ACTIVE", "DISABLED"]),
  currentLanguage: z.string().trim().min(1),
  currentIncludeChart: z.boolean(),
  nextLanguage: z.string().trim().min(1).nullable(),
  nextIncludeChart: z.boolean().nullable(),
})
const deletionImpact = z.object({
  id,
  name: nullableText,
  revision: z.int().nonnegative(),
  scheduleCount: z.int().nonnegative(),
  workspaceCount: z.int().nonnegative(),
  schedules: z.array(deletionSchedule),
  confirmation: z.string().min(1).nullable(),
})
export type DeletionImpact = z.infer<typeof deletionImpact>
export type Replacement = "SIGNAPSE" | number

export function deletionSchema(templateId: number, selected: boolean) {
  return deletionImpact.refine(
    ({ id, schedules, scheduleCount, workspaceCount, confirmation }) =>
      id === templateId &&
      (!selected || scheduleCount > 0) &&
      scheduleCount === schedules.length &&
      new Set(schedules.map((s) => s.id)).size === scheduleCount &&
      new Set(schedules.map((s) => s.workspaceId)).size === workspaceCount &&
      (selected || !scheduleCount
        ? !!confirmation?.trim()
        : confirmation === null) &&
      schedules.every(
        (s) =>
          (s.nextLanguage !== null) === selected &&
          (s.nextIncludeChart !== null) === selected
      )
  )
}

const sampleValue = z.object({
  state: z.enum(["AVAILABLE", "NO_SIGNAL", "NO_EVENT", "MISSING", "FAILED"]),
  raw: nullableText,
  en: nullableText,
  vi: nullableText,
})
const sampleZone = z.object({
  lower: z.string(),
  upper: z.string(),
  timeframe: z.string(),
  source: z.string(),
})
const sampleFields = [
  ...Array.from({ length: 30 }, (_, i) => "V" + String(i + 1).padStart(2, "0")),
  "V12:D1",
  "V13:D1",
  "V25:BREAKS_ABOVE",
  "V25:BREAKS_BELOW",
]
const selectionSchema = z.object({
  asset: z
    .string()
    .refine((asset) =>
      ["XAU/USD", "BTC/USDT", "EUR/USD", "WTI"].includes(asset)
    ),
  scenario: z
    .string()
    .refine((key) =>
      [
        "FULL",
        "BUY",
        "SELL",
        "WAIT",
        "NO_EVENT",
        "NO_SIGNAL",
        "MISSING_TECHNICAL",
      ].includes(key)
    ),
})
const sampleSchema = selectionSchema
  .extend({
    precision: z.int(),
    analysisTime: z.iso.datetime({ offset: true }),
    priceTime: z.iso.datetime({ offset: true }),
    timezone: z.string(),
    eventCurrency: nullableText,
    variables: z
      .record(z.string(), sampleValue)
      .refine((values) =>
        sampleFields.every((key) => Object.hasOwn(values, key))
      ),
    zones: z.record(z.string(), z.array(sampleZone)),
    projections: z.array(
      z.object({
        direction: z
          .string()
          .refine(
            (value) => value === "BREAKS_ABOVE" || value === "BREAKS_BELOW"
          ),
        trigger: sampleZone,
        expected: sampleZone,
        invalidation: sampleZone,
      })
    ),
    evidence: z.record(z.string(), z.array(z.string())),
  })
  .refine((row) => row.precision === (row.asset === "EUR/USD" ? 5 : 2))
export type TemplateSample = z.infer<typeof sampleSchema>
export const templateSamplesSchema = z
  .array(sampleSchema)
  .length(28)
  .refine(
    (rows) =>
      new Set(rows.map((row) => row.asset + ":" + row.scenario)).size === 28
  )

export const templateQuerySchema = z.object({
  q: z.string().trim().optional(),
  language: z.string().trim().optional(),
  status: status.optional(),
})

// Writes replace the entire snapshot. Require all three fields at the UI
// boundary, even though an omitted field in the HTTP contract clears it.
export const templateContentSchema = z.strictObject({
  name: nullableText,
  language: nullableText,
  configuration: z.record(z.string(), z.json()).nullable(),
})

const readContent = templateContentSchema.partial().transform((value) => ({
  name: value.name ?? null,
  language: value.language ?? null,
  configuration: value.configuration ?? null,
}))

export const templateSummarySchema = z.object({
  id,
  name: nullableText,
  language: nullableText,
  status,
  lastModifiedDate,
  scheduleCount: z.int().nonnegative(),
})

export const templateDetailSchema = z.object({
  id,
  revision: z.int().nonnegative(),
  status,
  lastModifiedDate,
  content: readContent,
  schedules: z.array(z.object({ id, name: z.string(), workspaceId: id })),
})

export const starterKeySchema = z.enum([
  "MORNING_BRIEF",
  "PROFESSIONAL_ANALYSIS",
  "SCALPING_UPDATE",
  "TECHNICAL_OUTLOOK",
  "TRADER_COMMUNITY",
])
export const starterLanguageSchema = z.enum(["VI", "EN"])
const starterSchema = z.object({
  key: starterKeySchema,
  illustration: z.string(),
  content: readContent,
})

export const starterCatalogSchema = z
  .array(starterSchema)
  .length(starterKeySchema.options.length)
  .refine(
    (items) => new Set(items.map((item) => item.key)).size === items.length
  )

const variableSchema = z
  .object({
    id: z.string().regex(/^V(0[1-9]|[12][0-9]|30)$/),
    type: z.enum(["DATA", "AI"]),
    source: z.string().regex(/^S(0[1-9]|1[0-2])$/),
    market: z.boolean(),
    options: z.record(z.string().min(1), z.array(z.string().min(1)).min(1)),
  })
  .refine((item) => item.type === (item.id >= "V26" ? "AI" : "DATA"))

export const templateVariablesSchema = z
  .array(variableSchema)
  .length(30)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length
  )

const issueSchema = z.object({ code: z.string().min(1), path: z.string() })
export const templateApplyResultSchema = z
  .object({
    revision: z.int().nonnegative(),
    scheduleCount: z.int().nonnegative(),
    workspaceCount: z.int().nonnegative(),
    errors: z.array(issueSchema),
    warnings: z.array(issueSchema),
    confirmation: z
      .string()
      .refine((token) => token.trim().length > 0)
      .optional(),
    applied: z
      .object({
        name: z.string().min(1),
        language: z.string().min(1),
        configuration: z
          .record(z.string(), z.json())
          .refine((config) => Array.isArray(config.blocks)),
      })
      .optional(),
  })
  .refine(
    (data) =>
      data.workspaceCount <= data.scheduleCount &&
      (data.scheduleCount === 0) === (data.workspaceCount === 0)
  )

export type TemplateVariable = z.infer<typeof variableSchema>
export type TemplateIssue = z.infer<typeof issueSchema>
export type TemplateApplyResult = z.infer<typeof templateApplyResultSchema>
export type TemplateContent = z.infer<typeof templateContentSchema>
export type TemplateSummary = z.infer<typeof templateSummarySchema>
export type TemplateDetail = z.infer<typeof templateDetailSchema>
export type Starter = z.infer<typeof starterSchema>
export type TemplateQuery = z.infer<typeof templateQuerySchema>
export type TemplateResult<T> =
  { data: T } | { errorCode: string; uncertain?: boolean }

export const previewRequestSchema = selectionSchema.extend({
  requestId: z.uuid(),
  content: templateContentSchema.extend({
    language: z.string().trim().min(1),
    configuration: z.record(z.string(), z.json()),
  }),
})
export const quotaSchema = z.object({
  used: z.int32().nonnegative(),
  remaining: z.int32().nonnegative(),
  limit: z.int32().nonnegative(),
  resetAt: z.iso.datetime({ offset: true }),
})
export const previewResponseSchema = z
  .object({
    decision: z.enum(["PUBLISH", "SKIP", "FAILED"]),
    reason: z.enum([
      "MARKET_CONTENT",
      "NO_VISIBLE_MARKET_CONTENT",
      "INVALID_DOCUMENT",
      "INVALID_SAMPLE",
      "GENERATION_FAILED",
      "CONTENT_TOO_LONG",
      "QUOTA_EXHAUSTED",
    ]),
    segments: z.array(
      z.object({
        id: z.string().min(1),
        text: z.string(),
        state: sampleValue.shape.state,
      })
    ),
    html: z.string(),
    includeChart: z.boolean(),
    charged: z.boolean(),
    quota: quotaSchema,
  })
  .refine(({ decision, reason, segments }) => {
    if (decision === "PUBLISH")
      return (
        reason === "MARKET_CONTENT" &&
        segments.length > 0 &&
        segments.every((s) => s.state !== "FAILED")
      )
    return (
      !segments.length &&
      reason !== "MARKET_CONTENT" &&
      (decision === "SKIP") === (reason === "NO_VISIBLE_MARKET_CONTENT")
    )
  })
export type PreviewQuota = z.infer<typeof quotaSchema>
export type PreviewResponse = z.infer<typeof previewResponseSchema>
