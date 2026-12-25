"use client"

import { useState, type Ref } from "react"
import { useLocalization } from "@/app/lib/i18n/provider"
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox"

export const previewActions =
  "col-span-2 flex flex-wrap items-start justify-end gap-2 @lg:col-span-1 @lg:col-start-2 @lg:row-start-1"
export const previewFields = "@lg:grid-cols-[minmax(0,2.5fr)_minmax(0,1fr)]"

type DestinationItem = { value: string; label: string; disabled: boolean }

export function RouteDestination({
  items,
  value,
  onChange,
  onClear,
  inputRef,
  label,
  clearLabel: onClearLabel,
  showClear,
  pending,
  disabled,
}: {
  items: DestinationItem[]
  value: DestinationItem | null
  onChange: (value: string) => void
  onClear: () => void
  inputRef: Ref<HTMLInputElement>
  label: string
  clearLabel: string
  showClear: boolean
  pending: boolean
  disabled: boolean
}) {
  const {
    dictionary: { telegram: t },
  } = useLocalization()
  const [destinationQuery, setDestinationQuery] = useState<string | null>(null)
  return (
    <Combobox
      items={items}
      value={value}
      isItemEqualToValue={(item, selected) => item.value === selected.value}
      inputValue={destinationQuery ?? value?.label ?? ""}
      onInputValueChange={(query, details) => {
        if (details.reason === "input-change") setDestinationQuery(query)
      }}
      onOpenChange={(open) => {
        if (!open) setDestinationQuery(null)
      }}
      onValueChange={(item, details) => {
        if (details.reason === "clear-press" && showClear) {
          setDestinationQuery(null)
          onClear()
        } else if (item && details.reason === "item-press") {
          setDestinationQuery(null)
          onChange(item.value)
        }
      }}
      disabled={disabled}
    >
      <ComboboxInput
        ref={inputRef}
        aria-label={label}
        aria-busy={pending}
        className="min-w-0 flex-1"
        placeholder={t.destination.placeholder}
        disabled={disabled}
        onBlur={() => setDestinationQuery(null)}
        onKeyDown={(event) => {
          if (event.key === "Escape") setDestinationQuery(null)
        }}
        showClear={showClear}
        clearButtonProps={{
          "aria-label": onClearLabel,
          tabIndex: 0,
        }}
      />
      <ComboboxContent>
        <ComboboxEmpty>{t.destination.noMatchingDestination}</ComboboxEmpty>
        <ComboboxList>
          {(item) => (
            <ComboboxItem
              key={item.value}
              value={item}
              disabled={item.disabled}
            >
              {item.label}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
