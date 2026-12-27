import { useEffect, useRef, useState } from "react"
import {
  ArrowDownRight,
  ArrowUpRight,
  ChartCandlestick,
  CalendarDays,
  Copy,
  Newspaper,
  Clock,
  Group,
  Pause,
  Pencil,
  Play,
  RectangleHorizontal,
  Trash2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import type { AppLocale } from "@/app/lib/i18n/config"
import { formatDateTime } from "@/app/lib/i18n/format"
import { useBrowserTimeZone } from "@/app/lib/i18n/browser-time-zone"
import { formatMessage } from "@/app/lib/i18n/messages"
import { cn } from "@/lib/utils"
import { conditionType, conditionName, leaves } from "../conditions/model"
import type { AlertRow, ManagerAction } from "./model"
import { ruleSummary } from "../rule-summary"
import { managerCopy } from "./copy"
import { MovementDetails, WaitingReason } from "./movement"

function Cooldown({ until, lang }: { until: string; lang: AppLocale }) {
  const end = Date.parse(until)
  const [elapsed, setElapsed] = useState(() => end <= Date.now())
  useEffect(() => {
    if (elapsed || !Number.isFinite(end)) return
    const timer = window.setTimeout(() => setElapsed(true), end - Date.now())
    return () => window.clearTimeout(timer)
  }, [elapsed, end])
  if (elapsed) return null
  return (
    <p className="mt-1.5 flex items-center gap-1 text-(color:--badge-info-fg)">
      <Clock className="size-3" />
      {managerCopy[lang].until}{" "}
      {formatDateTime(
        until,
        lang,
        {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
          timeZoneName: "shortOffset",
        },
        until
      )}
    </p>
  )
}

export function AlertItem({
  row,
  lang,
  selected,
  onFocus,
  onAction,
}: {
  row: AlertRow
  lang: AppLocale
  selected: boolean
  onFocus: (row: AlertRow) => void
  onAction?: (action: ManagerAction, row: AlertRow) => void
}) {
  const item = useRef<HTMLLIElement>(null)
  const zone = useBrowserTimeZone()
  useEffect(() => {
    if (selected || row.completedWhileEditing)
      item.current?.scrollIntoView?.({ block: "nearest" })
  }, [selected, row.completedWhileEditing])
  const t = managerCopy[lang]
  const items = leaves(row.rule)
  const kind = items.length > 1 ? "advanced" : conditionType(items[0].operator)
  const Icon =
    kind === "zone"
      ? RectangleHorizontal
      : kind === "candle"
        ? ChartCandlestick
        : kind === "level"
          ? ["lt", "lte", "reachAbove", "crossBelow"].includes(
              items[0].operator
            )
            ? ArrowDownRight
            : ArrowUpRight
          : kind === "calendar"
            ? CalendarDays
            : kind === "marketEvent"
              ? Newspaper
              : Group
  const active = row.status === "active"
  const expired = row.status === "expired"
  const completed = row.status === "completed"
  const changed = completed && row.completedWhileEditing
  const action = active ? "pause" : completed ? "reactivate" : "resume"
  const loadingData =
    active &&
    (row.waiting ||
      row.waitingReason ||
      (kind === "movement" &&
        (!row.movement ||
          row.movement.reference === null ||
          row.movement.latest === null)))
  const name = row.name || conditionName(row.rule, row.asset, lang)
  const status = t[row.status]
  const summary = ruleSummary(row.rule, lang)
  const timing =
    row.frequency === "every"
      ? row.cooldown === "off"
        ? t.noCooldown
        : formatMessage(t.duration, { value: row.cooldown })
      : null
  return (
    <li
      ref={item}
      className={cn(
        "relative border-b px-3 py-2.5 text-xs wrap-anywhere",
        selected
          ? "bg-(--badge-info-fg)/10 shadow-[inset_3px_0_var(--badge-info-fg)]"
          : "hover:bg-muted/40"
      )}
    >
      <button
        type="button"
        aria-pressed={selected}
        aria-label={name}
        onClick={() => onFocus(row)}
        className="absolute inset-0 cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "grid size-7 place-items-center rounded-lg",
            kind === "level"
              ? "bg-(--badge-warning-fg)/10 text-(color:--badge-warning-fg)"
              : kind === "zone"
                ? "bg-(--badge-info-fg)/10 text-(color:--badge-info-fg)"
                : "bg-(--badge-emerging-fg)/10 text-(color:--badge-emerging-fg)",
            selected && "ring-1"
          )}
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-24 flex-1">
          <h3 className="text-[13px]/4 font-semibold">{name}</h3>
          <p className="mt-0.5 text-[11px]/4 text-muted-foreground">
            {row.asset} · {t[kind]}
          </p>
        </div>
        {onAction && (
          <div className="relative ml-auto flex gap-1">
            {expired ? (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onAction("renew", row)}
                >
                  {t.renew}
                </Button>
                <Button
                  aria-label={t.delete + " " + name}
                  size="icon-sm"
                  variant="ghost"
                  onClick={() => onAction("delete", row)}
                >
                  <Trash2 />
                </Button>
              </>
            ) : (
              <>
                {!changed && (
                  <Button
                    size="icon-sm"
                    variant="outline"
                    aria-label={t[action] + " " + name}
                    title={t[action]}
                    onClick={() => onAction(action, row)}
                  >
                    {active ? (
                      <Pause
                        strokeWidth={1.5}
                        className="text-(color:--badge-warning-fg)"
                      />
                    ) : (
                      <Play className="text-(color:--badge-success-fg)" />
                    )}
                  </Button>
                )}
                <Button
                  size="icon-sm"
                  variant="outline"
                  title={t.edit}
                  aria-label={t.edit + " " + name}
                  onClick={() => onAction("edit", row)}
                >
                  <Pencil className="text-(color:--badge-info-fg)" />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  title={t.clone}
                  aria-label={t.clone + " " + name}
                  onClick={() => onAction("clone", row)}
                >
                  <Copy />
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      <p className={cn("mt-1.5 text-xs/4", selected && "font-medium")}>
        {summary}
      </p>
      {selected && kind === "movement" && (
        <MovementDetails row={row} lang={lang} />
      )}
      <p className="mt-0.5 text-[11px]/4 text-muted-foreground">
        <span className={cn(active && "text-(color:--badge-success-fg)")}>
          <span className="mr-1 inline-block size-1.5 rounded-full bg-current align-middle" />
          {status}
        </span>{" "}
        ·{" "}
        {[t[row.frequency], timing, row.telegram ? "Telegram" : null]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {loadingData &&
        (!selected || !row.movement) &&
        (row.waitingReason ? (
          <WaitingReason row={row} lang={lang} />
        ) : (
          <p className="mt-1 text-(color:--badge-info-fg)">
            {t.missing}
            {onAction &&
              kind === "movement" &&
              " · " + formatMessage(t.reason, { interval: items[0].interval })}
          </p>
        ))}
      {row.cooldownUntil && (active || row.status === "paused") && (
        <Cooldown
          key={row.cooldownUntil}
          until={row.cooldownUntil}
          lang={lang}
        />
      )}
      {expired && row.expiresAt && (
        <p className="mt-1.5 flex items-center gap-1 text-(color:--badge-warning-fg)">
          <Clock className="size-3" />
          {t.expired}{" "}
          {formatDateTime(row.expiresAt, lang, {
            year: "numeric",
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: row.timeZone ?? zone,
            timeZoneName: "shortOffset",
          })}
        </p>
      )}
      {changed && onAction && (
        <div className="relative mt-2.5 rounded-lg bg-(--badge-success-fg)/10 p-3">
          <p role="status" className="text-[13px]/5">
            {t.saved}
          </p>
          <div className="mt-2 flex flex-wrap justify-between gap-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onAction("reactivate", row)}
            >
              {t.reactivate}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onAction("dismiss", row)}
            >
              {t.dismiss}
            </Button>
          </div>
        </div>
      )}
    </li>
  )
}
