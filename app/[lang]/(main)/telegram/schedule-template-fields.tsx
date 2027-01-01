"use client"

import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Pencil, Plus } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { LanguageResponse } from "@/app/lib/languages/definitions"
import { getTelegramTemplateAccess } from "@/app/lib/telegram/permissions"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "@/components/ui/field"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { ScheduleEditorJourney } from "./templates/editor/schedule-journey"
import {
  scheduleTemplateSelection,
  type ScheduleTemplateContext,
  type ScheduleTemplateSelection,
} from "./schedule-template-model"

type Journey = ComponentProps<typeof ScheduleEditorJourney>
type Form = Parameters<Journey["renderForm"]>[0]
type Session = Parameters<Journey["renderEditor"]>[0]

export type ScheduleTemplateJourneyProps = {
  context: ScheduleTemplateContext
  workspaceId: number
  instanceKey: string
  value: number | null
  onChange: (id: number | null) => void
  languages: readonly LanguageResponse[]
  languageField: ReactNode
  disabled?: boolean
  error?: string
  shared: (id: number) => boolean | Promise<boolean>
  onRefreshApplied: () => void
  renderEditor: (
    editor: Omit<Session, "onBack"> & {
      readOnly: boolean
      canApply: boolean
      onBack: (unsaved: boolean) => void
    }
  ) => ReactNode
  renderForm: (form: {
    suspended: boolean
    fields: ReactNode
    selection: ScheduleTemplateSelection
  }) => ReactNode
}

type FieldProps = Pick<
  ScheduleTemplateJourneyProps,
  | "value"
  | "onChange"
  | "languages"
  | "languageField"
  | "disabled"
  | "error"
  | "shared"
  | "onRefreshApplied"
> &
  Form & { selection: ScheduleTemplateSelection }

export function ScheduleTemplateFields({
  selection,
  value,
  onChange,
  languages,
  languageField,
  disabled,
  error,
  shared,
  onRefreshApplied,
  openEditor,
  suspended,
}: FieldProps) {
  const { dictionary, formatMessage } = useLocalization()
  const t = dictionary.telegramScheduleTemplate
  const {
    choices,
    selected,
    canWrite,
    canCreate,
    canUpdate,
    state,
    effectiveLanguage,
  } = selection
  const id = useId()
  const [checking, setChecking] = useState(false)
  const [failed, setFailed] = useState<number | null>(null)
  const locked = disabled || !canWrite || suspended
  const check = useRef<AbortController | null>(null)
  useLayoutEffect(
    () => () => {
      check.current?.abort()
    },
    [selected?.id, canUpdate, locked]
  )
  async function edit(id: number) {
    const request = new AbortController()
    check.current?.abort()
    check.current = request
    setChecking(true)
    setFailed(null)
    try {
      const usedElsewhere = await shared(id)
      if (!request.signal.aborted)
        openEditor({ templateId: id, shared: usedElsewhere })
    } catch {
      if (!request.signal.aborted) setFailed(id)
    } finally {
      if (check.current === request) setChecking(false)
    }
  }
  const unavailable = value !== null && !selected
  const missing = unavailable && state === "ready"
  const problem =
    error ||
    (missing
      ? t.missing
      : unavailable && state === "denied"
        ? t.lostAccess
        : undefined)
  const items = [
    { value: "signapse", label: t.signapse },
    ...choices.map((item) => ({ value: String(item.id), label: item.name })),
  ]
  if (unavailable)
    items.push({
      value: String(value),
      label:
        selection.savedName ||
        (state === "loading" ? t.loading : t.unavailable),
    })
  const iso = effectiveLanguage?.toLowerCase()
  const language =
    iso &&
    (languages.find((item) => item.isoCode?.toLowerCase() === iso)?.name ||
      (iso === "vi" || iso === "en"
        ? dictionary.telegramTemplates[iso]
        : effectiveLanguage))
  const trigger = useRef<HTMLButtonElement>(null)
  const createTrigger = useRef<HTMLButtonElement>(null)
  const origin = useRef<HTMLButtonElement | null>(null)
  const wasSuspended = useRef(false)
  useLayoutEffect(() => {
    if (wasSuspended.current && !suspended) {
      if (origin.current?.isConnected && !origin.current.disabled)
        origin.current.focus()
      else trigger.current?.focus()
    }
    wasSuspended.current = suspended
  }, [suspended])
  return (
    <>
      <Field data-invalid={!!problem}>
        <FieldLabel htmlFor={id}>{t.label}</FieldLabel>
        <Select
          items={items}
          disabled={locked}
          value={value === null ? "signapse" : String(value)}
          onValueChange={(next) => {
            if (locked || !next) return
            if (next === "signapse") onChange(null)
            else if (choices.some((item) => String(item.id) === next))
              onChange(Number(next))
          }}
        >
          <SelectTrigger
            ref={trigger}
            id={id}
            className="w-full min-w-0"
            aria-invalid={!!problem}
            aria-describedby={problem ? id + "-error" : undefined}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem
                key={item.value}
                value={item.value}
                disabled={unavailable && item.value === String(value)}
              >
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {(canCreate || (selected && canUpdate)) && (
          <div className="flex flex-wrap gap-1">
            {canCreate && (
              <Dialog>
                <DialogTrigger
                  ref={createTrigger}
                  disabled={locked}
                  render={<Button type="button" variant="ghost" />}
                >
                  <Plus />
                  {t.create}
                </DialogTrigger>
                <DialogContent showCloseButton={false}>
                  <DialogHeader>
                    <DialogTitle>{t.create}</DialogTitle>
                    <DialogDescription>{t.createHelp}</DialogDescription>
                  </DialogHeader>
                  <DialogFooter>
                    <DialogClose
                      render={<Button type="button" variant="outline" />}
                    >
                      {dictionary.telegramEditor.cancel}
                    </DialogClose>
                    <DialogClose
                      disabled={locked}
                      render={<Button type="button" />}
                      onClick={() => {
                        origin.current = createTrigger.current
                        openEditor(null)
                      }}
                    >
                      {t.confirmCreate}
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            )}
            {selected && canUpdate && (
              <Button
                type="button"
                variant="ghost"
                disabled={locked || checking}
                onClick={(event) => {
                  origin.current = event.currentTarget
                  void edit(selected.id)
                }}
              >
                <Pencil />
                {t.edit}
              </Button>
            )}
          </div>
        )}
        {failed !== null && failed === selected?.id && (
          <FieldDescription role="alert">{t.unavailable}</FieldDescription>
        )}
        {(checking ||
          (state === "loading" && (!unavailable || selection.savedName))) && (
          <FieldDescription role="status">{t.loading}</FieldDescription>
        )}
        {state === "error" && (
          <FieldDescription role="alert">{t.error}</FieldDescription>
        )}
        <FieldError id={id + "-error"}>{problem}</FieldError>
        {(missing || state === "error") && (
          <Button
            type="button"
            className="self-start"
            variant="outline"
            disabled={locked}
            onClick={onRefreshApplied}
          >
            {t.retry}
          </Button>
        )}
        {value !== null && language && (
          <FieldDescription role="status">
            {formatMessage(t.fromTemplate, { language })}
          </FieldDescription>
        )}
      </Field>
      {value === null && languageField}
    </>
  )
}

