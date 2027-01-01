"use client"

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react"
import { useRouter, useSearchParams } from "next/navigation"
import {
  copyStarter,
  createTemplate,
  duplicateTemplate,
  getTemplate,
} from "@/app/api/telegram/templates"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { AppLocale } from "@/app/lib/i18n/config"
import type {
  Starter,
  TemplateDetail,
  TemplateResult,
  TemplateSummary,
} from "@/app/lib/telegram/templates"
import { useLocalizedPath } from "@/components/localized-link"
import { Button } from "@/components/ui/button"
import { TemplateDraftWorkspace, type EditorCatalog } from "./draft-workspace"
import { DeleteTemplateDialog } from "./delete-template-dialog"
import { loadEditorCatalog } from "./editor/load-catalog"
import {
  TemplateLibrary,
  type PersonalTemplate,
  type StarterTemplate,
} from "./template-library"

type Props = {
  editorCatalog: EditorCatalog
  accountId: number
  canDelete?: boolean
  canUse?: boolean
  canCreate: boolean
  canUpdate: boolean
  canReadSchedules: boolean
  canCreateSchedule?: boolean
  list: TemplateResult<TemplateSummary[]>
  examples: Record<AppLocale, Pick<Starter, "key" | "illustration">[] | null>
}
type Mode = "edit" | "preview" | "schedules"
type Operation = () => Promise<TemplateResult<TemplateDetail>>

const statuses = {
  DRAFT: "draft",
  APPLIED: "applied",
  UNPUBLISHED_CHANGES: "changed",
} as const
function denied(code: string) {
  return [
    "ACCOUNT_CHANGED",
    "UNAUTHORIZED",
    "FORBIDDEN",
    "USER_PROVISIONING_REJECTED",
  ].includes(code)
}

