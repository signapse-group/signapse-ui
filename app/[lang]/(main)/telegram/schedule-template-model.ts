import { hasPermission, type PermissionCollection } from "@/app/lib/permissions"
import type { TelegramScheduleStatus } from "@/app/lib/telegram/definitions"
import {
  getTelegramTemplateAccess,
  getTelegramScheduleActionAccess,
} from "@/app/lib/telegram/permissions"

// The applied catalog is scoped to an account, not to a workspace. Never
// substitute editable library rows, whose names and languages may be drafts.
export type AppliedScheduleTemplate = {
  id: number
  name: string
  language: string
}
type Catalog = { accountId: number } & (
  | { state: "loading" | "error" }
  | { state: "ready"; applied: readonly AppliedScheduleTemplate[] }
)
export type ScheduleTemplateContext = {
  accountId: number
  permissions: PermissionCollection
  catalog: Catalog | null
  schedule: null | {
    status: TelegramScheduleStatus
    templateId?: number | null
    templateName?: string | null
    effectiveOutputLanguageIsoCode?: string | null
  }
}
export type ScheduleTemplateIntent =
  | { kind: "blocked" }
  | { kind: "unchanged" }
  | { kind: "signapse" }
  | { kind: "custom"; id: number }

function validId(id: number) {
  return Number.isSafeInteger(id) && id > 0
}

export function scheduleTemplateSelection(
  context: ScheduleTemplateContext,
  value: number | null
) {
  const { accountId, permissions, catalog, schedule } = context
  const actions = getTelegramScheduleActionAccess(permissions)
  const canWrite =
    validId(accountId) &&
    (schedule ? schedule.status === "ACTIVE" && actions.update : actions.create)
  const use = canWrite && hasPermission(permissions, "telegram-template:use")
  const template = getTelegramTemplateAccess(permissions)
  const state: Catalog["state"] | "denied" = !use
    ? "denied"
    : catalog?.accountId === accountId
      ? catalog.state
      : "error"
  const choices =
    state === "ready" && catalog?.state === "ready"
      ? catalog.applied.filter(
          (item) =>
            item &&
            validId(item.id) &&
            typeof item.name === "string" &&
            !!item.name.trim() &&
            typeof item.language === "string" &&
            !!item.language.trim() &&
            // A draft/summary/detail object must never enter the applied-only picker.
            Object.keys(item).every(
              (key) => key === "id" || key === "name" || key === "language"
            )
        )
      : []
  const seen = new Set(choices.map((item) => item.id))
  const invalid =
    state === "ready" &&
    catalog?.state === "ready" &&
    seen.size !== catalog.applied.length
  const selected = invalid
    ? undefined
    : choices.find((item) => item.id === value)
  // The producer omits the identity of unavailable links. Zero is only a
  // local sentinel and never qualifies for the applied catalog or a request.
  const saved =
    schedule?.templateId ??
    (schedule?.effectiveOutputLanguageIsoCode === null ? 0 : null)
  let intent: ScheduleTemplateIntent
  if (!canWrite) intent = { kind: "blocked" }
  else if (saved === value)
    intent =
      value !== null && !selected ? { kind: "blocked" } : { kind: "unchanged" }
  else if (value === null) intent = { kind: "signapse" }
  else if (selected) intent = { kind: "custom", id: selected.id }
  else intent = { kind: "blocked" }
  return {
    choices: invalid ? [] : choices,
    selected,
    state: invalid ? ("error" as const) : state,
    intent,
    canWrite,
    savedName:
      value !== null && value === saved && use ? schedule?.templateName : null,
    // The schedule journey can return a new choice only after Validate and
    // Apply. Creating the blank draft alone does not grant either action.
    canCreate: use && template.create && template.update,
    canUpdate: use && template.update,
    effectiveLanguage:
      selected?.language ??
      (value !== null && value === saved && use
        ? schedule?.effectiveOutputLanguageIsoCode
        : null),
  }
}
export type ScheduleTemplateSelection = ReturnType<
  typeof scheduleTemplateSelection
>
