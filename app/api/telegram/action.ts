"use server"

import { revalidatePath } from "next/cache"
import { z } from "zod"

import {
  type BackendApiError,
  fetchAuthenticated,
  fetchAuthenticatedWithStatus,
} from "@/app/api/auth/action"
import { getLanguages } from "@/app/api/languages/action"
import { getCurrentMe } from "@/app/lib/permissions-server"
import { hasPermission } from "@/app/lib/permissions"
import { getTelegramScheduleActionAccess } from "@/app/lib/telegram/permissions"
import { ActionResult } from "@/app/lib/definitions"
import { getDictionary } from "@/app/lib/i18n/dictionaries"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { isSelectableLanguage } from "@/app/lib/languages/definitions"
import {
  CreateTelegramBotConnectionRequest,
  CreateTelegramLinkTokenRequest,
  TelegramFeatureSettingResponseSchema,
  getCreateTelegramBotConnectionSchema,
  getCreateTelegramLinkTokenSchema,
  getTelegramLinkTokenResponseSchema,
  getSaveTelegramMarketAnalysisScheduleSchema,
  getUpdateTelegramFeatureSettingSchema,
  normalizeSaveTelegramMarketAnalysisScheduleRequest,
  SaveTelegramMarketAnalysisScheduleRequest,
  scheduleResponseSchema,
  telegramBotConnectionReadbackSchema,
  telegramBotConnectionsReadbackResponseSchema,
  TelegramBotConnectionReadback,
  TelegramDestinationResponse,
  TelegramFeatureSettingReadbackSchema,
  TelegramFeatureSettingUpdateResult,
  TELEGRAM_FEATURE_KEYS,
  TelegramLinkTokenResponse,
  TelegramMarketAnalysisScheduleResponse,
  UpdateTelegramFeatureSettingRequest,
} from "@/app/lib/telegram/definitions"
import type {
  TelegramFeatureKey,
  TelegramFeatureSettingResponse,
} from "@/app/lib/telegram/definitions"

async function getTelegramDictionary() {
  return getDictionary(await getRequestLocale())
}

function getValidationError(error: z.ZodError, dictionary: Dictionary): string {
  const issue = error.issues[0]

  if (issue?.code === "invalid_type" || issue?.code === "unrecognized_keys") {
    return dictionary.telegram.validationInvalid
  }

  return issue?.message ?? dictionary.telegram.validationInvalid
}

function getActionError(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback
}

function getCreateBotActionError(
  error: unknown,
  dictionary: Dictionary
): string {
  const apiError =
    error instanceof Error ? (error as BackendApiError) : undefined

  if (apiError?.status === 400) {
    return dictionary.telegram.bot.createTokenVerificationError
  }
  if (apiError?.status === 403) {
    return dictionary.telegram.bot.createPermissionDenied
  }
  if (
    apiError?.status === 409 &&
    apiError.code === "TELEGRAM_BOT_CONNECTION_ALREADY_EXISTS"
  ) {
    return dictionary.telegram.bot.createConnectionConflict
  }

  return dictionary.telegram.bot.createError
}

function getTelegramDestinationRemoveError(
  error: unknown,
  dictionary: Dictionary
): string {
  const messages = dictionary.telegram.destination
  if (!(error instanceof Error)) return messages.removeError

  const apiError = error as BackendApiError
  if (
    apiError.status === 409 &&
    apiError.code === "TELEGRAM_DESTINATION_IN_USE"
  ) {
    return messages.removeInUseError
  }
  if (typeof apiError.status === "number") {
    return error.message || messages.removeError
  }

  return messages.removeError
}

function getReconnectBotActionError(
  error: unknown,
  dictionary: Dictionary
): string {
  const apiError =
    error instanceof Error ? (error as BackendApiError) : undefined

  if (apiError?.status === 400) {
    return dictionary.telegram.bot.createTokenVerificationError
  }
  if (apiError?.status === 403) {
    return dictionary.telegram.bot.reconnectPermissionDenied
  }
  if (
    apiError?.status === 409 &&
    apiError.code === "TELEGRAM_BOT_ID_MISMATCH"
  ) {
    return dictionary.telegram.bot.reconnectTokenMismatch
  }

  return dictionary.telegram.bot.reconnectError
}

