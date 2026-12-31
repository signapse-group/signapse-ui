import {
  applyTemplate,
  getTemplate,
  validateTemplate,
} from "@/app/api/telegram/templates"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import type {
  TemplateResult,
  TemplateApplyResult,
  TemplateContent,
} from "@/app/lib/telegram/templates"
import type { ApplyCheck, ApplyFailure } from "./apply"
import { applyIssues } from "./contract-labels"

type Context = {
  signal?: AbortSignal
  accountId: number
  id: number
  revision: number
  dictionary: Dictionary
  onApplied: (
    value: TemplateContent,
    revision: number,
    schedules: number
  ) => void
  onConflict: () => void
  onAccessError: (code: string) => void
}

export async function reviewTemplate({
  signal,
  accountId,
  id,
  revision,
  dictionary,
  onApplied,
  onConflict,
  onAccessError,
}: Context): Promise<ApplyCheck> {
  async function failure(
    result: Extract<TemplateResult<TemplateApplyResult>, { errorCode: string }>
  ): Promise<ApplyFailure> {
    const { errorCode } = result
    if (signal?.aborted) return { kind: "failed" }
    if (errorCode === "ACTION_FORBIDDEN") return { kind: "denied" }
    if (
      errorCode === "TEMPLATE_REVISION_CONFLICT" ||
      errorCode === "TEMPLATE_IMPACT_CHANGED" ||
      result.uncertain
    ) {
      // Never automatically apply the new scope or replace the local snapshot.
      const current = await getTemplate(accountId, id).catch(() => ({
        errorCode: "REQUEST_FAILED",
      }))
      if (signal?.aborted) return { kind: "failed" }
      if ("errorCode" in current) onAccessError(current.errorCode)
      if (
        errorCode === "TEMPLATE_REVISION_CONFLICT" ||
        ("data" in current && current.data.revision !== revision)
      )
        onConflict()
      return { kind: result.uncertain ? "failed" : "stale" }
    }
    onAccessError(errorCode)
    return { kind: "failed" }
  }
  const check = await validateTemplate(accountId, id, revision)
  if ("errorCode" in check) return failure(check)
  const issues = applyIssues(check.data, dictionary)
  if (check.data.errors.length) return { kind: "invalid", issues }
  const { confirmation, scheduleCount, workspaceCount } = check.data
  if (!confirmation || check.data.revision !== revision)
    return { kind: "failed" }
  return {
    kind: "ready",
    schedules: scheduleCount,
    workspaces: workspaceCount,
    warnings: issues,
    async confirm() {
      if (signal?.aborted) return { kind: "failed" }
      const outcome = await applyTemplate(
        accountId,
        id,
        revision,
        confirmation
      ).catch(() => ({ errorCode: "REQUEST_FAILED", uncertain: true }))
      if ("errorCode" in outcome) return failure(outcome)
      if (outcome.data.errors.length)
        return {
          kind: "invalid",
          issues: applyIssues(outcome.data, dictionary),
        }
      const { applied, revision: next } = outcome.data
      if (!applied || next !== revision + 1) return { kind: "failed" }
      return {
        kind: "applied",
        accept: () => onApplied(applied, next, outcome.data.scheduleCount),
      }
    },
  }
}
