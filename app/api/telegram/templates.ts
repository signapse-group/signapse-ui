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
  TELEGRAM_MARKET_ANALYSIS_SCHEDULE_UPDATE_PERMISSION,
} from "@/app/lib/telegram/permissions"
import {
  deletionSchema,
  type DeletionImpact,
  type Replacement,
  starterCatalogSchema,
  appliedTemplatesSchema,
  templateSamplesSchema,
  type AppliedTemplate,
  type TemplateSample,
  starterKeySchema,
  starterLanguageSchema,
  templateContentSchema,
  templateDetailSchema,
  templateQuerySchema,
  templateSummarySchema,
  templateVariablesSchema,
  templateApplyResultSchema,
  type TemplateApplyResult,
  type TemplateVariable,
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
  T extends
    | DeletionImpact
    | null
    | TemplateDetail
    | TemplateSummary[]
    | AppliedTemplate[]
    | TemplateSample[]
    | Starter[]
    | TemplateVariable[]
    | TemplateApplyResult,
>(
  accountId: number,
  path: string,
  operation:
    | "GET"
    | "POST"
    | "PUT"
    | "DELETE"
    | "validate"
    | "apply"
    | "inspectDeletion"
    | "deleteTemplate",
  schema: z.ZodType<T>,
  content?: TemplateContent,
  replacement?: Replacement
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
  const deleting =
    operation === "inspectDeletion" || operation === "deleteTemplate"
  const permission = deleting
    ? "delete"
    : operation === "GET"
      ? "read"
      : operation === "POST"
        ? "create"
        : "update"
  if (operation === "GET" && path === "/applied") {
    if (!hasPermission(me.permissions, "telegram-template:use"))
      return { errorCode: "FORBIDDEN" }
  } else {
    if (!access.read) return { errorCode: "FORBIDDEN" }
    if (!access[permission]) return { errorCode: "ACTION_FORBIDDEN" }
  }

  const canReplace =
    hasPermission(
      me.permissions,
      TELEGRAM_MARKET_ANALYSIS_SCHEDULE_READ_PERMISSION
    ) &&
    hasPermission(
      me.permissions,
      TELEGRAM_MARKET_ANALYSIS_SCHEDULE_UPDATE_PERMISSION
    )
  if (
    replacement !== undefined &&
    (!canReplace ||
      (replacement !== "SIGNAPSE" &&
        !hasPermission(me.permissions, "telegram-template:use")))
  )
    return { errorCode: "ACTION_FORBIDDEN" }

  // A write with a lost or unusable acknowledgement may already be committed.
  const method =
    operation === "inspectDeletion"
      ? "GET"
      : operation === "deleteTemplate"
        ? "DELETE"
        : operation === "validate" || operation === "apply"
          ? "POST"
          : operation
  const uncertain =
    method === "GET" || operation === "validate" ? {} : { uncertain: true }
  try {
    const response = await fetchAuthenticatedWithStatus<unknown>(
      root + path,
      {
        method,
        ...(content ? { body: JSON.stringify(content) } : {}),
      },
      operation === "apply" ? [422] : []
    )
    const result = schema.safeParse(response.data)
    if (!result.success) {
      return { errorCode: "INVALID_RESPONSE", ...uncertain }
    }
    if (result.data === null)
      return operation === "deleteTemplate" && response.status === 204
        ? { data: result.data }
        : { errorCode: "INVALID_RESPONSE", ...uncertain }
    if (
      operation === "inspectDeletion" &&
      response.status === 200 &&
      "scheduleCount" in result.data
    ) {
      if (result.data.scheduleCount && !canReplace)
        return { errorCode: "ACTION_FORBIDDEN" }
      return { data: result.data }
    }
    // A rejected apply can include the previous effective snapshot.
    // Only a 200 with no errors can acknowledge a new effective version.
    const rejected =
      operation === "apply" &&
      "errors" in result.data &&
      result.data.errors.length > 0
    if (response.status !== (rejected ? 422 : 200))
      return { errorCode: "INVALID_RESPONSE", ...uncertain }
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
      } else if ("schedules" in result.data) {
        result.data.schedules = []
      } else if (result.data.scheduleCount > 0) {
        return { errorCode: "ACTION_FORBIDDEN" }
      }
    }
    return { data: result.data }
  } catch (error) {
    const { status, code } =
      error instanceof Error ? (error as BackendApiError) : {}
    if (status === 400) return invalid
    if (status === 401) return { errorCode: "UNAUTHORIZED" }
    if (status === 403)
      return {
        errorCode:
          method === "GET" && !deleting ? "FORBIDDEN" : "ACTION_FORBIDDEN",
      }
    if (status === 404) return { errorCode: "NOT_FOUND" }
    if (status === 409) {
      if (
        code === "USER_PROVISIONING_REJECTED" ||
        (code === "TEMPLATE_IMPACT_CHANGED" &&
          (operation === "apply" || deleting)) ||
        (code === "TEMPLATE_REVISION_CONFLICT" && permission === "update")
      ) {
        return { errorCode: code }
      }
      return { errorCode: "REQUEST_FAILED" }
    }
    return { errorCode: "REQUEST_FAILED", ...uncertain }
  }
}