export function TemplateDashboard({
  editorCatalog,
  accountId,
  canDelete,
  canUse,
  canCreate,
  canUpdate,
  canReadSchedules,
  canCreateSchedule,
  list,
  examples,
}: Props) {
  const { dictionary, locale } = useLocalization()
  const t = dictionary.telegramTemplates
  const router = useRouter()
  const search = useSearchParams()
  const schedules = useLocalizedPath("/telegram")
  const [deleting, setDeleting] = useState<TemplateSummary | null>(null)
  const [workspace, setWorkspace] = useState<{
    detail: TemplateDetail
    mode: Mode
  } | null>(null)
  const [error, setError] = useState<
    "denied" | "uncertain" | "openFailed" | "createFailed" | null
  >(null)
  const [pending, start] = useTransition()
  const [reloaded, setReloaded] = useState<EditorCatalog | null>(null)
  function reloadCatalog() {
    if (pending) return
    start(async () => {
      const result = await loadEditorCatalog(accountId).catch(() => null)
      if (!result) return
      if (result.errorCode && denied(result.errorCode)) setError("denied")
      else setReloaded(result)
    })
  }
  const opener = useRef<HTMLElement | null>(null)
  const workspaceRoot = useRef<HTMLDivElement>(null)
  const libraryRoot = useRef<HTMLDivElement>(null)
  const restoreFocus = useRef(false)
  useLayoutEffect(() => {
    // Focus once when changing views, never after a delayed catalog read.
    if (workspace) {
      workspaceRoot.current?.focus()
    } else if (restoreFocus.current) {
      restoreFocus.current = false
      const target = opener.current
      if (target?.isConnected) target.focus()
      else libraryRoot.current?.focus()
    }
  }, [workspace])
  function refresh() {
    setError(null)
    start(() => router.refresh())
  }
  function open(mode: Mode, operation: Operation, creating = false) {
    if (pending) return
    start(async () => {
      try {
        const result = await operation()
        if ("data" in result) {
          setError(null)
          setWorkspace({ detail: result.data, mode })
        } else if (denied(result.errorCode)) {
          setError("denied")
        } else {
          setError(
            creating
              ? result.uncertain
                ? "uncertain"
                : "createFailed"
              : "openFailed"
          )
        }
      } catch {
        setError(creating ? "uncertain" : "openFailed")
      }
    })
  }
  const runTemplate = search.get("runTemplate")
  const openRunTemplate = useEffectEvent(() => {
    const url = new URL(window.location.href)
    if (!runTemplate || url.searchParams.get("runTemplate") !== runTemplate)
      return
    url.searchParams.delete("runTemplate")
    window.history.replaceState(window.history.state, "", url)
    const item =
      "data" in list && list.data.find((row) => String(row.id) === runTemplate)
    open(canUpdate ? "edit" : "preview", () =>
      item
        ? getTemplate(accountId, item.id)
        : Promise.resolve({ errorCode: "NOT_FOUND" })
    )
  })
  useEffect(() => {
    if (runTemplate && "data" in list) openRunTemplate()
  }, [runTemplate, list])

  if (error === "denied" || ("errorCode" in list && denied(list.errorCode)))
    return (
      <TemplateLibrary locale={locale} dictionary={dictionary} access={null} />
    )
  if ("errorCode" in list && !workspace)
    return (
      <TemplateLibrary
        locale={locale}
        dictionary={dictionary}
        access={{ retry: refresh }}
      />
    )
  const rows = ("data" in list ? list.data : []).map(
    (item): PersonalTemplate => {
      const detail = () => getTemplate(accountId, item.id)
      const label = item.language?.trim() ?? ""
      const key = label.toLowerCase()
      return {
        key: String(item.id),
        name: item.name,
        language: key
          ? {
              key,
              label: key === "vi" || key === "en" ? t[key] : label,
            }
          : null,
        status: statuses[item.status],
        updatedAt: new Date(item.lastModifiedDate),
        schedules: canReadSchedules ? item.scheduleCount : 0,
        requestDelete: canDelete ? () => setDeleting(item) : undefined,
        edit: canUpdate ? () => open("edit", detail) : undefined,
        preview: () => open("preview", detail),
        showSchedules:
          canReadSchedules && item.scheduleCount > 0
            ? () => open("schedules", detail)
            : undefined,
        duplicate: canCreate
          ? (source) =>
              open(
                "edit",
                () => duplicateTemplate(accountId, item.id, source === "draft"),
                true
              )
          : undefined,
      }
    }
  )
  const starters = new Map<Starter["key"], StarterTemplate["examples"]>()
  for (const lang of ["vi", "en"] as const) {
    for (const { key, illustration } of examples[lang] ?? []) {
      const variants = starters.get(key) ?? {}
      const [title, ...lines] = illustration.split(/\r?\n/)
      variants[lang] = { title, body: lines.join("\n") }
      starters.set(key, variants)
    }
  }
  return (
    <>
      {deleting && canDelete && (
        <DeleteTemplateDialog
          key={deleting.id}
          template={deleting}
          accountId={accountId}
          canUse={!!canUse}
          opener={opener}
          onClose={() => setDeleting(null)}
          onRefresh={() => {
            setDeleting(null)
            refresh()
          }}
          onAccessLost={() => {
            setDeleting(null)
            setError("denied")
          }}
        />
      )}
      {workspace && (
        <div
          ref={workspaceRoot}
          tabIndex={-1}
          aria-label={t.name}
          role="region"
        >
          <TemplateDraftWorkspace
            catalog={reloaded ?? editorCatalog}
            onReloadCatalog={reloadCatalog}
            accountId={accountId}
            initial={workspace.detail}
            mode={workspace.mode}
            canUpdate={canUpdate}
            canCreate={canCreate}
            onAccessLost={() => setError("denied")}
            onClose={() => {
              restoreFocus.current = true
              start(() => {
                setWorkspace(null)
                setReloaded(null)
                router.refresh()
              })
            }}
            onCopy={(detail) => setWorkspace({ detail, mode: "edit" })}
            onCreateSchedule={
              canCreateSchedule
                ? (id) =>
                    router.push(
                      schedules +
                        "?scheduleTemplate=" +
                        accountId +
                        "." +
                        id +
                        "#telegram-schedule-heading"
                    )
                : undefined
            }
          />
        </div>
      )}
      {error && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 text-sm"
          role="alert"
        >
          {t[error]}
          <Button variant="outline" onClick={refresh}>
            {t.reload}
          </Button>
        </div>
      )}
      {pending && (
        <p role="status" className="text-sm text-muted-foreground">
          {t.loading}
        </p>
      )}
      <div
        hidden={!!workspace}
        ref={libraryRoot}
        tabIndex={-1}
        onFocusCapture={(event) => {
          if (event.currentTarget.contains(event.target))
            opener.current = event.target
        }}
        inert={pending}
        aria-busy={pending}
      >
        <TemplateLibrary
          locale={locale}
          dictionary={dictionary}
          access={{
            accountKey: String(accountId),
            search: search.toString(),
            rows,
            starters: [...starters].map(([key, variants]): StarterTemplate => ({
              key,
              name: t.starterNames[key],
              examples: variants,
              copy: canCreate
                ? (language) =>
                    open(
                      "edit",
                      () =>
                        copyStarter(
                          accountId,
                          key,
                          language === "vi" ? "VI" : "EN"
                        ),
                      true
                    )
                : undefined,
            })),
            createBlank: canCreate
              ? () => open("edit", () => createTemplate(accountId), true)
              : undefined,
            openSchedules: canReadSchedules
              ? () => router.push(schedules + "#telegram-schedule-heading")
              : undefined,
            retryStarters: !examples.vi || !examples.en ? refresh : undefined,
          }}
        />
      </div>
    </>
  )
}
