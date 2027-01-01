"use server"

import {
  fetchAuthenticatedWithStatus,
  type BackendApiError,
} from "@/app/api/auth/action"
import { getCurrentMe } from "@/app/lib/permissions-server"
import {
  canPreviewTemplateWithAi,
  TELEGRAM_TEMPLATE_READ_PERMISSION,
} from "@/app/lib/telegram/permissions"
import { hasPermission } from "@/app/lib/permissions"
import {
  previewRequestSchema,
  previewResponseSchema,
  quotaSchema,
  type TemplateResult,
  type PreviewQuota,
  type PreviewResponse,
  type TemplateContent,
} from "@/app/lib/telegram/templates"

const path = "/telegram/analysis-templates/ai-preview"
async function authorize(accountId: number) {
  if (!Number.isSafeInteger(accountId) || accountId <= 0) return "INVALID_INPUT"
  const me = await getCurrentMe()
  if (!me?.id) return "REQUEST_FAILED"
  if (me.id !== accountId) return "ACCOUNT_CHANGED"
  if (!hasPermission(me.permissions, TELEGRAM_TEMPLATE_READ_PERMISSION))
    return "FORBIDDEN"
  if (!canPreviewTemplateWithAi(me.permissions)) return "ACTION_FORBIDDEN"
}
function failure(error: unknown) {
  const { status, code } =
    error instanceof Error ? (error as BackendApiError) : {}
  if (status === 401) return { errorCode: "UNAUTHORIZED" }
  if (status === 403) return { errorCode: "ACTION_FORBIDDEN" }
  if (status === 409 && code === "PREVIEW_DUPLICATE") return { errorCode: code }
  return { errorCode: "REQUEST_FAILED" }
}

export async function getPreviewQuota(
  accountId: number
): Promise<TemplateResult<PreviewQuota>> {
  try {
    const errorCode = await authorize(accountId)
    if (errorCode) return { errorCode }
    const response = await fetchAuthenticatedWithStatus<unknown>(
      path + "/quota",
      { method: "GET", cache: "no-store" }
    )
    const quota = quotaSchema.safeParse(response.data)
    return response.status === 200 && quota.success
      ? { data: quota.data }
      : { errorCode: "INVALID_RESPONSE" }
  } catch (error) {
    return failure(error)
  }
}

export async function generatePreview(
  accountId: number,
  input: {
    content: TemplateContent
    asset: string
    scenario: string
    requestId: string
  }
): Promise<TemplateResult<PreviewResponse>> {
  const request = previewRequestSchema.safeParse(input)
  if (!request.success) return { errorCode: "INVALID_INPUT" }
  try {
    const errorCode = await authorize(accountId)
    if (errorCode) return { errorCode }
    const response = await fetchAuthenticatedWithStatus<unknown>(
      path,
      { method: "POST", body: JSON.stringify(request.data) },
      [422, 429]
    )
    const result = previewResponseSchema.safeParse(response.data)
    if (!result.success) return { errorCode: "INVALID_RESPONSE" }
    const { decision, reason } = result.data
    const expected =
      decision !== "FAILED" ? 200 : reason === "QUOTA_EXHAUSTED" ? 429 : 422
    return response.status === expected
      ? { data: result.data }
      : { errorCode: "INVALID_RESPONSE" }
  } catch (error) {
    return failure(error)
  }
}
