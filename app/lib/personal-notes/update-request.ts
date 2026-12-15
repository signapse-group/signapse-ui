import type { Value } from "platejs"

import { PERSONAL_NOTE_CONTENT_SCHEMA_VERSION } from "./definitions"

const MAX_PASTED_IMAGE_BYTES = 5 * 1024 * 1024

export class PersonalNoteImageUpdateError extends Error {
  constructor(readonly reason: "unsupported-image" | "image-too-large") {
    super(reason)
  }
}

function decodePastedImage(dataUrl: string): Blob {
  const match = /^data:(image\/png|image\/jpeg);base64,([\s\S]+)$/i.exec(
    dataUrl
  )
  if (!match) throw new PersonalNoteImageUpdateError("unsupported-image")

  let binary: string
  try {
    binary = atob(match[2])
  } catch {
    throw new PersonalNoteImageUpdateError("unsupported-image")
  }

  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index)
  }

  if (bytes.byteLength > MAX_PASTED_IMAGE_BYTES) {
    throw new PersonalNoteImageUpdateError("image-too-large")
  }

  return new Blob([bytes], { type: match[1].toLowerCase() })
}

function isSavedImageId(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
}

function prepareNode(value: unknown, images: Blob[]): unknown {
  if (Array.isArray(value)) {
    return value.map((child) => prepareNode(child, images))
  }

  if (typeof value !== "object" || value === null) return value

  const source = value as Record<string, unknown>
  const prepared: Record<string, unknown> = Object.fromEntries(
    Object.entries(source).map(([key, child]) => [
      key,
      prepareNode(child, images),
    ])
  )

  if (prepared.type !== "img") return prepared

  if (isSavedImageId(prepared.imageId)) {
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

export function createPersonalNoteUpdateFormData(content: Value): FormData {
  const images: Blob[] = []
  const request = {
    content: prepareNode(content, images),
    contentSchemaVersion: PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  }
  const formData = new FormData()

  formData.append(
    "request",
    new Blob([JSON.stringify(request)], { type: "application/json" }),
    "request.json"
  )
  images.forEach((image, imageIndex) => {
    const extension = image.type === "image/png" ? "png" : "jpg"
    formData.append("images", image, `note-image-${imageIndex}.${extension}`)
  })

  return formData
}