function isTelegramTestMessageOutcomeUnknown(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.name === "AbortError" || ("status" in error && error.status === 504))
  )
}

async function validateScheduleRequest(
  request: SaveTelegramMarketAnalysisScheduleRequest,
  dictionary: Dictionary,
  operation: "create" | "update",
  accountId?: number
) {
  const raw =
    getSaveTelegramMarketAnalysisScheduleSchema(dictionary).safeParse(request)

  if (!raw.success) {
    return {
      success: false as const,
      error: getValidationError(raw.error, dictionary),
    }
  }

  const normalized = normalizeSaveTelegramMarketAnalysisScheduleRequest(
    raw.data
  )
  // A template selection is tied to the account that opened the form.
  // Clearing it is permitted even after losing template-use access.
  if (accountId !== undefined || normalized.templateId !== undefined) {
    const me = await getCurrentMe()
    if (
      !me ||
      !Number.isSafeInteger(accountId) ||
      me.id !== accountId ||
      !getTelegramScheduleActionAccess(me.permissions)[operation]
    ) {
      return {
        success: false as const,
        error: dictionary.telegram.validationInvalid,
      }
    }
    if (
      normalized.templateId != null &&
      !hasPermission(me.permissions, "telegram-template:use")
    ) {
      return {
        success: false as const,
        error: dictionary.telegramScheduleTemplate.lostAccess,
      }
    }
  }
  let supportedLanguageIsoCodes: string[] | undefined

  if (normalized.outputLanguageIsoCode) {
    try {
      const catalog = await getLanguages()
      supportedLanguageIsoCodes = catalog.languages
        .filter(isSelectableLanguage)
        .map((language) => language.isoCode)
    } catch {
      return {
        success: false as const,
        error: dictionary.telegram.schedule.languageCatalogError,
      }
    }
  }

  const parsed = getSaveTelegramMarketAnalysisScheduleSchema(
    dictionary,
    supportedLanguageIsoCodes
  ).safeParse(normalized)

  if (!parsed.success) {
    return {
      success: false as const,
      error: getValidationError(parsed.error, dictionary),
    }
  }

  return { success: true as const, data: parsed.data }
}

function revalidateTelegramConfiguration() {
  revalidatePath("/telegram")
}

export async function getTelegramBotConnections(): Promise<
  TelegramBotConnectionReadback[]
> {
  const response = await fetchAuthenticated<unknown>(
    "/telegram/bot-connections"
  )
  const parsed =
    telegramBotConnectionsReadbackResponseSchema.safeParse(response)

  if (!parsed.success) {
    throw new Error("Invalid Telegram bot connections response")
  }

  return parsed.data
}

export async function getTelegramDestinations(): Promise<
  TelegramDestinationResponse[]
> {
  return fetchAuthenticated<TelegramDestinationResponse[]>(
    "/telegram/destinations"
  )
}

export async function getTelegramFeatureSettings({
  workspaceId,
  featureKey,
}: {
  workspaceId?: number
  featureKey?: TelegramFeatureKey
} = {}): Promise<TelegramFeatureSettingResponse[]> {
  const filtersInput = z
    .object({
      workspaceId: z.number().int().positive().optional(),
      featureKey: z.enum(TELEGRAM_FEATURE_KEYS).optional(),
    })
    .parse({ workspaceId, featureKey })
  const query = new URLSearchParams()
  if (filtersInput.workspaceId !== undefined)
    query.set("workspaceId", String(filtersInput.workspaceId))
  if (filtersInput.featureKey) query.set("featureKey", filtersInput.featureKey)
  const queryString = query.toString()

  const response = await fetchAuthenticated<unknown>(
    `/telegram/feature-settings${queryString ? `?${queryString}` : ""}`
  )
  return z.array(TelegramFeatureSettingResponseSchema).parse(response)
}

export async function getTelegramMarketAnalysisSchedules(): Promise<
  TelegramMarketAnalysisScheduleResponse[]
> {
  return scheduleResponseSchema
    .array()
    .parse(
      await fetchAuthenticated<unknown>("/telegram/market-analysis-schedules")
    )
}

export async function createTelegramBotConnection(
  request: CreateTelegramBotConnectionRequest
): Promise<
  ActionResult<{
    connection: TelegramBotConnectionReadback
    created: boolean | null
  }>
