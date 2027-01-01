"use client"

import { useEffect, useRef, useState } from "react"
import {
  getTemplate,
  duplicateTemplate,
  createTemplate,
} from "@/app/api/telegram/templates"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { TemplateDetail } from "@/app/lib/telegram/templates"
import { getTelegramTemplateAccess } from "@/app/lib/telegram/permissions"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import {
  TemplateDraftWorkspace,
  type EditorCatalog,
} from "./templates/draft-workspace"
import { loadEditorCatalog } from "./templates/editor/load-catalog"
import type { ScheduleOwner } from "./schedule-access"
import type { ScheduleTemplateJourneyProps } from "./schedule-template-fields"

type Props = ScheduleOwner &
  Parameters<ScheduleTemplateJourneyProps["renderEditor"]>[0]

export default function ScheduleTemplateEditor({
  accountId,
  permissions,
  source,
  onBack,
  onApplied,
  onOpenCopy,
  canApply,
  readOnly,
}: Props) {
  const {
    dictionary: { telegramTemplates: t, telegramScheduleTemplate: s },
  } = useLocalization()
  const [initial, setInitial] = useState<TemplateDetail>()
  const [catalog, setCatalog] = useState<EditorCatalog>({
    variables: null,
    languages: null,
  })
  const [error, setError] = useState(false)
  const [denied, setDenied] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [reload, setReload] = useState(0)
  const access = getTelegramTemplateAccess(permissions)
  const operation = useRef<ReturnType<typeof getTemplate> | null>(null)
  // One operation per explicit editor opening, including StrictMode replays.
  // An uncertain create or copy must never be retried automatically.
  useEffect(() => {
    let active = true
    const result = (operation.current ??=
      source.kind === "blank"
        ? createTemplate(accountId)
        : source.kind === "copy"
          ? duplicateTemplate(accountId, source.templateId, false)
          : getTemplate(accountId, source.templateId))
    result
      .then((res) => {
        if (!active) return
        if ("data" in res) setInitial(res.data)
        else setError(true)
      })
      .catch(() => {
        if (active) setError(true)
      })
    return () => {
      active = false
    }
  }, [accountId, source, attempt])
  useEffect(() => {
    let active = true
    loadEditorCatalog(accountId)
      .then((result) => {
        if (active) setCatalog(result)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [accountId, reload])
  return (
    <Dialog open>
      <DialogContent
        showCloseButton={false}
        className="max-h-[96dvh] w-[96vw] max-w-none overflow-y-auto sm:max-w-none"
      >
        <DialogTitle className="sr-only">{s.label}</DialogTitle>
        <DialogDescription className="sr-only">{t.title}</DialogDescription>
        {!canApply && <p role="alert">{s.applyUnavailable}</p>}
        {denied || error ? (
          <div className="grid justify-items-start gap-3">
            <p role="alert">{denied ? t.denied : t.openFailed}</p>
            {!denied && source.kind === "original" && (
              <Button
                type="button"
                onClick={() => {
                  operation.current = null
                  setError(false)
                  setAttempt((n) => n + 1)
                }}
              >
                {t.retry}
              </Button>
            )}
            <Button type="button" onClick={() => onBack(false)}>
              {s.back}
            </Button>
          </div>
        ) : initial ? (
          <TemplateDraftWorkspace
            mode="edit"
            accountId={accountId}
            initial={initial}
            catalog={catalog}
            canCreate={access.create && !!onOpenCopy}
            canUpdate={!readOnly}
            canApply={canApply}
            onClose={() => onBack(false)}
            onAccessLost={() => setDenied(true)}
            onCopy={(copy) => onOpenCopy?.(copy.id)}
            onReturnToSchedule={onApplied}
            onReloadCatalog={() => setReload((n) => n + 1)}
          />
        ) : (
          <div>
            <p role="status">{t.loading}</p>
            <Button type="button" onClick={() => onBack(false)}>
              {s.back}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
