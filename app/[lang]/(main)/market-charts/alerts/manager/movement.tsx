import type { AppLocale } from "@/app/lib/i18n/config"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import { formatMessage } from "@/app/lib/i18n/messages"
import { leaves } from "../conditions/model"
import type { AlertRow } from "./model"
import { managerCopy } from "./copy"

function closeTime(value: string, lang: AppLocale) {
  if (!/^\d{4}-/.test(value)) return value
  return (
    formatDateTime(value, lang, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    }) + " UTC"
  )
}

export function WaitingReason({
  row,
  lang,
}: {
  row: AlertRow
  lang: AppLocale
}) {
  const t = managerCopy[lang]
  const code = row.waitingReason
  if (row.status !== "active" || !code) return null
  const reason = Object.hasOwn(t.reasons, code)
    ? t.reasons[code as keyof typeof t.reasons]
    : t.unavailable
  return (
    <p role="status" className="mt-1 text-(color:--badge-info-fg)">
      <strong>{t.missing}</strong> · {reason}
      {row.missingAt && " · " + closeTime(row.missingAt, lang)}
    </p>
  )
}

export function MovementDetails({
  row,
  lang,
}: {
  row: AlertRow
  lang: AppLocale
}) {
  const { rule, movement } = row
  const conditions = leaves(rule)
  const leaf = conditions[0]
  if (
    row.status !== "active" ||
    !movement ||
    conditions.length !== 1 ||
    !["up", "down", "moves"].includes(leaf.operator)
  )
    return null
  const { reference, latest, matched } = movement
  const t = managerCopy[lang]
  const negated =
    rule.not || leaf.not || rule.children.some((child) => child.not)
  const percent = leaf.unit === "%"
  const price = (value: number | null) =>
    value === null
      ? t.unavailable
      : formatNumber(value, lang, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 8,
        })
  const quantity = (value: number, both = false) =>
    (both ? "±" : "") +
    formatNumber(value, lang, {
      signDisplay: both ? "never" : "exceptZero",
      maximumFractionDigits: percent ? 2 : 8,
    }) +
    (percent ? "%" : "")
  const threshold = Number(leaf.change)
  const absolute =
    reference !== null && percent ? (reference * threshold) / 100 : threshold
  const change =
    reference !== null && latest !== null ? latest - reference : null
  const directed =
    change === null
      ? 0
      : leaf.operator === "moves"
        ? Math.abs(change)
        : leaf.operator === "down"
          ? -change
          : change
  const progress =
    absolute > 0
      ? Math.min(100, Math.max(0, Math.round((directed / absolute) * 100)))
      : 0
  const available =
    change !== null && reference !== null && matched !== null && !row.waiting
  const targets = available
    ? leaf.operator === "moves"
      ? [reference - absolute, reference + absolute]
      : [reference + (leaf.operator === "down" ? -absolute : absolute)]
    : []
  return (
    <div className="my-2 space-y-1.5 border-y py-2 text-xs text-muted-foreground tabular-nums md:my-2.5 md:space-y-2 md:py-2.5">
      {available ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span>
              <strong className="text-base text-foreground">
                {quantity(percent ? (change / reference) * 100 : change)}
              </strong>{" "}
              {negated
                ? t.in + " " + leaf.interval
                : t.of +
                  " " +
                  quantity(
                    leaf.operator === "down" ? -threshold : threshold,
                    leaf.operator === "moves"
                  )}
            </span>
            {matched !== undefined && (
              <span
                className={
                  matched ? "text-(color:--badge-success-fg)" : undefined
                }
              >
                {matched ? t.matched : negated ? t.notMatched : t.waiting}
              </span>
            )}
          </div>
          {!negated && (
            <div
              role="progressbar"
              aria-label={t.progress}
              aria-valuenow={progress}
              className="h-1.25 overflow-hidden rounded-full bg-muted"
            >
              <div
                style={{ width: progress + "%" }}
                className="h-full rounded-full bg-(--badge-info-fg)"
              />
            </div>
          )}
        </>
      ) : (
        <div>
          {row.waitingReason ? (
            <WaitingReason row={row} lang={lang} />
          ) : (
            <strong className="text-(color:--badge-info-fg)">
              {t.missing}
            </strong>
          )}
          <p className="mt-1">
            {formatMessage(t.reason, { interval: leaf.interval })}
          </p>
        </div>
      )}
      <dl className="space-y-1 md:space-y-1.5">
        {[
          [t.reference, movement.referenceTime, price(reference)],
          [t.latest, movement.latestTime, price(latest)],
          ...(targets.length
            ? [
                [
                  negated ? t.threshold : t.target,
                  "",
                  targets.map(price).join(" / "),
                ],
              ]
            : []),
        ].map(([label, time, value]) => (
          <div key={label} className="flex flex-wrap justify-between gap-1">
            <dt>
              {label}{" "}
              <span className="ml-1 text-[11px]">{closeTime(time, lang)}</span>
            </dt>
            <dd className="font-semibold text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