> {
  const dictionary = await getTelegramDictionary()
  const parsed =
    getCreateTelegramBotConnectionSchema(dictionary).safeParse(request)

  if (!parsed.success) {
    return {
      success: false,
      error: getValidationError(parsed.error, dictionary),
    }
  }

  try {
    const response = await fetchAuthenticatedWithStatus<unknown>(
      "/telegram/bot-connections",
      {
        method: "POST",
        body: JSON.stringify(parsed.data),
      }
    )

    if (response.status !== 200 && response.status !== 201) {
      if (response.status >= 200 && response.status < 300) {
        revalidateTelegramConfiguration()

        return {
          success: true,
          data: {
            connection: {},
            created: null,
          },
        }
      }

      return {
        success: false,
        error: dictionary.telegram.bot.createError,
      }
    }

    const parsedConnection = telegramBotConnectionReadbackSchema.safeParse(
      response.data
    )
    const connection = parsedConnection.success ? parsedConnection.data : {}

    revalidateTelegramConfiguration()

    return {
      success: true,
      data: {
        connection,
        created: response.status === 201,
      },
    }
  } catch (error: unknown) {
    const status = (error as BackendApiError)?.status
    if (typeof status === "number" && status >= 400 && status < 500) {
      return {
        success: false,
        error: getCreateBotActionError(error, dictionary),
      }
    }

    revalidateTelegramConfiguration()

    return {
      success: true,
      data: {
        connection: {},
        created: null,
      },
    }
  }
}

export async function reconnectTelegramBotConnection(
  connectionId: number,
  request: { botToken: string }
): Promise<ActionResult<{ status?: "ACTIVE" | "INVALID" }>> {
  const dictionary = await getTelegramDictionary()
  const parsedId = z.number().int().positive().safeParse(connectionId)

  if (!parsedId.success) {
    return { success: false, error: dictionary.telegram.bot.invalidData }
  }

  const parsed =
    getCreateTelegramBotConnectionSchema(dictionary).safeParse(request)

  if (!parsed.success) {
    return {
      success: false,
      error: getValidationError(parsed.error, dictionary),
    }
  }

  try {
    const response = await fetchAuthenticatedWithStatus<unknown>(
      `/telegram/bot-connections/${parsedId.data}/reconnect`,
      {
        method: "POST",
        body: JSON.stringify(parsed.data),
      }
    )

    if (response.status !== 200) {
      revalidateTelegramConfiguration()
      return { success: true, data: {} }
    }
  } catch (error: unknown) {
    const status =
      error instanceof Error ? (error as BackendApiError).status : undefined

    if (typeof status === "number" && status >= 400 && status < 500) {
      return {
        success: false,
        error: getReconnectBotActionError(error, dictionary),
      }
    }

    revalidateTelegramConfiguration()
    return { success: true, data: {} }
  }

  let status: "ACTIVE" | "INVALID" | undefined
  try {
    const connection = (await getTelegramBotConnections()).find(
      (item) => item.id === parsedId.data
    )
    if (connection?.status === "ACTIVE" || connection?.status === "INVALID") {
      status = connection.status
    }
  } catch {
    // The page refresh below lets the list recover even if this readback fails.
  }

  revalidateTelegramConfiguration()
  return {
    success: true,
    data: status ? { status } : {},
  }
}

export async function deleteTelegramBotConnection(
  id: number
): Promise<ActionResult> {
  const dictionary = await getTelegramDictionary()

  try {
    await fetchAuthenticated<void>(`/telegram/bot-connections/${id}`, {
      method: "DELETE",
    })

    revalidateTelegramConfiguration()

    return { success: true, data: undefined }
  } catch (error: unknown) {
    const apiError =
      error instanceof Error ? (error as BackendApiError) : undefined

    return {
      success: false,
      error:
        apiError?.code === "TELEGRAM_BOT_CONNECTION_HAS_UNREMOVED_DESTINATIONS"
          ? dictionary.telegram.bot.deleteBlockedByDestinations
          : dictionary.telegram.bot.deleteError,
    }
  }
}

