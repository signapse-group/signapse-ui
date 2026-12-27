import { Fragment, type ReactNode, useId } from "react"
import {
  Select,
  SelectTrigger,
  SelectItem,
  SelectSeparator,
  SelectValue,
} from "@/components/ui/select"
import { SelectContentInOverlay as SelectContent } from "@/components/ui/select-content-in-overlay"
import { cn } from "@/lib/utils"

export function AlertSelect({
  label,
  value,
  options,
  onChange,
  className,
  disabled,
  invalid,
  describedBy,
  note,
}: {
  label: string
  value: string
  options: readonly {
    value: string
    label: string
    disabled?: boolean
    icon?: ReactNode
    separator?: boolean
  }[]
  onChange: (value: string) => void
  className?: string
  invalid?: boolean
  disabled?: boolean
  describedBy?: string
  note?: string
}) {
  const noteId = useId()
  const withIcons = options.some((o) => o.icon)
  return (
    <Select
      value={value}
      disabled={disabled}
      onValueChange={(next) => {
        if (next !== null) onChange(next)
      }}
      items={options}
    >
      <SelectTrigger
        aria-label={label}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        className={cn("w-full min-w-0", className)}
      >
        <SelectValue className="min-w-0">
          <span className="truncate">
            {options.find((o) => o.value === value)?.label}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        align={withIcons ? "end" : "start"}
        className={cn(
          "w-max max-w-[calc(100vw-1rem)] min-w-(--anchor-width)",
          withIcons && "min-w-60 p-1"
        )}
      >
        {options.map((o) => (
          <Fragment key={o.value}>
            {o.separator && <SelectSeparator className="mx-1" />}
            <SelectItem
              value={o.value}
              disabled={o.disabled}
              aria-describedby={note ? noteId : undefined}
              className={
                withIcons ? "min-h-8 data-selected:bg-accent" : undefined
              }
            >
              {o.icon}
              {o.label}
            </SelectItem>
          </Fragment>
        ))}
        {note && (
          <p id={noteId} className="w-56 p-2 text-xs text-muted-foreground">
            {note}
          </p>
        )}
      </SelectContent>
    </Select>
  )
}
