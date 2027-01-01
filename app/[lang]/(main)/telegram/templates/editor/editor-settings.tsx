"use client"

import { useId, type ReactNode } from "react"
import { X, Check } from "lucide-react"
import { useLocalization } from "@/app/lib/i18n/provider"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet"
import { VariableOptions } from "./variable-options"
import type { VariableId, VariableOptionsModel } from "./catalog"
import { record, type Block } from "./composer-value"

export type PublicationSettings = {
  includeChart?: boolean
  linkPrevious?: boolean
}

export function PublishingFields({
  settings,
  readOnly,
  canApply,
  onChange,
}: {
  settings: PublicationSettings
  readOnly: boolean
  canApply: boolean
  onChange: (patch: PublicationSettings) => void
}) {
  const {
    dictionary: { telegramEditor: t },
  } = useLocalization()
  const helpId = useId()
  return (
    <div className="grid gap-4">
      <div className="grid gap-2">
        <Label>
          <Checkbox
            disabled={readOnly}
            checked={settings.includeChart ?? true}
            onCheckedChange={(includeChart) => onChange({ includeChart })}
          />
          {t.sendImage}
        </Label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {t.sendImageHelp}
        </p>
      </div>
      <div className="grid gap-2">
        <Label>
          <Switch
            aria-describedby={helpId}
            disabled={readOnly || !canApply}
            checked={settings.linkPrevious ?? true}
            onCheckedChange={(linkPrevious) => onChange({ linkPrevious })}
          />
          {t.previous}
        </Label>
        <p
          id={helpId}
          className="text-xs leading-relaxed text-muted-foreground"
        >
          {t.previousHelp}
        </p>
      </div>
    </div>
  )
}

export function BlockSettings({
  variable,
  block,
  options,
  onChange,
  readOnly,
  children,
}: {
  block: Block
  variable: VariableId | null
  options?: VariableOptionsModel
  onChange: (block: Block) => void
  readOnly: boolean
  children?: ReactNode
}) {
  const { dictionary } = useLocalization()
  if (!record(block) || !variable || !options?.length)
    return (
      children ?? (
        <p className="text-sm text-muted-foreground">
          {dictionary.telegramEditor.unavailable}
        </p>
      )
    )
  const original = record(block.options) ? block.options : {}
  const selected: Record<string, string> = {}
  for (const { key } of options) {
    const current = original[key]
    if (typeof current === "string") selected[key] = current
  }
  return (
    <div className="grid gap-4">
      <VariableOptions
        dictionary={dictionary}
        id={variable}
        options={options}
        value={selected}
        disabled={readOnly}
        onChange={(value) => {
          if (readOnly) return
          const next = { ...original }
          for (const { key } of options) {
            if (Object.hasOwn(value, key)) next[key] = value[key]
            else if (Object.hasOwn(selected, key)) delete next[key]
          }
          const updated = { ...block }
          if (Object.keys(next).length) updated.options = next
          else delete updated.options
          onChange(updated)
        }}
      />
      {children}
    </div>
  )
}

export function SettingsPanel({
  wide,
  hideDone,
  title,
  onClose,
  children,
}: {
  hideDone?: boolean
  wide: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) {
  const {
    dictionary: { telegramEditor: t, common },
  } = useLocalization()
  const content = (
    <>
      <header className="flex items-center justify-between gap-2">
        {wide ? (
          <h2 className="font-semibold">{title}</h2>
        ) : (
          <SheetTitle>{title}</SheetTitle>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={common.close}
          onClick={onClose}
        >
          <X />
        </Button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-1">{children}</div>
      {!hideDone && (
        <Button type="button" className="self-end" onClick={onClose}>
          <Check />
          {t.done}
        </Button>
      )}
    </>
  )
  if (wide)
    return (
      <section
        aria-label={title}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented) onClose()
        }}
        className="flex min-h-0 min-w-0 flex-col gap-4 rounded-xl border p-4"
      >
        {content}
      </section>
    )
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
    >
      <SheetContent className="w-full p-4 sm:max-w-md" showCloseButton={false}>
        <SheetDescription className="sr-only">{title}</SheetDescription>
        {content}
      </SheetContent>
    </Sheet>
  )
}
