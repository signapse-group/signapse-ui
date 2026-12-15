"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import type { ActionResult, Page, PageQuery } from "@/app/lib/definitions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { mapPrivatePersonalNoteImageUrls } from "@/app/lib/personal-notes/create"
import {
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
  return mapPrivatePersonalNoteImageUrls(
    await fetchAuthenticated<PersonalNoteResponse>(`/me/notes/${id}`)
  )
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
    return { success: true, data: mapPrivatePersonalNoteImageUrls(note) }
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
