import { formatDateTime } from "@/app/lib/i18n/format"
import { getBrowserTimeZone } from "@/app/lib/i18n/time-zone"
import { z } from "zod"
import type { AppLocale } from "@/app/lib/i18n/config"
import {
  conditionType,
  leaves,
  priceText,
  type Rule,
  type Preview,
} from "./model"
import { timingSchema } from "../contract"
import { copy } from "./copy"

const instant = z.iso.datetime({ offset: true }).optional()
const truth = z.enum(["TRUE", "FALSE", "UNKNOWN"])
const issue = z.object({ path: z.string(), code: z.string() })
const node = z.object({
  id: z.string(),
  beforeNot: truth,
  value: truth,
  actual: z.number().optional(),
  current: z.number().optional(),
  at: instant,
  base: z.number().optional(),
  baseAt: instant,
  minutes: z.number().int().optional(),
  missing: z
    .enum([
      "QUOTE_UNAVAILABLE",
      "EXPECTED_END",
      "CLOSE_UNAVAILABLE",
      "INVALID_PRICE",
    ])
    .optional(),
  missingAt: instant,
  timing: timingSchema.optional(),
})
const reading = z
  .object({
    sequence: z.number().int(),
    phase: z.enum(["LIVE", "PENDING", "DECIDED", "SKIPPED"]),
    whenStatus: z.enum([
      "BASELINE",
      "WAITING",
      "OCCURRED",
      "UNKNOWN",
      "IGNORED",
    ]),
    result: truth,
    trueLeaves: z.number().int().nonnegative(),
    totalLeaves: z.number().int().min(1).max(5),
    nodes: node.array(),
    at: instant,
    price: z.number().optional(),
    previous: z.number().optional(),
    previousAt: instant,
    deadline: instant,
    evaluatedAt: instant.unwrap(),
    nextEvaluationAt: instant,
    reason: z.enum([
      "BASELINE",
      "WAITING",
      "FILTER_FALSE",
      "MISSING_DATA",
      "IGNORED",
      "MATCHED",
      "EVENT_TIMEOUT",
    ]),
  })
  .refine(
    (r) =>
      r.trueLeaves <= r.totalLeaves &&
      (!(r.phase === "SKIPPED" || r.phase === "PENDING") || !!r.deadline) &&
      (r.phase !== "SKIPPED" || r.reason === "EVENT_TIMEOUT")
  )
