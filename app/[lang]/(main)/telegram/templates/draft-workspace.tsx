"use client"

import { useMemo, useState } from "react"
import { ArrowLeft } from "lucide-react"
import {
  copyContent,
  discardDraft,
  getTemplate,
  saveDraft,
} from "@/app/api/telegram/templates"
import { useLocalization } from "@/app/lib/i18n/provider"
import type {
  TemplateContent,
  TemplateDetail,
  TemplateVariable,
} from "@/app/lib/telegram/templates"
import { Button } from "@/components/ui/button"
import { TemplateAuthoring } from "./editor/template-authoring"
import { variableOptions } from "./editor/contract-labels"
import { reviewTemplate } from "./editor/review-template"
import { editorValue, editContent, fixedLength } from "./editor/editor-content"
import { variableFor } from "./editor/composer"
import { TelegramDraftSession } from "./draft-session"

export type EditorCatalog = {
  variables: TemplateVariable[] | null
  languages: { key: string; label: string }[] | null
}
type Props = {
  catalog: EditorCatalog
  onReloadCatalog: () => void
  onCreateSchedule?: (id: number) => void
  onReturnToSchedule?: (id: number) => void
  accountId: number
  initial: TemplateDetail
  mode: "edit" | "preview" | "schedules"
  canUpdate: boolean
  canCreate: boolean
  onClose: () => void
  onAccessLost?: () => void
  onCopy: (detail: TemplateDetail) => void
}

// PostgreSQL JSONB can reorder object keys. Block array order is significant.
function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false
  if (Array.isArray(a) || Array.isArray(b))
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameContent(item, b[i]))
    )
  const entries = Object.entries(a)
  return (
    entries.length === Object.keys(b).length &&
    entries.every(
      ([key, value]) =>
        Object.hasOwn(b, key) &&
        sameContent(value, (b as Record<string, unknown>)[key])
    )
  )
}
function snapshot(detail: TemplateDetail) {
  return { value: detail.content, revision: detail.revision }
}

function ContentPreview({
  configuration,
}: Pick<TemplateContent, "configuration">) {
  const {
    dictionary: { telegramDraft: t, telegramCatalog },
  } = useLocalization()
  const blocks = configuration?.blocks
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4">
      <h3 className="text-sm font-medium">{t.blocks}</h3>
      <div className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">
        {Array.isArray(blocks) && blocks.length
          ? blocks.map((block, i) => {
              if (block && typeof block === "object" && !Array.isArray(block)) {
                const variable = variableFor(block.field)
                if (block.type === "TEXT" && typeof block.text === "string")
                  return block.text
                if (block.type === "DATA" && typeof block.field === "string")
                  return (
                    <span key={i} className="rounded bg-muted px-1">
                      {t.data} ·{" "}
                      {variable ? telegramCatalog.names[variable] : t.unknown}
                    </span>
                  )
                if (
                  block.type === "AI" &&
                  (typeof block.instruction === "string" || variable)
                )
                  return (
                    <p
                      key={i}
                      className="mt-3 border-l-2 pl-3 text-muted-foreground"
                    >
                      {t.ai} ·{" "}
                      {variable
                        ? telegramCatalog.names[variable]
                        : String(block.instruction)}
                    </p>
                  )
              }
              return <span key={i}>{t.unknown}</span>
            })
          : blocks != null && !Array.isArray(blocks)
            ? t.unknown
            : t.noBlocks}
      </div>
    </section>
  )
}

