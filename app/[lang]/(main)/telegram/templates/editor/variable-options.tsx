"use client"

import { RotateCcw } from "lucide-react"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import type { VariableId, VariableOptionsModel } from "./catalog"

type Props = {
  dictionary: Pick<Dictionary, "telegramCatalog">
  id: VariableId
  options: VariableOptionsModel
  value: Record<string, string>
  onChange: (value: Record<string, string>) => void
  disabled?: boolean
}

export function VariableOptions({
  dictionary,
  id,
  options,
  value,
  onChange,
  disabled,
}: Props) {
  const t = dictionary.telegramCatalog
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-3">
      <legend className="mb-3 text-sm font-semibold">{t.names[id]}</legend>
      {!options.length && (
        <p className="text-sm text-muted-foreground">{t.fixed}</p>
      )}
      {options.map(({ key, label, choices, defaultValue }) => {
        const current = value[key] ?? defaultValue
        const known = choices.some((entry) => entry.value === current)
        return (
          <label key={key} className="grid min-w-0 gap-1.5 text-sm">
            {label}
            <Select
              items={[...choices]}
              value={current}
              disabled={disabled}
              onValueChange={(choice) => {
                if (choice === null || disabled) return
                const next = { ...value }
                if (choice === defaultValue) delete next[key]
                else next[key] = choice
                onChange(next)
              }}
            >
              <SelectTrigger aria-label={label} className="w-full">
                <SelectValue>{known ? undefined : t.unknown}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {choices.map((entry) => (
                  <SelectItem key={entry.value} value={entry.value}>
                    {entry.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        )
      })}
      {!!options.length && (
        <Button
          type="button"
          variant="outline"
          disabled={
            disabled ||
            !options.some((option) => Object.hasOwn(value, option.key))
          }
          onClick={() => {
            const next = { ...value }
            for (const option of options) delete next[option.key]
            onChange(next)
          }}
        >
          <RotateCcw aria-hidden="true" />
          {t.reset}
        </Button>
      )}
    </fieldset>
  )
}