export const previewSchema = z.object({
  draftId: z.uuid(),
  revision: z.number().int(),
  errors: issue.array(),
  warnings: issue.array(),
  current: reading.optional(),
  event: reading.optional(),
})
export type ReadingResponse = z.infer<typeof previewSchema>
function result(value: z.infer<typeof truth>) {
  return value === "UNKNOWN" ? null : value === "TRUE"
}
export function previewFor(
  data: ReadingResponse,
  rule: Rule,
  lang: AppLocale
): Preview {
  const t = copy[lang]
  const zone = getBrowserTimeZone()
  const time = (value?: string) =>
    value
      ? formatDateTime(value, lang, {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
          timeZone: zone,
          timeZoneName: zone === "UTC" ? undefined : "shortOffset",
        }) + (zone === "UTC" ? " UTC" : "")
      : ""
  const sample = data.event ?? data.current
  const rows: Preview["rows"] = {},
    groups: Preview["groups"] = {}
  const values = new Map(sample?.nodes.map((x) => [x.id, x]))
  const group = (path: string, id: string) => {
    const item = values.get(path)
    if (item)
      groups[id] = { before: result(item.beforeNot), after: result(item.value) }
  }
  group("condition.state", "root")
  rule.children.forEach((x, i) => {
    if ("children" in x) group("condition.state.children[" + i + "]", x.id)
  })
  leaves(rule).forEach((leaf, i) => {
    const n = values.get("C" + (i + 1))
    if (!n) return
    const kind = conditionType(leaf.operator)
    if (kind === "calendar" || kind === "marketEvent") {
      const timing = n.timing
      const stamp = (value?: string) =>
        value &&
        formatDateTime(value, lang, {
          timeZone: zone,
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
          timeZoneName: "shortOffset",
        })
      const detail = timing?.unavailable
        ? t[timing.unavailable]
        : [
            timing?.title,
            timing?.currency,
            timing?.impact && t[timing.impact],
            timing?.occurredAt && t.occurred + " " + stamp(timing.occurredAt),
            timing?.detectedAt && t.detected + " " + stamp(timing.detectedAt),
            timing?.scheduledAt &&
              t.scheduled + " " + stamp(timing.scheduledAt),
            timing?.firstActualSeenAt &&
              t.actualSeen + " " + stamp(timing.firstActualSeenAt),
            timing?.actual,
            leaf.operator === "released" &&
              timing?.scheduledAt &&
              !timing.firstActualSeenAt &&
              t.awaitActual,
          ]
            .filter(Boolean)
            .join(" · ") ||
          (n.beforeNot === "UNKNOWN"
            ? t.waiting
            : n.beforeNot === "FALSE" && leaf.operator === "upcoming"
              ? t.noSchedule
              : rule.event === leaf
                ? t.waitingEvent
                : n.beforeNot === "FALSE"
                  ? t.emptyRange
                  : t.yes)
      rows[leaf.id] = {
        result: result(n.value),
        detail,
        boundary:
          timing?.unavailable || data.event
            ? undefined
            : (timing?.nextEvaluationAt ??
              (timing?.startsAt &&
              sample &&
              Date.parse(timing.startsAt) > Date.parse(sample.evaluatedAt)
                ? timing.startsAt
                : timing?.endsAt)),
        skippedDetail: timing?.unavailable ? detail : undefined,
      }
      return
    }
    const amount = n.actual ?? n.current
    const interval =
      kind === "movement" || kind === "candle" ? leaf.interval : ""
    const detail = n.missing
      ? [t[n.missing], time(n.missingAt), interval].filter(Boolean).join(" · ")
      : [
          amount === undefined
            ? t.unavailable
            : priceText(amount, lang) +
              (kind === "movement" && leaf.unit === "%" ? "%" : ""),
          interval,
          time(n.at),
        ]
          .filter(Boolean)
          .join(" · ")
    rows[leaf.id] = {
      result: result(n.value),
      detail,
      skippedDetail: n.missing ? detail : undefined,
    }
  })
  const always = [...data.errors, ...data.warnings].some(
    (x) => x.code === "ALWAYS_TRUE"
  )
  const conflict = data.errors.some((x) => x.code !== "ALWAYS_TRUE")
  const idsFor = (paths: string[]) => {
    const ids: string[] = []
    if (paths.includes("condition.state")) ids.push("root")
    if (rule.event && paths.some((p) => p.startsWith("condition.event")))
      ids.push(rule.event.id)
    rule.children.forEach((x, i) => {
      const path = "condition.state.children[" + i + "]"
      const match = (key: string) =>
        paths.some(
          (p) =>
            p === "condition.state" ||
            p === key ||
            p.startsWith(key + ".condition")
        )
      if ("children" in x && paths.includes(path)) ids.push(x.id)
      if ("children" in x)
        x.children.forEach((item, j) => {
          if (match(path) || match(path + ".children[" + j + "]"))
            ids.push(item.id)
        })
      else if (match(path)) ids.push(x.id)
    })
    return ids
  }
  const status =
    sample?.phase === "PENDING"
      ? "pending"
      : sample?.phase === "SKIPPED"
        ? "skipped"
        : !sample || sample.result === "UNKNOWN"
          ? "waiting"
          : sample.reason === "MATCHED" && sample.result === "TRUE"
            ? "trigger"
            : rule.event && sample.whenStatus !== "OCCURRED"
              ? "event"
              : sample.result === "FALSE"
                ? "conditions"
                : "next"
  return {
    invalidIds: idsFor(data.errors.map((x) => x.path)),
    duplicateIds: idsFor(
      data.warnings
        .filter((x) => x.code === "DUPLICATE_CONDITION")
        .map((x) => x.path)
    ),
    latest:
      data.event && data.current && data.current.sequence > data.event.sequence
        ? { time: time(data.current.evaluatedAt), price: data.current.price }
        : undefined,
    evaluatedAt: sample?.evaluatedAt,
    matched: sample?.trueLeaves,
    reason: sample?.reason,
    deadline: sample?.deadline,
    time: time(sample?.evaluatedAt),
    price: sample?.price,
    eventTime: !!data.event,
    status,
    rows,
    groups,
    issue: conflict ? "contradictory" : always ? "always" : undefined,
    outcome: sample ? result(sample.result) : undefined,
  }
}
