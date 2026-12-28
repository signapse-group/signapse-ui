import { Bell, Pencil, Plus, Trash2 } from "lucide-react"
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
  remove,
}: {
  name: string
  selected: boolean
  muted: boolean
  top: number
  bottom?: number
  onFocus: () => void
  edit?: { label: string; run: () => void }
  remove?: { label: string; run: () => void }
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
      <div
        className="pointer-events-auto absolute left-2 flex max-w-[calc(min(85%,100%-44px)-56px)] -translate-y-1/2 items-center gap-2 @min-[640px]/plot:max-w-[50%]"
        style={{
          top: edit ? `clamp(16px, ${top}px, 100cqh - 16px)` : undefined,
          marginTop: edit ? -top : undefined,
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.currentTarget.focus({ preventScroll: true })
            onFocus()
          }}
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
              "size-6 shrink-0 justify-center px-0"
            )}
            onClick={edit.run}
          >
            <Pencil className="size-3" />
          </button>
        )}
        {edit && remove && (
          <button
            type="button"
            aria-label={remove.label}
            title={remove.label}
            className={cn(
              alertLabel,
              selectedAlertRing,
              "size-6 shrink-0 justify-center px-0 hover:text-destructive"
            )}
            onClick={remove.run}
          >
            <Trash2 className="size-3" />
          </button>
        )}
      </div>
    </div>
  )
}
