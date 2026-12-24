import {
  Select,
  SelectTrigger,
  SelectItem,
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
}: {
  label: string
  value: string
  options: readonly { value: string; label: string; disabled?: boolean }[]
  onChange: (value: string) => void
  className?: string
  invalid?: boolean
  disabled?: boolean
}) {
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
        className={cn("w-full min-w-0 text-xs", className)}
      >
        <SelectValue className="min-w-0">
          <span className="truncate">
            {options.find((o) => o.value === value)?.label}
          </span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent
        alignItemWithTrigger={false}
        align="start"
        className="w-max max-w-[calc(100vw-1rem)] min-w-(--anchor-width)"
      >
        {options.map((o) => (
          <SelectItem
            key={o.value}
            value={o.value}
            disabled={o.disabled}
            className="text-xs"
          >
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
