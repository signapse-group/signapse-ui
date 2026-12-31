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

export type TemplateContent = z.infer<typeof templateContentSchema>
export type TemplateSummary = z.infer<typeof templateSummarySchema>
export type TemplateDetail = z.infer<typeof templateDetailSchema>
export type Starter = z.infer<typeof starterSchema>
export type TemplateQuery = z.infer<typeof templateQuerySchema>
export type TemplateResult<T> =
  { data: T } | { errorCode: string; uncertain?: boolean }
