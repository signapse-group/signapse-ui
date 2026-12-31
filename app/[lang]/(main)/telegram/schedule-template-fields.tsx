"use client"

import {
  useId,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react"
import { Pencil, Plus } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import type { LanguageResponse } from "@/app/lib/languages/definitions"
import { Button } from "@/components/ui/button"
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
  shared: (id: number) => boolean
  onRefreshApplied: () => void
  renderEditor: Journey["renderEditor"]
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
  const locked = disabled || !canWrite || suspended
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
      label: selection.savedName || t.unavailable,
    })
  const iso = effectiveLanguage?.toLowerCase()
  const language =
    iso &&
    (languages.find((item) => item.isoCode?.toLowerCase() === iso)?.name ||
      (iso === "vi" || iso === "en"
        ? dictionary.telegramTemplates[iso]
        : effectiveLanguage))
  const trigger = useRef<HTMLButtonElement>(null)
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
              <Button
                type="button"
                variant="ghost"
                disabled={locked}
                onClick={(event) => {
                  origin.current = event.currentTarget
                  openEditor(null)
                }}
              >
                <Plus />
                {t.create}
              </Button>
            )}
            {selected && canUpdate && (
              <Button
                type="button"
                variant="ghost"
                disabled={locked}
                onClick={(event) => {
                  origin.current = event.currentTarget
                  openEditor({
                    templateId: selected.id,
                    shared: shared(selected.id),
                  })
                }}
              >
                <Pencil />
                {t.edit}
              </Button>
            )}
          </div>
        )}
        {state === "loading" && (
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
  const {
    dictionary: { telegramScheduleTemplate: t },
  } = useLocalization()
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
        return allowed ? (
          renderEditor(editor)
        ) : (
          <div className="grid justify-items-start gap-2">
            <p role="alert">{t.unavailable}</p>
            <Button type="button" onClick={editor.onBack}>
              {t.back}
            </Button>
          </div>
        )
      }}
    />
  )
}
