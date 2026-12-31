"use client"

import { useState, type ReactNode } from "react"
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
} from "@/app/lib/telegram/templates"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { TelegramDraftSession } from "./draft-session"

type Props = {
  accountId: number
  initial: TemplateDetail
  mode: "edit" | "preview" | "schedules"
  canUpdate: boolean
  canCreate: boolean
  onClose: () => void
  onAccessLost?: () => void
  onCopy: (detail: TemplateDetail) => void
  renderEditor?: (editor: {
    value: TemplateContent
    onChange: (next: TemplateContent) => void
    readOnly: boolean
    isDraftSaved: boolean
  }) => ReactNode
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
    dictionary: { telegramDraft: t },
  } = useLocalization()
  const blocks = configuration?.blocks
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4">
      <h3 className="text-sm font-medium">{t.blocks}</h3>
      <div className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap">
        {Array.isArray(blocks) && blocks.length
          ? blocks.map((block, i) => {
              if (block && typeof block === "object" && !Array.isArray(block)) {
                if (block.type === "TEXT" && typeof block.text === "string")
                  return block.text
                if (block.type === "DATA" && typeof block.field === "string")
                  return (
                    <span key={i} className="rounded bg-muted px-1">
                      {t.data} · {block.field}
                    </span>
                  )
                if (
                  block.type === "AI" &&
                  typeof block.instruction === "string"
                )
                  return (
                    <p
                      key={i}
                      className="mt-3 border-l-2 pl-3 text-muted-foreground"
                    >
                      {t.ai} · {block.instruction}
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
  renderEditor,
}: Props) {
  const { dictionary } = useLocalization()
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
          const { value, onChange, readOnly, unsaved } = editor
          return (
            <>
              <div className="flex flex-wrap gap-2">
                {back(unsaved)}
                {created && canCreate && (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!unsaved || window.confirm(t.unsaved)) onCopy(created)
                    }}
                  >
                    {t.openCopy}
                  </Button>
                )}
              </div>
              <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_14rem]">
                <Label className="grid gap-2">
                  {t.name}
                  <Input
                    readOnly={readOnly}
                    placeholder={t.nameHint}
                    value={value.name ?? ""}
                    onChange={(e) =>
                      onChange({ ...value, name: e.target.value || null })
                    }
                  />
                </Label>
                <Label className="grid gap-2">
                  {t.language}
                  <Input
                    readOnly={readOnly}
                    placeholder={t.languageHint}
                    value={value.language ?? ""}
                    onChange={(e) =>
                      onChange({ ...value, language: e.target.value || null })
                    }
                  />
                </Label>
              </div>
              {renderEditor ? (
                renderEditor(editor)
              ) : (
                <ContentPreview configuration={value.configuration} />
              )}
            </>
          )
        }}
      </TelegramDraftSession>
    </section>
  )
}