export async function createTelegramLinkToken(
  request: CreateTelegramLinkTokenRequest
): Promise<ActionResult<TelegramLinkTokenResponse>> {
  const dictionary = await getTelegramDictionary()
  const parsed = getCreateTelegramLinkTokenSchema().safeParse(request)

  if (!parsed.success) {
    return {
      success: false,
      error: getValidationError(parsed.error, dictionary),
    }
  }

  try {
    const data = await fetchAuthenticated<unknown>(
      "/telegram/destinations/link-token",
      {
        method: "POST",
        body: JSON.stringify(parsed.data),
      }
    )

    const parsedResponse = getTelegramLinkTokenResponseSchema().safeParse(data)

    if (
      !parsedResponse.success ||
      parsedResponse.data.botConnectionId !== parsed.data.botConnectionId
    ) {
      return {
        success: false,
        error: dictionary.telegram.destination.invalidData,
      }
    }

    return { success: true, data: parsedResponse.data }
  } catch (error: unknown) {
    return {
      success: false,
      error: getActionError(
        error,
        dictionary.telegram.destination.createLinkError
      ),
    }
  }
}

type TelegramTestMessageResult =
  | { success: true; data: undefined }
  | {
      success: false
      error: string
      outcome: "known-error" | "unknown"
    }

export async function sendTelegramTestMessage(
  id: number
): Promise<TelegramTestMessageResult> {
  const dictionary = await getTelegramDictionary()

  if (!Number.isInteger(id) || id <= 0) {
    return {
      success: false,
      error: dictionary.telegram.destination.invalidData,
      outcome: "known-error",
    }
  }

  try {
    await fetchAuthenticated<void>(
      `/telegram/destinations/${id}/test-message`,
      {
        method: "POST",
      }
    )

    return { success: true, data: undefined }
  } catch (error: unknown) {
    if (isTelegramTestMessageOutcomeUnknown(error)) {
      return {
        success: false,
        error: dictionary.telegram.destination.testMessageUnknownOutcome,
        outcome: "unknown",
      }
    }

    return {
      success: false,
      error: getActionError(
        error,
        dictionary.telegram.destination.testMessageError
      ),
      outcome: "known-error",
    }
  }
}

export async function deleteTelegramDestination(
  id: number
): Promise<ActionResult> {
  const dictionary = await getTelegramDictionary()

  try {
    await fetchAuthenticated<void>(`/telegram/destinations/${id}`, {
      method: "DELETE",
    })

    revalidateTelegramConfiguration()

    return { success: true, data: undefined }
  } catch (error: unknown) {
    return {
      success: false,
      error: getTelegramDestinationRemoveError(error, dictionary),
    }
  }
}

export async function updateTelegramFeatureSetting(
  request: UpdateTelegramFeatureSettingRequest
): Promise<ActionResult<TelegramFeatureSettingUpdateResult>> {
  const dictionary = await getTelegramDictionary()
  const parsed =
    getUpdateTelegramFeatureSettingSchema(dictionary).safeParse(request)

  if (!parsed.success) {
    return {
      success: false,
      error: getValidationError(parsed.error, dictionary),
    }
  }

  try {
    const response = await fetchAuthenticated<unknown>(
      "/telegram/feature-settings",
      {
        method: "PUT",
        body: JSON.stringify(parsed.data),
      }
    )
    if (parsed.data.timezone === undefined) revalidateTelegramConfiguration()

    const responseReadback =
      TelegramFeatureSettingReadbackSchema.safeParse(response)
    if (
      responseReadback.success &&
      responseReadback.data.featureKey === parsed.data.featureKey &&
      responseReadback.data.workspaceId === parsed.data.workspaceId &&
      (parsed.data.timezone === undefined ||
        responseReadback.data.timezone === parsed.data.timezone)
    ) {
      return { success: true, data: responseReadback.data }
    }

    try {
      const settings = await getTelegramFeatureSettings({
        workspaceId: parsed.data.workspaceId,
        featureKey: parsed.data.featureKey,
      })
      const savedSetting = settings.find(
        (setting) =>
          setting.featureKey === parsed.data.featureKey &&
          setting.workspaceId === parsed.data.workspaceId
      )
      const savedReadback =
        TelegramFeatureSettingReadbackSchema.safeParse(savedSetting)

      if (
        savedReadback.success &&
        (parsed.data.timezone === undefined ||
          savedReadback.data.timezone === parsed.data.timezone)
      ) {
        return { success: true, data: savedReadback.data }
      }
    } catch {
      // A successful write with unreadable readback must not leave old state authoritative.
    }

    return { success: true, data: { readbackUnverified: true } }
  } catch (error: unknown) {
    const apiError =
      error instanceof Error ? (error as BackendApiError) : undefined

    if (
      parsed.data.featureKey === "SIGNAL_ENGINE" &&
      ![400, 401, 403, 404, 409].includes(apiError?.status ?? 0)
    ) {
      revalidateTelegramConfiguration()
      return {
        success: true,
        data: { readbackUnverified: true, outcomeUnknown: true },
      }
    }

    return {
      success: false,
      error:
        error instanceof z.ZodError
          ? dictionary.telegram.routing.updateError
          : apiError?.code === "USER_INACTIVE"
            ? dictionary.telegram.routing.updateError
            : apiError?.status === 401 || apiError?.status === 403
              ? dictionary.telegram.routing.updatePermissionDenied
              : parsed.data.featureKey === "SIGNAL_ENGINE" &&
                  apiError?.status === 400
                ? dictionary.telegram.routing.signalEngineEligibilityError
                : dictionary.telegram.routing.updateError,
    }
  }
}