// Completion handlers may outlive their render. Each period of access gets
// its own guard so restoring permission never revives an old callback.
function createGrant() {
  let active = false
  return {
    valid: () => active,
    activate: () => {
      active = true
      return () => {
        active = false
      }
    },
  }
}

function ActiveEditor({
  editor,
  context,
  canApply,
  renderEditor,
}: Pick<ScheduleTemplateJourneyProps, "context" | "renderEditor"> & {
  editor: Session
  canApply: boolean
}) {
  const {
    dictionary: { telegramScheduleTemplate: t, telegramDraft: d },
  } = useLocalization()
  const access = getTelegramTemplateAccess(context.permissions)
  const [revoked, setRevoked] = useState(false)
  // Once the editor has been removed for privacy, a later permission grant
  // must not repeat a create or copy operation for this same journey.
  if (!access.read && !revoked) setRevoked(true)
  const allowed = canApply && access.read && !revoked
  const grant = useMemo(() => (allowed ? createGrant() : null), [allowed])
  useLayoutEffect(() => grant?.activate(), [grant])
  if (!access.read || revoked)
    return (
      <div className="grid justify-items-start gap-2">
        <p role="alert">{t.unavailable}</p>
        <Button type="button" onClick={editor.onBack}>
          {t.back}
        </Button>
      </div>
    )
  return (
    <>
      {!allowed && <p role="alert">{t.applyUnavailable}</p>}
      {renderEditor({
        source: editor.source,
        readOnly: !access.update,
        canApply: allowed,
        onBack: (unsaved) => {
          if (!unsaved || window.confirm(d.unsaved)) editor.onBack()
        },
        onApplied: (id) => {
          if (grant?.valid()) editor.onApplied(id)
        },
        onOpenCopy:
          allowed && editor.onOpenCopy
            ? (id) => {
                if (grant?.valid()) editor.onOpenCopy?.(id)
              }
            : undefined,
      })}
    </>
  )
}

// The dialog owner keeps all field values mounted. Suspend only presentation
// during editing, never run the dialog's discard, reset or submit handlers.
export function ScheduleTemplateJourney(props: ScheduleTemplateJourneyProps) {
  const {
    context,
    workspaceId,
    instanceKey,
    renderForm,
    renderEditor,
    value,
    onChange,
    onRefreshApplied,
  } = props
  const selection = scheduleTemplateSelection(context, value)
  const { canCreate, canUpdate } = selection
  const current = useRef(props)
  useLayoutEffect(() => {
    current.current = props
  }, [props])
  return (
    <ScheduleEditorJourney
      formKey={JSON.stringify([context.accountId, workspaceId, instanceKey])}
      canCreate={canCreate && !props.disabled}
      canUpdate={canUpdate && !props.disabled}
      selectApplied={(id) => {
        const active = current.current
        const access = scheduleTemplateSelection(active.context, active.value)
        if (active.disabled || !access.canUpdate) return
        active.onChange(id)
        active.onRefreshApplied()
      }}
      renderForm={(form) =>
        renderForm({
          suspended: form.suspended,
          selection,
          fields: (
            <ScheduleTemplateFields
              {...form}
              selection={selection}
              value={value}
              onChange={onChange}
              languageField={props.languageField}
              languages={props.languages}
              error={props.error}
              disabled={props.disabled}
              shared={props.shared}
              onRefreshApplied={onRefreshApplied}
            />
          ),
        })
      }
      renderEditor={(editor) => {
        const allowed =
          editor.source.kind === "original" ? canUpdate : canCreate
        return (
          <ActiveEditor
            editor={editor}
            context={context}
            canApply={allowed && !props.disabled}
            renderEditor={renderEditor}
          />
        )
      }}
    />
  )
}