function deletionParams(id: number, replacement?: Replacement) {
  if (!validId(id)) return null
  const params = new URLSearchParams()
  if (replacement !== undefined) {
    if (
      replacement !== "SIGNAPSE" &&
      (!validId(replacement) || replacement === id)
    )
      return null
    params.set("replacement", String(replacement))
  }
  return params
}

export async function inspectDeletion(
  accountId: number,
  id: number,
  replacement?: Replacement
): Promise<TemplateResult<DeletionImpact>> {
  const params = deletionParams(id, replacement)
  if (!params) return invalid
  return request(
    accountId,
    "/" + id + "/deletion" + (params.size ? "?" + params : ""),
    "inspectDeletion",
    deletionSchema(id, replacement !== undefined),
    undefined,
    replacement
  )
}

export async function deleteTemplate(
  accountId: number,
  id: number,
  confirmation: string,
  replacement?: Replacement
): Promise<TemplateResult<null>> {
  const params = deletionParams(id, replacement)
  if (!params || typeof confirmation !== "string" || !confirmation.trim())
    return invalid
  params.set("confirmation", confirmation)
  return request(
    accountId,
    "/" + id + "?" + params,
    "deleteTemplate",
    z.null(),
    undefined,
    replacement
  )
}

export async function getTemplateSamples(
  accountId: number
): Promise<TemplateResult<TemplateSample[]>> {
  return request(accountId, "/samples", "GET", templateSamplesSchema)
}

export async function getAppliedTemplates(
  accountId: number
): Promise<TemplateResult<AppliedTemplate[]>> {
  return request(accountId, "/applied", "GET", appliedTemplatesSchema)
}

export async function getTemplateVariables(
  accountId: number
): Promise<TemplateResult<TemplateVariable[]>> {
  return request(accountId, "/variables", "GET", templateVariablesSchema)
}

export async function validateTemplate(
  accountId: number,
  id: number,
  revision: number
): Promise<TemplateResult<TemplateApplyResult>> {
  if (!validId(id) || !Number.isSafeInteger(revision) || revision < 0)
    return invalid
  return request(
    accountId,
    `/${id}/validate?revision=${revision}`,
    "validate",
    templateApplyResultSchema.refine(
      (data) =>
        data.revision === revision &&
        (data.errors.length === 0) === (data.confirmation !== undefined)
    )
  )
}

export async function applyTemplate(
  accountId: number,
  id: number,
  revision: number,
  confirmation: string
): Promise<TemplateResult<TemplateApplyResult>> {
  if (
    !validId(id) ||
    !Number.isSafeInteger(revision) ||
    revision < 0 ||
    typeof confirmation !== "string" ||
    !confirmation.trim()
  )
    return invalid
  const params = new URLSearchParams({
    revision: String(revision),
    confirmation,
  })
  return request(
    accountId,
    `/${id}/apply?${params}`,
    "apply",
    templateApplyResultSchema.refine(
      (data) =>
        data.confirmation === undefined &&
        (data.errors.length
          ? data.revision === revision
          : data.revision === revision + 1 && data.applied !== undefined)
    )
  )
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
