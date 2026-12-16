"use server"

import { fetchAuthenticated } from "@/app/api/auth/action"
import type { ActionResult, Page, PageQuery } from "@/app/lib/definitions"
import { getServerDictionary } from "@/app/lib/i18n/server"
import { mapPrivatePersonalNoteImageUrls } from "@/app/lib/personal-notes/create"
import {
  personalNoteTitleUpdateSchema,
  personalNoteTitleUpdateResponseSchema,
  type PersonalNoteTitleUpdateRequest,
  type PersonalNoteTitleUpdateResponse,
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

export async function updatePersonalNoteTitle(
  id: number,
  request: PersonalNoteTitleUpdateRequest
): Promise<ActionResult<PersonalNoteTitleUpdateResponse>> {
  const dictionary = await getServerDictionary()
  if (!Number.isSafeInteger(id) || id <= 0) {
    return { success: false, error: dictionary.personalNotes.renameError }
  }

  const parsed = personalNoteTitleUpdateSchema.safeParse(request)

  if (!parsed.success) {
    return {
      success: false,
      error: parsed.error.issues.some((issue) => issue.code === "too_big")
        ? dictionary.personalNotes.titleTooLong
        : dictionary.personalNotes.renameError,
    }
  }

  try {
    const value = await fetchAuthenticated<unknown>(
      `/me/notes/${id}/title`,
      {
        method: "PUT",
        body: JSON.stringify(parsed.data),
      }
    )
    const note = personalNoteTitleUpdateResponseSchema.safeParse(value)
    if (!note.success || note.data.id !== id) {
      return { success: false, error: dictionary.personalNotes.renameError }
    }

    return { success: true, data: mapPrivatePersonalNoteImageUrls(note.data) }
  } catch {
    return { success: false, error: dictionary.personalNotes.renameError }
  }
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
