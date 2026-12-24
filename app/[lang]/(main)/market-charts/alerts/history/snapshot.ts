import type { AppLocale } from "@/app/lib/i18n/config"
import { formatDateTime, formatNumber } from "@/app/lib/i18n/format"
import { alertCopy } from "../copy"
import { decodeRule } from "../contract"
import {
  conditionSummary,
  singleRule,
  type Leaf,
  type Rule,
} from "../conditions/model"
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

export function eventTime(iso: string, lang: AppLocale) {
  return (
    formatDateTime(iso, lang, {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
      timeZone: "UTC",
    }) + " UTC"
  )
}

function formula(rule: Rule, lang: AppLocale) {
  const label = (item: Leaf) => conditionSummary(singleRule(item), lang)
  const group = (items: string[], logic: string, not: boolean) => {
    const text = items.join(" " + logic + " ")
    return not
      ? "NOT (" + text + ")"
      : items.length > 1
        ? "(" + text + ")"
        : text
  }
  return [
    rule.event && label(rule.event),
    group(
      rule.children.map((item) =>
        "children" in item
          ? group(item.children.map(label), item.logic, item.not)
          : label(item)
      ),
      rule.logic,
      rule.not
    ),
  ]
    .filter(Boolean)
    .join(" AND ")
}

function evidence(state: Evidence, lang: AppLocale): string[] {
  if (state.children.length)
    return state.children.flatMap((child) => evidence(child, lang))
  const d = historyCopy[lang]
  const m = state.measurement
  const value =
    state.beforeNot === state.value
      ? d[state.value]
      : d[state.beforeNot] + " → NOT → " + d[state.value]
  return [
    [
      value,
      m?.base !== undefined && price(m.base, lang),
      m?.baseAt && eventTime(m.baseAt, lang),
      m?.current !== undefined && price(m.current, lang),
      m?.at && eventTime(m.at, lang),
      m?.actual !== undefined &&
        (m.kind === "MOVEMENT" || m.current !== m.actual) &&
        price(m.actual, lang) + (m.unit === "PERCENT" ? "%" : ""),
      m?.missing && d[m.missing],
      m?.missingAt && eventTime(m.missingAt, lang),
    ]
      .filter(Boolean)
      .join(" · "),
  ]
}

export function toEvent(
  record: HistoryRecord,
  workspace: string,
  lang: AppLocale
): AlertEvent {
  const d = historyCopy[lang]
  const t = alertCopy(lang)
  const rule = decodeRule(record.condition)
  const p = (n: number) => price(n, lang)
  const time = (iso: string) => eventTime(iso, lang)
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
    record.expiresAt && time(record.expiresAt),
    "Telegram " + (record.telegram ? d.on : d.off),
    "v" + record.revision,
  ]
    .filter(Boolean)
    .join(" · ")
  const basis = record.anchor === "TICK" ? d.tick : d.candle
  const lines: string[] = []
  if (rule.event)
    lines.push(
      [
        d.matched,
        conditionSummary(singleRule(rule.event), lang),
        record.previous !== undefined && p(record.previous),
        record.previousAt && time(record.previousAt),
        p(record.current),
        time(record.marketTime),
      ]
        .filter(Boolean)
        .join(" · ")
    )
  if (record.filter) lines.push(...evidence(record.filter, lang))
  return {
    id: record.eventId,
    workspace,
    alertId: String(record.alertId),
    asset: record.symbol,
    name: record.name,
    source: record.source,
    time: time(record.marketTime),
    processedAt: record.processedAt,
    rule: formula(rule, lang),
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
