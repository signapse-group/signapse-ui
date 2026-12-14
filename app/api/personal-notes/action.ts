"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import type { ActionResult, Page, PageQuery } from "@/app/lib/definitions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import {
  PERSONAL_NOTE_IMAGE_MAX_BYTES,
  getPersonalNoteImageIndexes,
  personalNoteCreateSchema,
  personalNoteMutationSchema,
  type PersonalNoteMutationRequest,
  type PersonalNoteResponse,
  type PersonalNoteSummaryResponse,
} from "@/app/lib/personal-notes/definitions"
import { buildPageParams } from "@/app/lib/utils"

export async function getPersonalNotes(
  searchParams: PageQuery
): Promise<Page<PersonalNoteSummaryResponse>> {
  return fetchAuthenticated<Page<PersonalNoteSummaryResponse>>(
    `/me/notes?${buildPageParams(searchParams)}`
  )
}

export async function getPersonalNote(
  id: number
): Promise<PersonalNoteResponse> {
  return withPrivateImageUrls(
    await fetchAuthenticated<PersonalNoteResponse>(`/me/notes/${id}`)
  )
}

export async function createPersonalNote(
  formData: FormData
): Promise<ActionResult<PersonalNoteResponse>> {
  const dictionary = await getServerDictionary()
  const rawRequest = formData.get("request")
  if (typeof rawRequest !== "string") {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  let request: unknown
  try {
    request = JSON.parse(rawRequest)
  } catch {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  const parsed = personalNoteCreateSchema.safeParse(request)

  if (!parsed.success) {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  const images = formData.getAll("images")
  if (
    images.some(
      (image) => typeof File === "undefined" || !(image instanceof File)
    )
  ) {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  const imageFiles = images as File[]
  const imageIndexes = getPersonalNoteImageIndexes(parsed.data.content)
  if (
    imageIndexes.length !== imageFiles.length ||
    new Set(imageIndexes).size !== imageFiles.length ||
    imageIndexes.some((index) => index < 0 || index >= imageFiles.length) ||
    imageIndexes.some((index, position) => index !== position)
  ) {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  for (const [index, image] of imageFiles.entries()) {
    if (
      !["image/png", "image/jpeg"].includes(image.type) ||
      image.size > PERSONAL_NOTE_IMAGE_MAX_BYTES
    ) {
      return {
        success: false,
        error: dictionary.personalNotes.imageInvalid.replace(
          "{index}",
          String(index + 1)
        ),
      }
    }
  }

  const requestJson = JSON.stringify(parsed.data)
  if (new TextEncoder().encode(requestJson).byteLength > 5 * 1024 * 1024) {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  const requestPart = new FormData()
  requestPart.append(
    "request",
    new Blob([requestJson], { type: "application/json" })
  )
  imageFiles.forEach((image) => {
    requestPart.append("images", image, image.name)
  })

  try {
    const note = await fetchAuthenticated<PersonalNoteResponse>("/me/notes", {
      method: "POST",
      body: requestPart,
    })
    return { success: true, data: withPrivateImageUrls(note) }
  } catch (error) {
    const status =
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      typeof error.status === "number"
        ? error.status
        : undefined
    return {
      success: false,
      error:
        imageFiles.length && status !== 401 && status !== 403
          ? dictionary.personalNotes.imageUploadFailed
          : error instanceof Error
            ? error.message
            : dictionary.personalNotes.createError,
    }
  }
}

export async function updatePersonalNote(
  id: number,
  request: PersonalNoteMutationRequest
): Promise<ActionResult<PersonalNoteResponse>> {
  const dictionary = await getServerDictionary()
  const parsed = personalNoteMutationSchema.safeParse(request)

  if (!parsed.success) {
    return { success: false, error: dictionary.personalNotes.invalidContent }
  }

  try {
    const note = await fetchAuthenticated<PersonalNoteResponse>(
      `/me/notes/${id}`,
      {
        method: "PUT",
        body: JSON.stringify({
          ...parsed.data,
          content: withoutPrivateImageUrls(parsed.data.content),
        }),
      }
    )
    return { success: true, data: withPrivateImageUrls(note) }
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.personalNotes.updateError,
    }
  }
}

function withPrivateImageUrls(
  note: PersonalNoteResponse
): PersonalNoteResponse {
  const visit = (value: unknown): unknown => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return value
    }

    const element = value as Record<string, unknown>
    const children = Array.isArray(element.children)
      ? element.children.map(visit)
      : element.children
    const hydrated: Record<string, unknown> = Array.isArray(element.children)
      ? { ...element, children }
      : { ...element }

    if (
      element.type === "img" &&
      typeof element.imageId === "number" &&
      Number.isSafeInteger(element.imageId) &&
      element.imageId > 0
    ) {
      hydrated.url = `/api/personal-notes/images/${element.imageId}`
    }

    return hydrated
  }

  return {
    ...note,
    content: note.content.map(visit) as PersonalNoteResponse["content"],
  }
}

function withoutPrivateImageUrls(
  content: PersonalNoteMutationRequest["content"]
): PersonalNoteMutationRequest["content"] {
  const visit = (value: unknown): unknown => {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      return value
    }

    const element = value as Record<string, unknown>
    const children = Array.isArray(element.children)
      ? element.children.map(visit)
      : element.children
    const sanitized: Record<string, unknown> = Array.isArray(element.children)
      ? { ...element, children }
      : { ...element }

    if (
      element.type === "img" &&
      typeof element.imageId === "number" &&
      Number.isSafeInteger(element.imageId)
    ) {
      delete sanitized.url
    }

    return sanitized
  }

  return content.map(visit) as PersonalNoteMutationRequest["content"]
}

export async function deletePersonalNote(
  id: number
): Promise<ActionResult<void>> {
  const dictionary = await getServerDictionary()

  try {
    await fetchAuthenticated<void>(`/me/notes/${id}`, { method: "DELETE" })
    return { success: true, data: undefined }
  } catch (error) {
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : dictionary.personalNotes.deleteError,
    }
  }
}
