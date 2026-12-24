import type { AppLocale } from "@/app/lib/i18n/config"
import { copy } from "./copy"
import { type Rule, type Preview, isAdvanced, leaves, priceText } from "./model"
import { cn } from "@/lib/utils"

export type ConditionProps = {
  value: Rule
  preview?: Preview
  lang: AppLocale
  asset: string
  source?: string
  currentPrice?: number
}

export function ConditionPreview({
  value,
  preview,
  lang,
  asset,
  source,
  currentPrice,
}: ConditionProps) {
  if (!isAdvanced(value)) return null
  const t = copy[lang]
  const rows = leaves(value).map((x) => preview?.rows[x.id])
  const status = preview?.status
  const price = preview ? preview.price : currentPrice
  const provider = preview?.source ?? source
  return (
    <section
      aria-label={t.preview}
      className="grid shrink-0 gap-1.5 border-b bg-gradient-to-r from-[var(--badge-success-bg)]/30 to-muted/30 px-4 py-3.5 text-xs [overflow-wrap:anywhere]"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-1">
        <strong className="text-[13px] font-semibold">
          <span className="mr-1 inline-block size-1.5 rounded-full bg-[var(--badge-success-fg)]" />
          {t.preview}
        </strong>
        <span className="text-muted-foreground">
          {preview?.eventTime && t.eventLabel + " · "}
          {preview?.time}
        </span>
      </div>
      <div className="flex flex-wrap justify-between gap-x-1">
        <span>
          {asset}
          {provider && " · " + provider}
          {price !== undefined && " · " + priceText(price, lang)}
        </span>
        <span className="font-medium">
          {preview ? rows.filter((x) => x?.result).length : "—"}/{rows.length}{" "}
          {t.matched}
        </span>
      </div>
      <div aria-hidden className="flex gap-1">
        {rows.map((x, i) => (
          <span
            key={i}
            className={cn(
              "h-[3px] flex-1 rounded-sm",
              x?.result === true
                ? "bg-[var(--badge-success-fg)]"
                : x?.result === null
                  ? "bg-[var(--badge-info-fg)]"
                  : "bg-muted-foreground/40"
            )}
          />
        ))}
      </div>
      <p
        role="status"
        className={cn(
          status === "trigger"
            ? "text-[var(--badge-success-fg)]"
            : status === "waiting" ||
                status === "pending" ||
                status === "skipped"
              ? "text-[var(--badge-info-fg)]"
              : ""
        )}
      >
        {!status
          ? t.notReady
          : status === "conditions"
            ? t.conditionsPending
            : t[status]}
      </p>
      {preview?.outcome !== undefined && (
        <span>
          {t.outcome} ·{" "}
          {preview.outcome === null
            ? t.unknown
            : preview.outcome
              ? t.true
              : t.false}
        </span>
      )}
      {preview?.latest && (
        <p className="text-muted-foreground">
          {t.current} · {preview.latest.time}
          {preview.latest.price !== undefined &&
            " · " + priceText(preview.latest.price, lang)}
        </p>
      )}
    </section>
  )
}
