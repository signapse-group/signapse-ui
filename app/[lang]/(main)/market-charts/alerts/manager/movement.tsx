import type { AppLocale } from "@/app/lib/i18n/config"
import { useBrowserTimeZone } from "@/app/lib/i18n/browser-time-zone"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import { formatMessage } from "@/app/lib/i18n/messages"
import {
  conditionType,
  leaves,
  priceText,
  type Leaf,
} from "../conditions/model"
import type { AlertRow } from "./model"
import { managerCopy } from "./copy"

// Compare decimal prices before display rounding. Binary subtraction alone
// would miss an exact 0.1 move from 0.2 to 0.3.
function reachesTarget(reference: number, latest: number, leaf: Leaf) {
  const terms = [reference, latest, Number(leaf.change)].map((value) => {
    const [mantissa, exponent = "0"] = String(value).split("e")
    const [whole, fraction = ""] = mantissa.split(".")
    return {
      digits: whole + fraction,
      scale: fraction.length - Number(exponent),
    }
  })
  const scale = Math.max(0, ...terms.map((term) => term.scale))
  const [base, close, threshold] = terms.map((term) =>
    BigInt(term.digits + "0".repeat(scale - term.scale))
  )
  const delta =
    leaf.operator === "down" || (leaf.operator === "moves" && close < base)
      ? base - close
      : close - base
  return leaf.unit === "%"
    ? delta * BigInt("100" + "0".repeat(scale)) >= base * threshold
    : delta >= threshold
}

function closeTime(value: string, lang: AppLocale, timeZone = "UTC") {
  if (!/^\d{4}-/.test(value)) return value
  return (
    formatDateTime(value, lang, {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
      timeZone,
      timeZoneName: timeZone === "UTC" ? undefined : "shortOffset",
    }) + (timeZone === "UTC" ? " UTC" : "")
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
  const zone = useBrowserTimeZone()
  if (row.status !== "active" || !code) return null
  const signalBaseline =
    code === "INITIAL" &&
    leaves(row.rule).some((item) =>
      ["calendar", "marketEvent"].includes(conditionType(item.operator))
    )
  const reason = signalBaseline
    ? t.baseline
    : Object.hasOwn(t.reasons, code)
      ? t.reasons[code as keyof typeof t.reasons]
      : t.unavailable
  return (
    <p role="status" className="mt-1 text-(color:--badge-info-fg)">
      <strong>{t.missing}</strong> · {reason}
      {row.missingAt && " · " + closeTime(row.missingAt, lang, zone)}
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
  const { reference, latest } = movement
  const t = managerCopy[lang]
  const inversions =
    Number(rule.not) +
    Number(leaf.not) +
    Number(rule.children.some((child) => "children" in child && child.not))
  const negated = inversions > 0
  const percent = leaf.unit === "%"
  const price = (value: number | null) =>
    value === null ? t.unavailable : priceText(value, lang)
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
    change !== null &&
    reference !== null &&
    reference > 0 &&
    latest !== null &&
    !row.waiting &&
    !row.waitingReason
  const matched =
    available &&
    reachesTarget(reference, latest, leaf) !== (inversions % 2 === 1)
  const targets = available
    ? leaf.operator === "moves"
      ? [reference - absolute, reference + absolute]
      : [reference + (leaf.operator === "down" ? -absolute : absolute)]
    : []
  return (
    <div className="my-2 flex flex-col gap-1.5 border-y py-2 text-xs text-muted-foreground tabular-nums md:my-2.5 md:gap-2 md:py-2.5">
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
            <span
              role="status"
              className={
                matched ? "text-(color:--badge-success-fg)" : undefined
              }
            >
              {matched ? t.matched : negated ? t.notMatched : t.waiting}
              {!negated && " · " + formatNumber(progress, lang) + "%"}
            </span>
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
      <dl className="flex flex-col gap-1 md:gap-1.5">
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
