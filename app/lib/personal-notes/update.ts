"use client"

import type { AppLocale } from "@/app/lib/i18n/config"
import {
  PERSONAL_NOTE_CONTENT_SCHEMA_VERSION,
  personalNoteResponseSchema,
  type PersonalNoteResponse,
} from "@/app/lib/personal-notes/definitions"
import type { Value } from "platejs"

import {
  createPersonalNoteUpdateFormData,
  PersonalNoteContentUpdateError,
  PersonalNoteImageUpdateError,
} from "./update-request"

interface PersonalNoteUpdateMessages {
  apiNotConfigured: string
  authenticationRequired: string
  contentTooLarge: string
  invalidContent: string
  imageTooLarge: string
  unsupportedImage: string
  unsupportedVersion: string
  updateError: string
}

interface PersonalNoteUpdateOptions {
  apiBaseUrl?: string
  getToken: () => Promise<string | null>
  messages: PersonalNoteUpdateMessages
}

export type PersonalNoteUpdateResult =
  | { success: true; data: PersonalNoteResponse }
  | {
      success: false
      error: string
      imageIndex?: number
      unsupportedVersion?: boolean
      clientValidation?: boolean
    }

function configuredApiOrigin(apiBaseUrl: string | undefined): URL | null {
  if (!apiBaseUrl) return null

  try {
    const url = new URL(apiBaseUrl)
    if (
      url.protocol !== "https:" ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      url.username ||
      url.password
    ) {
      return null
    }
    return url
  } catch {
    return null
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

export async function updatePersonalNoteContent(
  id: number,
  content: Value,
  locale: AppLocale,
  { apiBaseUrl, getToken, messages }: PersonalNoteUpdateOptions
): Promise<PersonalNoteUpdateResult> {
  if (!Number.isSafeInteger(id) || id <= 0) {
    return { success: false, error: messages.updateError }
  }

  const apiOrigin = configuredApiOrigin(apiBaseUrl)
  if (!apiOrigin) {
    return { success: false, error: messages.apiNotConfigured }
  }

  let formData: FormData
  try {
    formData = await createPersonalNoteUpdateFormData(content)
  } catch (error) {
    if (error instanceof PersonalNoteImageUpdateError) {
      return {
        success: false,
        error:
          error.reason === "image-too-large"
            ? messages.imageTooLarge
            : messages.unsupportedImage,
        imageIndex: error.imageIndex,
        clientValidation: true,
      }
    }
    if (error instanceof PersonalNoteContentUpdateError) {
      return {
        success: false,
        error:
          error.reason === "content-too-large"
            ? messages.contentTooLarge
            : messages.invalidContent,
        clientValidation: true,
      }
    }
    return { success: false, error: messages.updateError }
  }

  let token: string | null
  try {
    token = await getToken()
  } catch {
    token = null
  }
  if (!token) {
    return { success: false, error: messages.authenticationRequired }
  }

  const url = new URL(`/me/notes/${id}`, apiOrigin)

  try {
    const response = await fetch(url, {
      method: "PUT",
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
      headers: {
        Accept: "application/json",
        "Accept-Language": locale,
        Authorization: `Bearer ${token}`,
      },
      body: formData,
    })

    if (!response.ok) {
      let errorBody: unknown
      try {
        errorBody = await response.json()
      } catch {
        errorBody = null
      }

      if (response.status === 409) {
        const provisioningRejected =
          isRecord(errorBody) && errorBody.code === "USER_PROVISIONING_REJECTED"
        if (!provisioningRejected) {
          return {
            success: false,
            error: messages.unsupportedVersion,
            unsupportedVersion: true,
          }
        }
      }

      const imageIndex = isRecord(errorBody) ? errorBody.imageIndex : undefined
      const imageCount = formData.getAll("images").length
      if (
        response.status === 502 &&
        typeof imageIndex === "number" &&
        Number.isSafeInteger(imageIndex) &&
        imageIndex >= 0 &&
        imageIndex < imageCount
      ) {
        return {
          success: false,
          error: messages.updateError,
          imageIndex,
        }
      }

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
