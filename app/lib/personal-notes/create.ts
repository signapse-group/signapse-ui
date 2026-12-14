import type { Value } from "platejs"

import type { PersonalNoteCreateRequest } from "@/app/lib/personal-notes/definitions"

type ContentRecord = Record<string, unknown>

function isRecord(value: unknown): value is ContentRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function buildPersonalNoteCreateFormData(
  request: PersonalNoteCreateRequest,
  localImages: ReadonlyMap<string, File>
): { formData: FormData; imageUrls: string[]; hasUnmappedImage: boolean } {
  const formData = new FormData()
  const imageUrls: string[] = []
  let hasUnmappedImage = false

  const convert = (value: unknown): unknown => {
    if (!isRecord(value)) return value

    const children = Array.isArray(value.children)
      ? value.children.map(convert)
      : value.children

    if (value.type !== "img") {
      return Array.isArray(value.children) ? { ...value, children } : value
    }

    const url = value.url
    const file = typeof url === "string" ? localImages.get(url) : undefined
    if (!file || typeof url !== "string") {
      hasUnmappedImage = true
      return Array.isArray(value.children) ? { ...value, children } : value
    }

    const imageIndex = imageUrls.length
    imageUrls.push(url)
    formData.append("images", file, file.name)
    const element = { ...value }
    delete element.url
    delete element.imageId
    return {
      ...element,
      ...(Array.isArray(value.children) ? { children } : {}),
      imageIndex,
    }
  }

  const content = request.content.map(convert) as Value
  formData.append("request", JSON.stringify({ ...request, content }))

  return { formData, imageUrls, hasUnmappedImage }
}

export function getPersonalNoteImageIds(content: unknown): number[] {
  const ids: number[] = []
  const visit = (value: unknown) => {
    if (!isRecord(value)) return
    if (
      value.type === "img" &&
      typeof value.imageId === "number" &&
      Number.isSafeInteger(value.imageId) &&
      value.imageId > 0
    ) {
      ids.push(value.imageId)
    }
    if (Array.isArray(value.children)) value.children.forEach(visit)
  }

  if (Array.isArray(content)) content.forEach(visit)
  return ids
}

export function replaceSavedLocalImageUrls(
  content: Value,
  savedImageIds: ReadonlyMap<string, number[]>,
  localImages: ReadonlyMap<string, File>
): { content: Value; hasUnmatchedImage: boolean } {
  const occurrences = new Map<string, number>()
  let hasUnmatchedImage = false

  const convert = (value: unknown): unknown => {
    if (!isRecord(value)) return value

    const children = Array.isArray(value.children)
      ? value.children.map(convert)
      : value.children

    if (value.type !== "img" || typeof value.url !== "string") {
      return Array.isArray(value.children) ? { ...value, children } : value
    }

    if (!localImages.has(value.url)) {
      return Array.isArray(value.children) ? { ...value, children } : value
    }

    const imageIds = savedImageIds.get(value.url)
    const occurrence = occurrences.get(value.url) ?? 0
    const imageId = imageIds?.[occurrence]
    occurrences.set(value.url, occurrence + 1)

    if (!imageId) {
      hasUnmatchedImage = true
      return Array.isArray(value.children) ? { ...value, children } : value
    }

    const element = { ...value }
    delete element.url
    delete element.imageIndex
    return {
      ...element,
      ...(Array.isArray(value.children) ? { children } : {}),
      imageId,
    }
  }

  return {
    content: content.map(convert) as Value,
    hasUnmatchedImage,
  }
}
