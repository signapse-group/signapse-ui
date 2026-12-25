import { Bell, Pencil, Plus } from "lucide-react"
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
const alertLabel =
  "pointer-events-auto flex min-h-6 min-w-0 items-center gap-1 rounded-md border border-current bg-card px-2 text-xs focus-visible:ring-2 focus-visible:ring-ring"
const selectedAlertRing = "ring-3 ring-current/30"

export function AlertPriceBand({
  name,
  selected,
  muted,
  top,
  bottom,
  onFocus,
  edit,
}: {
  name: string
  selected: boolean
  muted: boolean
  top: number
  bottom?: number
  onFocus: () => void
  edit?: { label: string; run: () => void }
}) {
  const zone = bottom !== undefined
  return (
    <div
      style={{ top, height: zone ? bottom - top : 0 }}
      className={cn(
        "pointer-events-none absolute inset-x-0 border-t",
        selected ? "border-solid" : "border-dashed",
        zone
          ? "border-b border-(--badge-info-fg) bg-(--badge-info-bg)/25 text-(color:--badge-info-fg)"
          : "border-(--badge-warning-fg) text-(color:--badge-warning-fg)",
        selected && "z-10",
        muted && "opacity-40"
      )}
    >
      <div className="pointer-events-auto absolute top-0 left-2 flex max-w-[min(65%,calc(82%-88px))] -translate-y-1/2 items-center @min-[640px]/plot:max-w-[calc(50%-88px)]">
        <button
          type="button"
          onClick={onFocus}
          aria-pressed={selected}
          className={cn(alertLabel, selected && selectedAlertRing)}
        >
          <Bell className="size-3 shrink-0" />
          <span className="truncate">{name}</span>
        </button>
        {edit && (
          <button
            type="button"
            aria-label={edit.label}
            title={edit.label}
            className={cn(
              alertLabel,
              selectedAlertRing,
              "absolute left-full ml-2 size-6 justify-center px-0"
            )}
            onClick={edit.run}
          >
            <Pencil className="size-3" />
          </button>
        )}
      </div>
    </div>
  )
}