export function TemplateDraftWorkspace(props: Props) {
  return (
    <Workspace
      key={[props.accountId, props.initial.id, props.mode].join("-")}
      {...props}
    />
  )
}
function Workspace({
  accountId,
  initial,
  mode,
  canUpdate,
  canCreate,
  onClose,
  onAccessLost,
  onCopy,
  catalog,
  onReloadCatalog,
  onReturnToSchedule,
  onCreateSchedule,
}: Props) {
  const { dictionary, formatMessage, formatNumber } = useLocalization()
  const options = useMemo(
    () => variableOptions(catalog.variables ?? [], dictionary),
    [catalog.variables, dictionary]
  )
  const [scheduleCount, setScheduleCount] = useState(initial.schedules.length)
  const { telegramDraft: t, telegramTemplates: library } = dictionary
  const [created, setCreated] = useState<TemplateDetail | null>(null)
  const [status, setStatus] = useState(initial.status)
  const [denied, setDenied] = useState(false)
  function checkAccess(errorCode: string) {
    if (
      ["ACCOUNT_CHANGED", "UNAUTHORIZED", "FORBIDDEN", "NOT_FOUND"].includes(
        errorCode
      )
    ) {
      setDenied(true)
      if (errorCode !== "NOT_FOUND") onAccessLost?.()
    }
  }
  const id = initial.id
  const editable = mode === "edit" && canUpdate
  function back(unsaved: boolean) {
    return (
      <Button
        type="button"
        variant="outline"
        onClick={() => {
          if (!unsaved || window.confirm(t.unsaved)) onClose()
        }}
      >
        <ArrowLeft />
        {library.mine}
      </Button>
    )
  }
  if (denied)
    return (
      <div className="grid justify-items-start gap-3">
        <p role="alert">{t.noAccess}</p>
        {back(false)}
      </div>
    )
  if (mode !== "edit")
    return (
      <section className="grid min-w-0 gap-4 [overflow-wrap:anywhere]">
        <div>{back(false)}</div>
        <h2 className="text-lg font-semibold">
          {initial.content.name || library.untitled}
        </h2>
        {mode === "preview" ? (
          <>
            <p className="text-sm text-muted-foreground">
              {library.preview} · {initial.content.language || library.unset}
            </p>
            <ContentPreview configuration={initial.content.configuration} />
          </>
        ) : (
          <>
            <h3 className="font-medium">{library.schedules}</h3>
            {initial.schedules.length ? (
              <ul className="divide-y rounded-xl border bg-card px-4">
                {initial.schedules.map((schedule) => (
                  <li
                    key={schedule.id}
                    className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                  >
                    <span>{schedule.name}</span>
                    <span className="text-muted-foreground">
                      {t.workspace} #{schedule.workspaceId}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p>{t.noSchedules}</p>
            )}
          </>
        )}
      </section>
    )
  async function latest() {
    const response = await getTemplate(accountId, id)
    if ("errorCode" in response) {
      checkAccess(response.errorCode)
      throw new Error(response.errorCode)
    }
    setStatus(response.data.status)
    setScheduleCount(response.data.schedules.length)
    return snapshot(response.data)
  }
  async function save(value: TemplateContent, revision: number) {
    const response = await saveDraft(accountId, id, revision, value)
    if ("errorCode" in response) {
      checkAccess(response.errorCode)
      if (response.uncertain) throw new Error(response.errorCode)
      return response
    }
    if (!sameContent(value, response.data.content)) {
      // A mismatched acknowledgement needs the same readback as a lost one.
      throw new Error("INVALID_RESPONSE")
    }
    setStatus(response.data.status)
    return { result: response.data.revision }
  }
  async function discard(revision: number) {
    const response = await discardDraft(accountId, id, revision)
    if ("errorCode" in response) {
      checkAccess(response.errorCode)
      if (response.uncertain) throw new Error(response.errorCode)
      return response
    }
    setStatus(response.data.status)
    return { result: snapshot(response.data) }
  }
  async function copy(value: TemplateContent): Promise<void | "uncertain"> {
    setCreated(null)
    const result = await copyContent(accountId, value).catch(() => null)
    if (!result) return "uncertain"
    if ("errorCode" in result) {
      checkAccess(result.errorCode)
      if (result.uncertain) return "uncertain"
      throw new Error(result.errorCode)
    }
    setCreated(result.data)
  }
  return (
    <section className="grid min-w-0 gap-4">
      <TelegramDraftSession<TemplateContent, number>
        embedded
        dictionary={dictionary}
        accountKey={String(accountId)}
        templateKey={String(id)}
        canView
        initial={snapshot(initial)}
        sameContent={sameContent}
        latest={latest}
        save={editable ? save : undefined}
        discard={editable && status !== "DRAFT" ? discard : undefined}
        copy={canCreate ? copy : undefined}
      >
        {(editor) => {
          const { value, revision, unsaved } = editor
          const model = editorValue(value)
          const fixed = fixedLength(model.blocks)
          const missing =
            editable && (!catalog.variables || !catalog.languages?.length)
          const labels = dictionary.telegramEditor
          return (
            <TemplateAuthoring
              variables={catalog.variables ?? []}
              style={
                typeof value.configuration?.style === "string"
                  ? value.configuration.style
                  : ""
              }
              onStyle={(style) =>
                editor.patch((current) => ({
                  ...current,
                  configuration: { ...current.configuration, style },
                }))
              }
              value={model}
              languages={catalog.languages ?? []}
              readOnly={editor.readOnly}
              unsaved={unsaved}
              scheduleCount={scheduleCount}
              onBack={onClose}
              onCopy={editor.onCopy}
              onDiscard={editor.onDiscard}
              onChange={(patch) =>
                editor.patch((current) => editContent(current, patch))
              }
              composer={{ options }}
              saveStatus={
                <>
                  {editor.controls}
                  {created && canCreate && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        if (!unsaved || window.confirm(t.unsaved))
                          onCopy(created)
                      }}
                    >
                      {t.openCopy}
                    </Button>
                  )}
                  {missing && (
                    <div role="alert">
                      {labels.loadError}{" "}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={onReloadCatalog}
                      >
                        {library.retry}
                      </Button>
                    </div>
                  )}
                </>
              }
              preview={{
                controls: (
                  <p className="text-xs text-muted-foreground">
                    {labels.previewHint}
                  </p>
                ),
                body: <ContentPreview configuration={value.configuration} />,
                footer:
                  fixed >= 3200 ? (
                    <p
                      role={fixed > 4000 ? "alert" : "status"}
                      className="text-sm"
                    >
                      {fixed > 4000
                        ? formatMessage(labels.fixedOver, {
                            count: formatNumber(fixed - 4000),
                          })
                        : labels.fixedNear}
                    </p>
                  ) : undefined,
              }}
              apply={{
                saved: editor.isDraftSaved,
                draftKey: [accountId, id, revision].join(":"),
                onLibrary: onClose,
                onReturnToSchedule: onReturnToSchedule
                  ? () => onReturnToSchedule(id)
                  : undefined,
                onCreateSchedule: onCreateSchedule
                  ? () => onCreateSchedule(id)
                  : undefined,
                validate:
                  editable && !missing
                    ? (signal) =>
                        reviewTemplate({
                          signal,
                          accountId,
                          id,
                          revision,
                          dictionary,
                          onConflict: editor.onConflict,
                          onAccessError: checkAccess,
                          onApplied: (next, revision, count) => {
                            editor.onApplied({ value: next, revision })
                            setStatus("APPLIED")
                            setScheduleCount(count)
                          },
                        })
                    : undefined,
              }}
            />
          )
        }}
      </TelegramDraftSession>
    </section>
  )
}
