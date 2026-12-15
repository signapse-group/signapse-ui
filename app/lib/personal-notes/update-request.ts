import type { Value } from "platejs"
import { z } from "zod"

import { isPersonalNoteContentMeaningful } from "./content"
import { PERSONAL_NOTE_CONTENT_SCHEMA_VERSION } from "./definitions"

const MAX_CONTENT_BYTES = 5 * 1024 * 1024
const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_IMAGE_PIXELS = 25_000_000

export class PersonalNoteImageUpdateError extends Error {
  constructor(readonly reason: "unsupported-image" | "image-too-large") {
    super(reason)
  }
}

export class PersonalNoteContentUpdateError extends Error {
  constructor(readonly reason: "invalid-content" | "content-too-large") {
    super(reason)
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function isPlateElement(value: unknown): boolean {
  return (
    isRecord(value) &&
    typeof value.type === "string" &&
    Array.isArray(value.children) &&
    value.children.every((child) =>
      isRecord(child) && "text" in child
        ? typeof child.text === "string"
        : isPlateElement(child)
    )
  )
}

const personalNoteUpdateRequestSchema = z
  .object({
    content: z.array(z.custom(isPlateElement)).min(1),
    contentSchemaVersion: z.literal(PERSONAL_NOTE_CONTENT_SCHEMA_VERSION),
  })
  .strict()

function isSavedImageId(value: unknown): value is number {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0
  }

  return (
    typeof value === "string" &&
    /^\d+$/.test(value) &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0
  )
}

function readJpegDimensions(bytes: Uint8Array) {
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null

  let offset = 2
  while (offset < bytes.length) {
    if (bytes[offset] !== 0xff) {
      offset += 1
      continue
    }

    while (bytes[offset] === 0xff) offset += 1
    const marker = bytes[offset]
    offset += 1

    if (marker === 0xd9 || marker === 0xda) return null
    if (
      marker === 0x00 ||
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd8)
    ) {
      continue
    }
    if (offset + 1 >= bytes.length) return null

    const segmentLength = (bytes[offset] << 8) | bytes[offset + 1]
    if (segmentLength < 2 || offset + segmentLength > bytes.length) return null

    const isStartOfFrame =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf)

    if (isStartOfFrame) {
      if (segmentLength < 7) return null
      const height = (bytes[offset + 3] << 8) | bytes[offset + 4]
      const width = (bytes[offset + 5] << 8) | bytes[offset + 6]
      return width > 0 && height > 0 ? { width, height } : null
    }

    offset += segmentLength
  }

  return null
}

function readImageDimensions(bytes: Uint8Array, mimeType: string) {
  if (mimeType === "image/png") {
    const isPng =
      bytes.length >= 24 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a &&
      bytes[12] === 0x49 &&
      bytes[13] === 0x48 &&
      bytes[14] === 0x44 &&
      bytes[15] === 0x52

    if (!isPng) return null
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    const width = view.getUint32(16)
    const height = view.getUint32(20)
    return width > 0 && height > 0 ? { width, height } : null
  }

  return mimeType === "image/jpeg" ? readJpegDimensions(bytes) : null
}

function decodePastedImage(dataUrl: string): Blob {
  const match = /^data:(image\/png|image\/jpeg);base64,([\s\S]+)$/i.exec(
    dataUrl
  )
  if (!match) throw new PersonalNoteImageUpdateError("unsupported-image")

  const encoded = match[2]
  if (encoded.length > 4 * Math.ceil(MAX_IMAGE_BYTES / 3)) {
    throw new PersonalNoteImageUpdateError("image-too-large")
  }

  let binary: string
  try {
    binary = atob(encoded)
  } catch {
    throw new PersonalNoteImageUpdateError("unsupported-image")
  }

  if (binary.length > MAX_IMAGE_BYTES) {
    throw new PersonalNoteImageUpdateError("image-too-large")
  }

  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  const mimeType = match[1].toLowerCase()
  const dimensions = readImageDimensions(bytes, mimeType)
  if (!dimensions) {
    throw new PersonalNoteImageUpdateError("unsupported-image")
  }
  if (dimensions.width * dimensions.height > MAX_IMAGE_PIXELS) {
    throw new PersonalNoteImageUpdateError("image-too-large")
  }

  return new Blob([bytes], { type: mimeType })
}

function prepareNode(value: unknown, images: Blob[]): unknown {
  if (Array.isArray(value)) {
    return value.map((child) => prepareNode(child, images))
  }

  if (!isRecord(value)) return value

  const prepared: Record<string, unknown> = Object.fromEntries(
    Object.entries(value).map(([key, child]) => [
      key,
      prepareNode(child, images),
    ])
  )

  if (prepared.type !== "img") return prepared

  if (isSavedImageId(prepared.imageId)) {
    prepared.imageId = Number(prepared.imageId)
    delete prepared.url
    delete prepared.src
    delete prepared.imageIndex
    return prepared
  }

  const imageUrl =
    typeof prepared.url === "string"
      ? prepared.url
      : typeof prepared.src === "string"
        ? prepared.src
        : ""
  const image = decodePastedImage(imageUrl)
  const imageIndex = images.push(image) - 1
  delete prepared.url
  delete prepared.src
  delete prepared.imageId
  prepared.imageIndex = imageIndex
  return prepared
}

export async function createPersonalNoteUpdateFormData(
  content: Value
): Promise<FormData> {
  if (!isPersonalNoteContentMeaningful(content)) {
    throw new PersonalNoteContentUpdateError("invalid-content")
  }

  const images: Blob[] = []
  const request = {
    content: prepareNode(content, images),
    contentSchemaVersion: PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  }
  if (!personalNoteUpdateRequestSchema.safeParse(request).success) {
    throw new PersonalNoteContentUpdateError("invalid-content")
  }

  let serializedRequest: string
  try {
    serializedRequest = JSON.stringify(request)
  } catch {
    throw new PersonalNoteContentUpdateError("invalid-content")
  }
  if (
    new TextEncoder().encode(serializedRequest).byteLength > MAX_CONTENT_BYTES
  ) {
    throw new PersonalNoteContentUpdateError("content-too-large")
  }

  const formData = new FormData()
  formData.append(
    "request",
    new Blob([serializedRequest], { type: "application/json" }),
    "request.json"
  )
  images.forEach((image, imageIndex) => {
    const extension = image.type === "image/png" ? "png" : "jpg"
    formData.append("images", image, `note-image-${imageIndex}.${extension}`)
  })

  return formData
}
