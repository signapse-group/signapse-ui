import type { Value } from "platejs"

import {
  PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  PERSONAL_NOTE_IMAGE_MAX_BYTES,
  PERSONAL_NOTE_JSON_MAX_BYTES,
  getPersonalNoteImageIndexes,
  personalNoteCreateSchema,
  type PersonalNoteCreateRequest,
  type PersonalNoteResponse,
} from "@/app/lib/personal-notes/definitions"

type ContentRecord = Record<string, unknown>

export type PersonalNoteCreateFailureReason =
  | "invalid-request"
  | "invalid-image"
  | "configuration"
  | "authentication"
  | "forbidden"
  | "upload"
  | "server"
  | "network"

export type PersonalNoteCreateResult =
  | { success: true; data: PersonalNoteResponse }
  | {
      success: false
      reason: PersonalNoteCreateFailureReason
      imageIndex?: number
    }

function isRecord(value: unknown): value is ContentRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export function getPersonalNoteImageUrls(content: Value): string[] {
  const urls: string[] = []
  const visit = (value: unknown) => {
    if (!isRecord(value)) return

    if (value.type === "img" && typeof value.url === "string") {
      urls.push(value.url)
    }

    if (Array.isArray(value.children)) value.children.forEach(visit)
  }

  content.forEach(visit)
  return urls
}

export function buildPersonalNoteCreateFormData(
  request: PersonalNoteCreateRequest,
  localImages: ReadonlyMap<string, File>
): { formData: FormData; imageUrls: string[]; hasUnmappedImage: boolean } {
  const imageFiles: File[] = []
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
    imageFiles.push(file)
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
  const requestJson = JSON.stringify({ ...request, content })
  const formData = new FormData()
  formData.append(
    "request",
    new Blob([requestJson], { type: "application/json" })
  )
  imageFiles.forEach((image) => formData.append("images", image, image.name))

  return { formData, imageUrls, hasUnmappedImage }
}

export async function createPersonalNoteDirect(
  formData: FormData,
  getToken: () => Promise<string | null>,
  apiOrigin: string | undefined,
  fetchImpl: typeof fetch = fetch
): Promise<PersonalNoteCreateResult> {
  const endpoint = getPersonalNoteCreateEndpoint(apiOrigin)
  if (!endpoint) return { success: false, reason: "configuration" }

  const requestPart = formData.get("request")
  if (
    !(requestPart instanceof Blob) ||
    requestPart.type !== "application/json"
  ) {
    return { success: false, reason: "invalid-request" }
  }

  let request: unknown
  try {
    request = JSON.parse(await requestPart.text())
  } catch {
    return { success: false, reason: "invalid-request" }
  }

  const parsed = personalNoteCreateSchema.safeParse(request)
  if (!parsed.success) return { success: false, reason: "invalid-request" }

  const imageParts = formData.getAll("images")
  if (
    imageParts.some(
      (image) => typeof File === "undefined" || !(image instanceof File)
    )
  ) {
    return { success: false, reason: "invalid-request" }
  }

  const images = imageParts as File[]
  const imageIndexes = getPersonalNoteImageIndexes(parsed.data.content)
  if (
    imageIndexes.length !== images.length ||
    new Set(imageIndexes).size !== images.length ||
    imageIndexes.some((index, position) => index !== position)
  ) {
    return { success: false, reason: "invalid-request" }
  }

  const invalidImageIndex = images.findIndex(
    (image) =>
      !["image/png", "image/jpeg"].includes(image.type) ||
      image.size > PERSONAL_NOTE_IMAGE_MAX_BYTES
  )
  if (invalidImageIndex >= 0) {
    return {
      success: false,
      reason: "invalid-image",
      imageIndex: invalidImageIndex,
    }
  }

  const requestJson = JSON.stringify(parsed.data)
  if (
    new TextEncoder().encode(requestJson).byteLength >
    PERSONAL_NOTE_JSON_MAX_BYTES
  ) {
    return { success: false, reason: "invalid-request" }
  }

  let token: string | null
  try {
    token = await getToken()
  } catch {
    return { success: false, reason: "authentication" }
  }
  if (!token) return { success: false, reason: "authentication" }

  const body = new FormData()
  body.append("request", new Blob([requestJson], { type: "application/json" }))
  images.forEach((image) => body.append("images", image, image.name))

  let response: Response
  try {
    response = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
      body,
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    })
  } catch {
    return { success: false, reason: "network" }
  }

  if (response.status === 401) {
    return { success: false, reason: "authentication" }
  }
  if (response.status === 403) {
    return { success: false, reason: "forbidden" }
  }
  if (response.status === 502) {
    let imageIndex: unknown
    try {
      const error: unknown = await response.json()
      if (isRecord(error)) imageIndex = error.imageIndex
    } catch {
      // The contract permits a generic upload failure without an image index.
    }

    return {
      success: false,
      reason: "upload",
      ...(Number.isSafeInteger(imageIndex) &&
      Number(imageIndex) >= 0 &&
      Number(imageIndex) < images.length
        ? { imageIndex: Number(imageIndex) }
        : {}),
    }
  }
  if (response.status !== 201) return { success: false, reason: "server" }

  let result: unknown
  try {
    result = await response.json()
  } catch {
    return { success: false, reason: "server" }
  }
  if (!isPersonalNoteResponse(result)) {
    return { success: false, reason: "server" }
  }

  return { success: true, data: mapPrivatePersonalNoteImageUrls(result) }
}

function getPersonalNoteCreateEndpoint(apiOrigin: string | undefined) {
  if (!apiOrigin) return null

  try {
    const url = new URL(apiOrigin)
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash
    ) {
      return null
    }

    return new URL("/me/notes", url.origin).toString()
  } catch {
    return null
  }
}

function isPersonalNoteResponse(value: unknown): value is PersonalNoteResponse {
  return (
    isRecord(value) &&
    Number.isSafeInteger(value.id) &&
    Number(value.id) > 0 &&
    (value.title === null || typeof value.title === "string") &&
    value.contentSchemaVersion === PERSONAL_NOTE_CONTENT_SCHEMA_VERSION &&
    typeof value.createdDate === "string" &&
    typeof value.lastModifiedDate === "string" &&
    Array.isArray(value.content)
  )
}

export function mapPrivatePersonalNoteImageUrls(
  note: PersonalNoteResponse
): PersonalNoteResponse {
  const visit = (value: unknown): unknown => {
    if (!isRecord(value)) return value

    const children = Array.isArray(value.children)
      ? value.children.map(visit)
      : value.children
    const mapped: ContentRecord = Array.isArray(value.children)
      ? { ...value, children }
      : { ...value }

    if (
      value.type === "img" &&
      Number.isSafeInteger(value.imageId) &&
      Number(value.imageId) > 0
    ) {
      mapped.url = `/api/personal-notes/images/${value.imageId}`
    }

    return mapped
  }

  return {
    ...note,
    content: note.content.map(visit) as PersonalNoteResponse["content"],
  }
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
