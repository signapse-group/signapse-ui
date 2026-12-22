import { Bell, Plus } from "lucide-react"
import type { AppLocale } from "@/app/lib/i18n/config"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { alertCopy } from "./copy"
import { fields, leaves, type Rule, type PickTarget } from "./conditions"

// The chart adapter owns projection, precision and pointer gestures (SIGN-923).
export type PriceMark = { target: PickTarget; price: string }
export function priceMarks(rule: Rule): PriceMark[] {
  return leaves(rule).flatMap((leaf) =>
    fields(leaf.operator).flatMap((field) => {
      if (
        field === "change" ||
        !Number.isFinite(Number(leaf[field])) ||
        Number(leaf[field]) <= 0
      )
        return []
      return [{ target: { id: leaf.id, field }, price: leaf[field] }]
    })
  )
}
export function CrosshairAlertAction({
  lang,
  price,
  onCreate,
}: {
  lang: AppLocale
  price: string
  onCreate: (price: string) => void
}) {
  if (!Number.isFinite(Number(price)) || Number(price) <= 0) return null
  return (
    <Button
      size="icon-xs"
      variant="outline"
      aria-label={alertCopy(lang)("create") + " · " + price}
      onClick={() => onCreate(price)}
    >
      <Plus />
    </Button>
  )
}
export function AlertPriceBand({
  name,
  selected,
  muted,
  top,
  bottom,
  onFocus,
}: {
  name: string
  selected: boolean
  muted: boolean
  top: number
  bottom?: number
  onFocus: () => void
}) {
  const zone = bottom !== undefined
  return (
    <div
      style={{ top, height: zone ? bottom - top : 0 }}
      className={cn(
        "pointer-events-none absolute inset-x-0 border-t border-dashed",
        zone
          ? "border-b border-(--badge-info-fg) bg-(--badge-info-bg)/25 text-(color:--badge-info-fg)"
          : "border-(--badge-warning-fg) text-(color:--badge-warning-fg)",
        selected && "border-solid",
        muted && "opacity-40"
      )}
    >
      <button
        type="button"
        onClick={onFocus}
        aria-pressed={selected}
        className="pointer-events-auto absolute left-2 flex min-h-6 max-w-[65%] -translate-y-1/2 items-center gap-1 rounded-md border border-current bg-card px-2 text-xs focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Bell className="size-3 shrink-0" />
        <span className="truncate">{name}</span>
      </button>
    </div>
  )
}
