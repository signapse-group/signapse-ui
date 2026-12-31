import { z } from "zod"

const status = z.enum(["DRAFT", "APPLIED", "UNPUBLISHED_CHANGES"])
const id = z.int().positive()
const lastModifiedDate = z.iso.datetime({ offset: true, local: true })
const nullableText = z.string().nullable()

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
