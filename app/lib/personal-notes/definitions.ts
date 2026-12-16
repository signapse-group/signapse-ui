import type { Value } from "platejs"
import { z } from "zod"

export const PERSONAL_NOTE_CONTENT_SCHEMA_VERSION = 1
export const PERSONAL_NOTE_JSON_MAX_BYTES = 5 * 1024 * 1024
export const PERSONAL_NOTE_IMAGE_MAX_BYTES = 5 * 1024 * 1024
export const PERSONAL_NOTE_IMAGE_MAX_PIXELS = 25_000_000

type ContentRecord = Record<string, unknown>
const meaningfulMediaTypes = new Set([
  "img",
  "audio",
  "video",
  "file",
  "media_embed",
])

function isRecord(value: unknown): value is ContentRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isCreateTextNode(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.text === "string" &&
    !("children" in value) &&
    (!("type" in value) || typeof value.type === "string")
  )
}

function isCreateElementNode(value: unknown): boolean {
  if (
    !isRecord(value) ||
    typeof value.type !== "string" ||
    !value.type.trim() ||
    !Array.isArray(value.children)
  ) {
    return false
  }

  if (
    ("value" in value && typeof value.value !== "string") ||
    ("url" in value && typeof value.url !== "string") ||
    ("mediaId" in value &&
      (!Number.isSafeInteger(value.mediaId) || Number(value.mediaId) < 1))
  ) {
    return false
  }

  if (value.type === "img") {
    if (
      !Number.isSafeInteger(value.imageIndex) ||
      Number(value.imageIndex) < 0 ||
      "imageId" in value
    ) {
      return false
    }
  } else if ("imageIndex" in value || "imageId" in value) {
    return false
  }

  return value.children.every(
    (child) => isCreateTextNode(child) || isCreateElementNode(child)
  )
}

export function hasMeaningfulPersonalNoteContent(content: unknown): boolean {
  if (!Array.isArray(content)) return false

  const hasMeaningfulNode = (value: unknown): boolean => {
    if (!isRecord(value)) return false
    if (typeof value.text === "string" && value.text.trim()) return true

    const type = typeof value.type === "string" ? value.type.toLowerCase() : ""
    if (
      type === "img" &&
      ((Number.isSafeInteger(value.imageIndex) &&
        Number(value.imageIndex) >= 0) ||
        (Number.isSafeInteger(value.imageId) && Number(value.imageId) > 0) ||
        (typeof value.url === "string" && value.url.trim().length > 0))
    ) {
      return true
    }

    if (
      (type.includes("equation") || type.includes("math")) &&
      typeof value.value === "string" &&
      value.value.trim()
    ) {
      return true
    }

    if (
      meaningfulMediaTypes.has(type) &&
      ((typeof value.url === "string" && value.url.trim().length > 0) ||
        (Number.isSafeInteger(value.mediaId) && Number(value.mediaId) > 0))
    ) {
      return true
    }

    return (
      Array.isArray(value.children) && value.children.some(hasMeaningfulNode)
    )
  }

  return content.some(hasMeaningfulNode)
}

export function getPersonalNoteImageIndexes(content: unknown): number[] {
  const indexes: number[] = []
  const visit = (value: unknown) => {
    if (!isRecord(value)) return
    if (value.type === "img" && Number.isSafeInteger(value.imageIndex)) {
      indexes.push(Number(value.imageIndex))
    }
    if (Array.isArray(value.children)) value.children.forEach(visit)
  }

  if (Array.isArray(content)) content.forEach(visit)
  return indexes
}

export const personalNoteCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .max(255)
    .transform((value) => value || null)
    .nullable(),
  content: z.custom<Value>(
    (value) =>
      Array.isArray(value) &&
      value.length > 0 &&
      value.every(isCreateElementNode) &&
      hasMeaningfulPersonalNoteContent(value)
  ),
  contentSchemaVersion: z.literal(PERSONAL_NOTE_CONTENT_SCHEMA_VERSION),
})

export type PersonalNoteCreateRequest = z.infer<typeof personalNoteCreateSchema>

export const personalNoteMutationSchema = z.object({
  title: z.string().nullable(),
  content: z.custom<Value>(
    (value) =>
      Array.isArray(value) &&
      value.length > 0 &&
      value.every(
        (node) =>
          typeof node === "object" &&
          node !== null &&
          Array.isArray((node as { children?: unknown }).children)
      )
  ),
  contentSchemaVersion: z.literal(PERSONAL_NOTE_CONTENT_SCHEMA_VERSION),
})

export const personalNoteTitleUpdateSchema = z.object({
  title: z
    .string()
    .trim()
    .max(255)
    .transform((value) => value || null)
    .nullable(),
})

export const personalNoteResponseSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().nullable(),
  content: z.array(z.unknown()).transform((value) => value as Value),
  contentSchemaVersion: z.number().int().positive(),
  createdDate: z.string(),
  lastModifiedDate: z.string(),
})

export const personalNoteTitleUpdateResponseSchema =
  personalNoteResponseSchema
    .omit({ createdDate: true, lastModifiedDate: true })
    .extend({
      createdDate: z.string().optional(),
      lastModifiedDate: z.string().optional(),
    })

export type PersonalNoteMutationRequest = z.infer<
  typeof personalNoteMutationSchema
>
export type PersonalNoteTitleUpdateRequest = z.infer<
  typeof personalNoteTitleUpdateSchema
>
export type PersonalNoteTitleUpdateResponse = z.infer<
  typeof personalNoteTitleUpdateResponseSchema
>

export interface PersonalNoteSummaryResponse {
  id: number
  title: string | null
  contentSchemaVersion: number
  createdDate: string
  lastModifiedDate: string
}

export interface PersonalNoteResponse extends PersonalNoteSummaryResponse {
  content: Value
}
