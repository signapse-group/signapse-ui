"use client"

import type { ActionResult } from "@/app/lib/definitions"
import type { AppLocale } from "@/app/lib/i18n/config"
import {
  PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  personalNoteResponseSchema,
  type PersonalNoteResponse,
} from "@/app/lib/personal-notes/definitions"
import type { Value } from "platejs"

import {
  createPersonalNoteUpdateFormData,
  PersonalNoteImageUpdateError,
} from "@/app/lib/personal-notes/update-request"

interface PersonalNoteUpdateMessages {
  imageTooLarge: string
  unsupportedImage: string
  updateError: string
}

export async function updatePersonalNoteContent(
  id: number,
  content: Value,
  locale: AppLocale,
  messages: PersonalNoteUpdateMessages
): Promise<ActionResult<PersonalNoteResponse>> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    return { success: false, error: messages.updateError }
  }

  let formData: FormData
  try {
    formData = createPersonalNoteUpdateFormData(content)
  } catch (error) {
    if (error instanceof PersonalNoteImageUpdateError) {
      return {
        success: false,
        error:
          error.reason === "image-too-large"
            ? messages.imageTooLarge
            : messages.unsupportedImage,
      }
    }
    return { success: false, error: messages.updateError }
  }

  try {
    const response = await fetch(`/api/personal-notes/${id}`, {
      method: "PUT",
      headers: {
        Accept: "application/json",
        "Accept-Language": locale,
      },
      body: formData,
    })

    if (!response.ok) {
      return { success: false, error: messages.updateError }
    }

    const parsed = personalNoteResponseSchema.safeParse(await response.json())
    if (
      !parsed.success ||
      parsed.data.contentSchemaVersion !== PERSONAL_NOTE_CONTENT_SCHEMA_VERSION
    ) {
      return { success: false, error: messages.updateError }
    }

    return { success: true, data: parsed.data }
  } catch {
    return { success: false, error: messages.updateError }
  }
}