export async function createTelegramMarketAnalysisSchedule(
  request: SaveTelegramMarketAnalysisScheduleRequest,
  accountId?: number
): Promise<ActionResult<TelegramMarketAnalysisScheduleResponse>> {
  const dictionary = await getTelegramDictionary()
  const parsed = await validateScheduleRequest(
    request,
    dictionary,
    "create",
    accountId
  )

  if (!parsed.success) return parsed

  try {
    const data =
      await fetchAuthenticated<TelegramMarketAnalysisScheduleResponse>(
        "/telegram/market-analysis-schedules",
        {
          method: "POST",
          body: JSON.stringify(parsed.data),
        }
      )

    revalidateTelegramConfiguration()

    const result = scheduleResponseSchema.safeParse(data)
    if (
      !result.success ||
      result.data.templateId !== (parsed.data.templateId ?? null)
    )
      return { success: false, error: dictionary.telegram.schedule.createError }
    return { success: true, data: result.data }
  } catch (error: unknown) {
    return {
      success: false,
      error:
        parsed.data.templateId !== undefined
          ? dictionary.telegram.schedule.createError
          : getActionError(error, dictionary.telegram.schedule.createError),
    }
  }
}

export async function updateTelegramMarketAnalysisSchedule(
  id: number,
  request: SaveTelegramMarketAnalysisScheduleRequest,
  accountId?: number
): Promise<ActionResult<TelegramMarketAnalysisScheduleResponse>> {
  const dictionary = await getTelegramDictionary()
  const parsed = await validateScheduleRequest(
    request,
    dictionary,
    "update",
    accountId
  )

  if (!parsed.success) return parsed

  try {
    const data =
      await fetchAuthenticated<TelegramMarketAnalysisScheduleResponse>(
        `/telegram/market-analysis-schedules/${id}`,
        {
          method: "PUT",
          body: JSON.stringify(parsed.data),
        }
      )

    revalidateTelegramConfiguration()

    const result = scheduleResponseSchema.safeParse(data)
    if (
      !result.success ||
      result.data.id !== id ||
      (parsed.data.templateId !== undefined &&
        result.data.templateId !== parsed.data.templateId)
    )
      return { success: false, error: dictionary.telegram.schedule.updateError }
    return { success: true, data: result.data }
  } catch (error: unknown) {
    return {
      success: false,
      error:
        parsed.data.templateId !== undefined
          ? dictionary.telegram.schedule.updateError
          : getActionError(error, dictionary.telegram.schedule.updateError),
    }
  }
}

export async function deleteTelegramMarketAnalysisSchedule(
  id: number
): Promise<ActionResult> {
  const dictionary = await getTelegramDictionary()

  try {
    await fetchAuthenticated<void>(
      `/telegram/market-analysis-schedules/${id}`,
      {
        method: "DELETE",
      }
    )

    revalidateTelegramConfiguration()

    return { success: true, data: undefined }
  } catch (error: unknown) {
    return {
      success: false,
      error: getActionError(error, dictionary.telegram.schedule.deleteError),
    }
  }
}
