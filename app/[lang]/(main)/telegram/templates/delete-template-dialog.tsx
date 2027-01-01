"use client"

import { useEffect, useState, type RefObject } from "react"
import { Trash2 } from "lucide-react"
import {
  inspectDeletion,
  deleteTemplate,
  getAppliedTemplates,
} from "@/app/api/telegram/templates"
import type {
  AppliedTemplate,
  DeletionImpact,
  Replacement,
  TemplateSummary,
} from "@/app/lib/telegram/templates"
import { useLocalization } from "@/app/lib/i18n/provider"
import { formatNumber } from "@/app/lib/i18n/format"
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"

type Props = {
  accountId: number
  template: Pick<TemplateSummary, "id" | "name">
  canUse: boolean
  opener: RefObject<HTMLElement | null>
  onClose: () => void
  onRefresh: () => void
  onAccessLost: () => void
}

function lostAccess(code: string) {
  return [
    "ACCOUNT_CHANGED",
    "UNAUTHORIZED",
    "USER_PROVISIONING_REJECTED",
  ].includes(code)
}

export function DeleteTemplateDialog({
  accountId,
  template,
  canUse,
  opener,
  onClose,
  onRefresh,
  onAccessLost,
}: Props) {
  const { dictionary, locale } = useLocalization()
  const t = dictionary.telegramTemplates
  const d = t.deletion
  const { id } = template
  const [impact, setImpact] = useState<DeletionImpact>()
  const [choice, setChoice] = useState<Replacement>()
  const [version, retry] = useState(0)
  const [options, setOptions] = useState<AppliedTemplate[] | null>()
  const [failure, setFailure] = useState<string>()
  const [checking, setChecking] = useState(true)
  const [saving, setSaving] = useState(false)
  const linked = !!impact?.scheduleCount
  useEffect(() => {
    let live = true
    inspectDeletion(accountId, id, choice)
      .then((result) => {
        if (!live) return
        if ("data" in result) setImpact(result.data)
        else setFailure(result.errorCode)
      })
      .catch(() => {
        if (live) setFailure("REQUEST_FAILED")
      })
      .finally(() => {
        if (live) setChecking(false)
      })
    return () => {
      live = false
    }
  }, [accountId, id, choice, version])

  useEffect(() => {
    if (!linked || !canUse) return
    let live = true
    getAppliedTemplates(accountId)
      .then((result) => {
        if (!live) return
        if ("data" in result)
          setOptions(result.data.filter((item) => item.id !== id))
        else if (lostAccess(result.errorCode)) setFailure(result.errorCode)
        else setOptions(result.errorCode === "FORBIDDEN" ? [] : null)
      })
      .catch(() => {
        if (live) setOptions(null)
      })
    return () => {
      live = false
    }
  }, [accountId, id, linked, canUse, version])

  const accessLost = !!failure && lostAccess(failure)
  useEffect(() => {
    if (accessLost) onAccessLost()
  }, [accessLost, onAccessLost])
  if (accessLost) return null

  const available =
    choice === "SIGNAPSE" ||
    (canUse && options?.some((item) => item.id === choice))
  const ready =
    !checking &&
    !saving &&
    !failure &&
    impact?.confirmation &&
    (!linked || available)
  async function confirm() {
    if (!ready || !impact?.confirmation) return
    setSaving(true)
    try {
      const result = await deleteTemplate(
        accountId,
        id,
        impact.confirmation,
        choice
      )
      if ("data" in result) {
        onRefresh()
        return
      }
      setFailure(result.uncertain ? "UNCERTAIN" : result.errorCode)
    } catch {
      setFailure("UNCERTAIN")
    }
    setSaving(false)
  }
  function reset() {
    setFailure(undefined)
    setImpact(undefined)
    // Keep a transient read failure from discarding an explicit selection.
    setOptions(undefined)
    if (failure !== "REQUEST_FAILED") setChoice(undefined)
    setChecking(true)
    retry((v) => v + 1)
  }
  const uncertain = failure === "UNCERTAIN"
  const close = uncertain ? onRefresh : onClose
  const name = (impact ? impact.name : template.name)?.trim() || t.untitled
  const language = (code: string) =>
    code.toLowerCase() === "en"
      ? t.en
      : code.toLowerCase() === "vi"
        ? t.vi
        : code
  const changes = new Set<string>()
  if (available && !checking && !failure && impact) {
    for (const row of impact.schedules) {
      if (
        row.nextLanguage &&
        row.currentLanguage.toLowerCase() !== row.nextLanguage.toLowerCase()
      )
        changes.add(
          t.language +
            " · " +
            language(row.currentLanguage) +
            " → " +
            language(row.nextLanguage)
        )
      if (
        row.nextIncludeChart !== null &&
        row.currentIncludeChart !== row.nextIncludeChart
      )
        changes.add(
          d.image +
            " · " +
            (row.currentIncludeChart ? d.on : d.off) +
            " → " +
            (row.nextIncludeChart ? d.on : d.off)
        )
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !saving) close()
      }}
    >
      <DialogContent
        finalFocus={opener}
        showCloseButton={!saving}
        closeLabel={d.cancel}
        className="max-h-[90dvh] grid-cols-[minmax(0,1fr)] overflow-y-auto wrap-anywhere sm:max-w-[30rem]"
      >
        <DialogTitle className="pr-9">
          {d.title.replace("{name}", () => name)}
        </DialogTitle>
        {failure ? (
          <div role="alert" className="grid justify-items-start gap-3">
            <DialogDescription>
              {uncertain
                ? d.uncertain
                : failure === "TEMPLATE_IMPACT_CHANGED"
                  ? d.changed
                  : ["FORBIDDEN", "ACTION_FORBIDDEN"].includes(failure)
                    ? d.denied
                    : d.failed}
            </DialogDescription>
            <Button variant="outline" onClick={uncertain ? onRefresh : reset}>
              {uncertain ? t.reload : t.retry}
            </Button>
          </div>
        ) : (
          impact &&
          (linked ? (
            <>
              <DialogDescription className="font-medium text-foreground">
                {formatNumber(impact.scheduleCount, locale)}{" "}
                {impact.scheduleCount === 1 ? t.schedule : t.plural} ·{" "}
                {formatNumber(impact.workspaceCount, locale)}{" "}
                {impact.workspaceCount === 1 ? d.workspace : d.workspaces}
              </DialogDescription>
              <ul className="grid max-h-[30dvh] gap-3 overflow-y-auto">
                {impact.schedules.map((row) => (
                  <li
                    key={row.id}
                    className="flex flex-wrap items-center gap-x-2 gap-y-1"
                  >
                    <span className="mr-auto font-medium">{row.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {row.workspaceName}
                    </span>
                    {row.status === "DISABLED" && (
                      <Badge variant="secondary">{d.inactive}</Badge>
                    )}
                  </li>
                ))}
              </ul>
              <label className="grid gap-2 text-xs text-muted-foreground">
                {d.replacement}
                <select
                  className="h-8 w-full min-w-0 rounded-lg border border-input bg-background px-2 text-sm text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                  value={available ? choice : ""}
                  disabled={saving}
                  onChange={(event) => {
                    const value = event.target.value
                    setChecking(true)
                    setChoice(value === "SIGNAPSE" ? value : Number(value))
                  }}
                >
                  <option disabled value="">
                    {d.choose}
                  </option>
                  <option value="SIGNAPSE">{d.standard}</option>
                  {canUse &&
                    options?.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                </select>
              </label>
              {canUse && options === null && (
                <div role="alert">
                  {t.error}{" "}
                  <Button variant="outline" disabled={saving} onClick={reset}>
                    {t.retry}
                  </Button>
                </div>
              )}
              {choice === "SIGNAPSE" && (
                <p className="text-xs text-muted-foreground">{d.fallback}</p>
              )}
              {changes.size > 0 && (
                <div
                  role="alert"
                  className="rounded-lg bg-(--badge-warning-bg) p-3 text-(color:--badge-warning-fg)"
                >
                  {[...changes].map((text) => (
                    <p key={text}>{text}</p>
                  ))}
                </div>
              )}
              <p className="text-xs text-muted-foreground">{d.preserved}</p>
            </>
          ) : (
            <DialogDescription>{d.unused}</DialogDescription>
          ))
        )}
        {checking && !failure && <p role="status">{d.checking}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={close}>
            {d.cancel}
          </Button>
          {!failure && (
            <Button variant="destructive" disabled={!ready} onClick={confirm}>
              <Trash2 data-icon="inline-start" />
              {linked ? d.confirm : t.remove}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
