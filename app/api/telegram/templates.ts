"use server"

import { z } from "zod"
import {
  fetchAuthenticatedWithStatus,
  type BackendApiError,
} from "@/app/api/auth/action"
import { hasPermission } from "@/app/lib/permissions"
import {
  getCurrentDashboardEntry,
  getCurrentMe,
} from "@/app/lib/permissions-server"
import {
  getTelegramTemplateAccess,
  TELEGRAM_MARKET_ANALYSIS_SCHEDULE_READ_PERMISSION,
} from "@/app/lib/telegram/permissions"
import {
  starterCatalogSchema,
  starterKeySchema,
  starterLanguageSchema,
  templateContentSchema,
  templateDetailSchema,
  templateQuerySchema,
  templateSummarySchema,
  type Starter,
  type TemplateContent,
  type TemplateDetail,
  type TemplateQuery,
  type TemplateResult,
  type TemplateSummary,
} from "@/app/lib/telegram/templates"

const root = "/telegram/analysis-templates"
const invalid = { errorCode: "INVALID_INPUT" }
const validId = (id: number) => Number.isSafeInteger(id) && id > 0

async function request<
  T extends TemplateDetail | TemplateSummary[] | Starter[],
>(
  accountId: number,
  path: string,
  method: "GET" | "POST" | "PUT" | "DELETE",
  schema: z.ZodType<T>,
  content?: TemplateContent
): Promise<TemplateResult<T>> {
  if (!validId(accountId)) return invalid
  const me = await getCurrentMe()
  // A failed /me read (including a timeout) is not evidence of sign-out.
  // Block the request but let the editor keep unsaved changes and retry.
  if (!me?.id) {
    const entry = await getCurrentDashboardEntry()
    return {
      errorCode: entry.kind === "inactive" ? "UNAUTHORIZED" : "REQUEST_FAILED",
    }
  }
  if (me.id !== accountId) return { errorCode: "ACCOUNT_CHANGED" }

  const access = getTelegramTemplateAccess(me.permissions)
  const permission =
    method === "GET" ? "read" : method === "POST" ? "create" : "update"
  if (!access.read) return { errorCode: "FORBIDDEN" }
  if (!access[permission]) return { errorCode: "ACTION_FORBIDDEN" }

  // A write with a lost or unusable acknowledgement may already be committed.
  const uncertain = method === "GET" ? {} : { uncertain: true }
  try {
    const response = await fetchAuthenticatedWithStatus<unknown>(root + path, {
      method,
      ...(content ? { body: JSON.stringify(content) } : {}),
    })
    const result = schema.safeParse(response.data)
    if (response.status !== 200 || !result.success) {
      return { errorCode: "INVALID_RESPONSE", ...uncertain }
    }
    if (
      !hasPermission(
        me.permissions,
        TELEGRAM_MARKET_ANALYSIS_SCHEDULE_READ_PERMISSION
      )
    ) {
      if (Array.isArray(result.data)) {
        for (const item of result.data) {
          if ("scheduleCount" in item) item.scheduleCount = 0
        }
      } else {
        result.data.schedules = []
      }
    }
    return { data: result.data }
  } catch (error) {
    const { status, code } =
      error instanceof Error ? (error as BackendApiError) : {}
    if (status === 400) return invalid
    if (status === 401) return { errorCode: "UNAUTHORIZED" }
    if (status === 403)
      return { errorCode: method === "GET" ? "FORBIDDEN" : "ACTION_FORBIDDEN" }
    if (status === 404) return { errorCode: "NOT_FOUND" }
    if (status === 409) {
      if (
        code === "USER_PROVISIONING_REJECTED" ||
        (code === "TEMPLATE_REVISION_CONFLICT" &&
          (method === "PUT" || method === "DELETE"))
      ) {
        return { errorCode: code }
      }
      return { errorCode: "REQUEST_FAILED" }
    }
    return { errorCode: "REQUEST_FAILED", ...uncertain }
  }
}

export async function listTemplates(
  accountId: number,
  query: TemplateQuery
): Promise<TemplateResult<TemplateSummary[]>> {
  const parsed = templateQuerySchema.safeParse(query)
  if (!parsed.success) return invalid
  const { q, language, status } = parsed.data
  const params = new URLSearchParams()
  if (q) params.set("q", q)
  if (language) params.set("language", language)
  if (status) params.set("status", status)
  return request(
    accountId,
    params.size ? "?" + params : "",
    "GET",
    templateSummarySchema.array()
  )
}

const detailFor = (id: number) =>
  templateDetailSchema.refine((item) => item.id === id)

export async function getTemplate(
  accountId: number,
  id: number
): Promise<TemplateResult<TemplateDetail>> {
  if (!validId(id)) return invalid
  return request(accountId, `/${id}`, "GET", detailFor(id))
}

export async function getStarters(
  accountId: number,
  language: "VI" | "EN"
): Promise<TemplateResult<Starter[]>> {
  if (!starterLanguageSchema.safeParse(language).success) return invalid
  return request(
    accountId,
    `/starters?language=${language}`,
    "GET",
    starterCatalogSchema
  )
}

const newDraft = templateDetailSchema.refine(
  (item) => item.status === "DRAFT" && item.schedules.length === 0
)

export async function createTemplate(
  accountId: number
): Promise<TemplateResult<TemplateDetail>> {
  return request(accountId, "", "POST", newDraft)
}

export async function copyStarter(
  accountId: number,
  key: string,
  language: "VI" | "EN"
): Promise<TemplateResult<TemplateDetail>> {
  if (
    !starterKeySchema.safeParse(key).success ||
    !starterLanguageSchema.safeParse(language).success
  )
    return invalid
  return request(
    accountId,
    `/starters/${key}/copies?language=${language}`,
    "POST",
    newDraft
  )
}

export async function duplicateTemplate(
  accountId: number,
  id: number,
  draft: boolean
): Promise<TemplateResult<TemplateDetail>> {
  if (!validId(id) || typeof draft !== "boolean") return invalid
  return request(
    accountId,
    `/${id}/copies${draft ? "?draft=true" : ""}`,
    "POST",
    newDraft.refine((item) => item.id !== id)
  )
}

export async function copyContent(
  accountId: number,
  content: TemplateContent
): Promise<TemplateResult<TemplateDetail>> {
  const parsed = templateContentSchema.safeParse(content)
  if (!parsed.success) return invalid
  return request(accountId, "/copies", "POST", newDraft, parsed.data)
}

export async function saveDraft(
  accountId: number,
  id: number,
  revision: number,
  content: TemplateContent
): Promise<TemplateResult<TemplateDetail>> {
  if (!validId(id) || !Number.isSafeInteger(revision) || revision < 0)
    return invalid
  const parsed = templateContentSchema.safeParse(content)
  if (!parsed.success) return invalid
  return request(
    accountId,
    `/${id}/draft?revision=${revision}`,
    "PUT",
    detailFor(id),
    parsed.data
  )
}

export async function discardDraft(
  accountId: number,
  id: number,
  revision: number
): Promise<TemplateResult<TemplateDetail>> {
  if (!validId(id) || !Number.isSafeInteger(revision) || revision < 0)
    return invalid
  return request(
    accountId,
    `/${id}/draft?revision=${revision}`,
    "DELETE",
    detailFor(id)
  )
}
