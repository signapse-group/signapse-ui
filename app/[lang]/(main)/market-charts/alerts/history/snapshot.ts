import type { AppLocale } from "@/app/lib/i18n/config"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import { alertCopy } from "../copy"
import { decodeRule } from "../contract"
import { conditionSummary, singleRule, leaves } from "../conditions/model"
import { ruleSummary } from "../rule-summary"
import { historyCopy, price, type AlertEvent } from "./model"
import type { Evidence, HistoryRecord } from "./contract"

export const telegram = {
  OFF: "off",
  PENDING: "pending",
  SENT: "sent",
  RETRYING: "retrying",
  FAILED: "failed",
  CANCELLED: "cancelled",
} as const
const inApp = {
  PENDING: "pending",
  RECEIVED: "delivered",
  SUPPRESSED: "suppressed",
} as const

export function eventTime(
  iso: string,
  lang: AppLocale,
  zone = "UTC",
  sameDay = false
) {
  return (
    formatDateTime(iso, lang, {
      day: sameDay ? undefined : "2-digit",
      year: sameDay ? undefined : "numeric",
      month: sameDay ? undefined : "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZone: zone,
      timeZoneName: zone === "UTC" ? undefined : "shortOffset",
    }) + (zone === "UTC" ? " UTC" : "")
  )
}

function timingDetails(
  timing: HistoryRecord["timing"],
  lang: AppLocale,
  time: (iso: string) => string
) {
  if (!timing) return ""
  const d = historyCopy[lang]
  const join = (...parts: (string | undefined)[]) =>
    parts.filter(Boolean).join(" · ")
  return [
    join(timing.title, timing.currency, timing.impact && d[timing.impact]),
    timing.unavailable && d[timing.unavailable],
    !timing.unavailable &&
      !timing.detectedAt &&
      !timing.scheduledAt &&
      !timing.title &&
      d.noMatch,
    join(
      timing.occurredAt && d.occurred + " " + time(timing.occurredAt),
      timing.detectedAt && d.detected + " " + time(timing.detectedAt)
    ),
    join(
      timing.scheduledAt && d.scheduled + " " + time(timing.scheduledAt),
      timing.firstActualSeenAt &&
        d.firstActual + " " + time(timing.firstActualSeenAt)
    ),
    join(
      timing.actual && d.actual + " " + timing.actual,
      timing.forecast && d.forecast + " " + timing.forecast,
      timing.previous && d.previousResult + " " + timing.previous
    ),
    join(
      timing.startsAt && d.starts + " " + time(timing.startsAt),
      timing.endsAt && d.ends + " " + time(timing.endsAt)
    ),
  ]
    .filter(Boolean)
    .join("\n")
}

function flatten(state: Evidence): Evidence[] {
  return state.children.length ? state.children.flatMap(flatten) : [state]
}

function measurement(
  state: Evidence,
  lang: AppLocale,
  time: (iso: string) => string
) {
  const d = historyCopy[lang]
  const m = state.measurement
  if (!m) return timingDetails(state.timing, lang, time)
  return [
    m.base !== undefined && price(m.base, lang),
    m.baseAt && time(m.baseAt),
    m.current !== undefined && price(m.current, lang),
    m.at && time(m.at),
    m.actual !== undefined &&
      (m.kind === "MOVEMENT" || m.current !== m.actual) &&
      price(m.actual, lang) + (m.unit === "PERCENT" ? "%" : ""),
    m.missing && d[m.missing],
    m.missingAt && time(m.missingAt),
  ]
    .filter(Boolean)
    .join(" · ")
}

export function toEvent(
  record: HistoryRecord,
  workspace: string,
  lang: AppLocale,
  zone = "UTC"
): AlertEvent {
  const d = historyCopy[lang]
  const t = alertCopy(lang)
  const rule = decodeRule(record.condition)
  const p = (n: number) => price(n, lang)
  const day = new Intl.DateTimeFormat(lang, { timeZone: zone })
  const evaluationDay = day.format(Date.parse(record.marketTime))
  const time = (iso: string) =>
    eventTime(iso, lang, zone, day.format(Date.parse(iso)) === evaluationDay)
  const expiry = {
    NEVER: "never",
    ONE_HOUR: "hour",
    ONE_DAY: "day",
    SEVEN_DAYS: "week",
    CUSTOM: "custom",
  } as const
  const seconds = (record.remainingMicros ?? 0) / 1000000
  const duration =
    seconds % 60 === 0
      ? seconds / 60 + "m"
      : formatNumber(seconds, lang, { maximumFractionDigits: 6 }) + "s"
  const configuration = [
    t(record.frequency === "ONLY_ONCE" ? "once" : "every"),
    record.cooldownMinutes !== undefined &&
      t("cooldown") +
        " " +
        (record.cooldownMinutes ? record.cooldownMinutes + "m" : t("off")),
    t(expiry[record.expiration]),
    record.expiresAt && eventTime(record.expiresAt, lang, zone),
    "Telegram " + (record.telegram ? d.on : d.off),
    "v" + record.revision,
  ]
    .filter(Boolean)
    .join(" · ")
  const basis = {
    TICK: d.tick,
    CANDLE_CLOSE: d.candle,
    MARKET_EVENT: d.marketEvent,
    ECONOMIC_CALENDAR: d.calendar,
    STATE: d.transition,
  }[record.anchor]
  const states = record.filter ? flatten(record.filter) : []
  const lines = leaves(rule).map((item, i) => {
    const title = conditionSummary(singleRule(item), lang)
    if (i === 0 && rule.event) {
      const detail = record.timing
        ? timingDetails(record.timing, lang, time)
        : [
            record.previous !== undefined && p(record.previous),
            record.previousAt && time(record.previousAt),
            record.current !== undefined && p(record.current),
            time(record.marketTime),
          ]
            .filter(Boolean)
            .join(" · ")
      return { title, result: d.matched, detail }
    }
    const state = states[rule.event ? i - 1 : i]
    if (!state) return { title }
    const result =
      state.beforeNot === state.value
        ? d[state.value]
        : d[state.beforeNot] + " → " + d[state.value]
    return { title, result, detail: measurement(state, lang, time) }
  })
  return {
    id: record.eventId,
    workspace,
    alertId: String(record.alertId),
    asset: record.symbol,
    name: record.name,
    time: eventTime(record.marketTime, lang, zone),
    processedAt: time(record.processedAt),
    headline:
      record.timing?.title ??
      states.find((s) => s.timing?.title)?.timing?.title,
    rule: ruleSummary(rule, lang),
    expression: lines.length > 1 ? ruleSummary(rule, lang, true) : undefined,
    configuration,
    basis,
    before: record.previous,
    value: record.current,
    evidence: lines,
    reason:
      record.reason === "COOLDOWN"
        ? [t("cooldown"), duration, d.remaining].join(" · ")
        : undefined,
    status: record.outcome === "TRIGGERED" ? "triggered" : "suppressed",
    inApp: inApp[record.inAppStatus],
    telegram: { status: telegram[record.telegramStatus] },
  }
}
