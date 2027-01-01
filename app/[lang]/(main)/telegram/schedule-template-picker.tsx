"use client"

import { useEffect, useMemo, useState, type ReactNode } from "react"
import type { LanguageResponse } from "@/app/lib/languages/definitions"
import { hasPermission, type PermissionCollection } from "@/app/lib/permissions"
import type { TelegramMarketAnalysisScheduleResponse } from "@/app/lib/telegram/definitions"
import {
  ScheduleTemplateJourney,
  type ScheduleTemplateJourneyProps,
} from "./schedule-template-fields"
import {
  scheduleTemplateSelection,
  type ScheduleTemplateContext,
} from "./schedule-template-model"

export type ScheduleFormTemplateAccess = {
  accountId: number
  permissions: PermissionCollection
  renderEditor: ScheduleTemplateJourneyProps["renderEditor"]
}

type Options = {
  access?: ScheduleFormTemplateAccess
  workspaceId: number
  schedule?: TelegramMarketAnalysisScheduleResponse
  open: boolean
  languages: LanguageResponse[]
  disabled: boolean
  onDirty: () => void
}

export function useTemplatePicker({
  access,
  workspaceId,
  schedule,
  open,
  languages,
  disabled,
  onDirty,
}: Options) {
  const [value, setValue] = useState<number | null>(null)
  const [version, refresh] = useState(0)
  const accountId = access?.accountId
  const allowed =
    !!accountId &&
    !!access &&
    hasPermission(access.permissions, "telegram-template:use")
  const query = useMemo(
    () => (allowed && open ? { accountId, version } : null),
    [accountId, allowed, open, version]
  )
  const [result, setResult] = useState<{
    query: typeof query
    catalog: ScheduleTemplateContext["catalog"]
  }>()
  useEffect(() => {
    if (!query) return
    let live = true
    const { accountId } = query
    async function load() {
      try {
        const { getAppliedTemplates } =
          await import("@/app/api/telegram/templates")
        const response = await getAppliedTemplates(accountId)
        if (live)
          setResult({
            query,
            catalog:
              "data" in response
                ? { accountId, state: "ready", applied: response.data }
                : { accountId, state: "error" },
          })
      } catch {
        if (live) setResult({ query, catalog: { accountId, state: "error" } })
      }
    }
    void load()
    return () => {
      live = false
    }
  }, [query])
  const context: ScheduleTemplateContext = {
    accountId: accountId ?? 0,
    permissions: access?.permissions ?? [],
    schedule: schedule ?? null,
    catalog: !query
      ? null
      : result?.query === query
        ? result.catalog
        : { accountId: query.accountId, state: "loading" },
  }
  const selection = scheduleTemplateSelection(context, value)
  const intent = selection.intent
  const blocked = access ? intent.kind === "blocked" : value !== null
  const payload =
    intent.kind === "custom"
      ? { templateId: intent.id }
      : intent.kind === "signapse"
        ? { templateId: null }
        : {}
  const reload = () => refresh((v) => v + 1)
  return {
    blocked,
    payload,
    accountId,
    value,
    reset: (id?: number) =>
      setValue(
        id ??
          schedule?.templateId ??
          (schedule?.effectiveOutputLanguageIsoCode === null ? 0 : null)
      ),
    render: (form: (suspended: boolean, fields: ReactNode) => ReactNode) => {
      if (!access) return form(false, null)
      return (
        <ScheduleTemplateJourney
          context={context}
          workspaceId={workspaceId}
          instanceKey={String(schedule?.id ?? "new")}
          value={value}
          onChange={(id) => {
            setValue(id)
            onDirty()
          }}
          languages={languages}
          languageField={null}
          disabled={disabled}
          shared={async (id) => {
            // The server redacts schedule links for users without read access.
            if (
              !hasPermission(
                access.permissions,
                "telegram-market-analysis-schedule:read"
              )
            )
              return true
            const { getTemplate } = await import("@/app/api/telegram/templates")
            const result = await getTemplate(access.accountId, id)
            if ("errorCode" in result) throw new Error(result.errorCode)
            return result.data.schedules.some(
              (item) => item.id !== schedule?.id
            )
          }}
          onRefreshApplied={reload}
          renderEditor={access.renderEditor}
          renderForm={({ suspended, fields }) =>
            form(
              suspended,
              allowed ||
                value !== null ||
                schedule?.templateId != null ||
                schedule?.effectiveOutputLanguageIsoCode === null
                ? fields
                : null
            )
          }
        />
      )
    },
  }
}
