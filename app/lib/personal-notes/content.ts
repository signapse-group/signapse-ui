import type { Value } from "platejs"

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function hasText(value: unknown): boolean {
  return typeof value === "string" && value.trim().length > 0
}

function hasImageId(value: unknown): boolean {
  return (
    (typeof value === "number" && Number.isSafeInteger(value) && value > 0) ||
    (typeof value === "string" && /^\d+$/.test(value) && Number(value) > 0)
  )
}

function hasMeaningfulContent(value: unknown): boolean {
  if (Array.isArray(value)) {
    return value.some(hasMeaningfulContent)
  }

  if (!isRecord(value)) return false
  if ("text" in value) return hasText(value.text)

  const type = typeof value.type === "string" ? value.type : ""
  if (type === "img") {
    return (
      hasImageId(value.imageId) ||
      (typeof value.imageIndex === "number" &&
        Number.isInteger(value.imageIndex) &&
        value.imageIndex >= 0) ||
      hasText(value.url) ||
      hasText(value.src)
    )
  }

  if (/math|equation/i.test(type)) {
    if ([value.value, value.tex, value.latex].some(hasText)) return true
  }

  if (["video", "audio", "file", "media_embed"].includes(type)) {
    if (hasText(value.url) || hasText(value.src) || hasImageId(value.mediaId)) {
      return true
    }
  }

  return hasMeaningfulContent(value.children)
}

export function isPersonalNoteContentMeaningful(value: unknown): boolean {
  return hasMeaningfulContent(value)
}

function noteImageUrl(imageId: number | string): string {
  return `/api/personal-notes/images/${encodeURIComponent(String(imageId))}`
}

function mapSavedImages(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(mapSavedImages)
  if (!isRecord(value)) return value

  const mapped: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [key, mapSavedImages(child)])
  )

  if (mapped.type === "img" && hasImageId(mapped.imageId)) {
    mapped.url = noteImageUrl(mapped.imageId as number | string)
  }

  return mapped
}

export function personalNoteContentForEditor(value: Value): Value {
  return mapSavedImages(value) as Value
}
