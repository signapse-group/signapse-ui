import type { AppLocale } from "@/app/lib/i18n/config"
import {
  leaf,
  levelRule,
  priceText,
  type Rule,
  type Preview,
  type Result,
} from "./model"

export function fixtureRule(scenario: string): Rule {
  const close = leaf({ operator: "closes", id: "close" })
  const movement = leaf({ operator: "up", id: "move", change: "2" })
  const level = leaf({ operator: "gt", id: "price", price: "97000" })
  const lower = { ...level, price: "95000" }
  const base: Rule = { logic: "AND", not: false, children: [movement, level] }
  switch (scenario) {
    case "nested":
      return {
        ...base,
        event: close,
        children: [
          lower,
          {
            id: "filters",
            logic: "OR",
            not: true,
            children: [movement, leaf({ operator: "lt", price: "95000" })],
          },
        ],
      }
    case "advanced":
      return {
        ...base,
        event: { ...close, interval: "1h" },
        logic: "OR",
        children: [{ ...movement, change: "1" }, lower],
      }
    case "conflict-mobile":
      return {
        ...base,
        event: leaf({ operator: "crossAbove", price: "97000" }),
        children: [movement],
      }
    case "event-time":
      return { ...base, event: close, children: [level] }
    case "event-wait":
    case "event-skipped":
      return { ...base, event: close, children: [movement] }
    case "waiting":
      return { ...base, children: [{ ...movement, interval: "1h" }, lower] }
    case "missing":
      return {
        ...base,
        children: [
          { ...movement, change: "5" },
          { ...level, price: "680" },
        ],
      }
    case "not":
    case "not-unknown":
      return {
        ...base,
        logic: "OR",
        not: true,
        children: [{ ...movement, not: true }, level],
      }
    case "and-false":
      return { ...base, event: close }
    case "or-true":
      return { ...base, event: close, logic: "OR", children: [movement, lower] }
    case "contradictory":
      return {
        ...base,
        children: [level, leaf({ operator: "lt", price: "95000" })],
      }
    case "always":
    case "always-event":
      return {
        ...base,
        event: scenario === "always-event" ? close : undefined,
        logic: "OR",
        children: [level, leaf({ operator: "lte", price: "97000" })],
      }
    case "repeated":
      return { ...base, children: [level, { ...level, id: "second" }] }
    case "cooldown":
      return levelRule("96500", "lt")
    default:
      return levelRule("96500", "touch")
  }
}

// Each snapshot belongs to one exact draft. Never apply old evidence after an edit.
export function fixturePreview(
  scenario: string,
  rule: Rule,
  lang: AppLocale
): Preview | undefined {
  if (JSON.stringify(rule) !== JSON.stringify(fixtureRule(scenario))) return
  const vi = lang === "vi"
  const price =
    scenario === "missing"
      ? 695
      : scenario === "event-time"
        ? 97100
        : scenario.startsWith("event-")
          ? 98700
          : 96320
  const time =
    scenario === "missing"
      ? "14:31 UTC"
      : scenario.startsWith("event-")
        ? "16:05 UTC"
        : "16:00 UTC"
  const quote = (result: Result) => ({
    result,
    detail: (vi ? "Giá " : "Price ") + priceText(price, lang),
  })
  const move = (result: Result) => ({
    result,
    detail: vi ? "+1,24% · 5m" : "+1.24% · 5m",
  })
  const close = {
    result: true,
    detail:
      rule.event?.interval +
      (vi ? " · Đã xác nhận đóng nến" : " close · Confirmed"),
  }
  const missing = {
    result: null,
    detail: vi
      ? "Thiếu giá đóng 1m tại 15:55 UTC · 5m trước"
      : "No 1m close at 15:55 UTC · 5m ago",
  }
  const snapshot = (
    status: Preview["status"],
    rows: Preview["rows"],
    before: Result,
    after = before
  ): Preview => ({
    price,
    time,
    status,
    eventTime: scenario.startsWith("event-"),
    rows,
    groups: { root: { before, after } },
  })
  switch (scenario) {
    case "nested":
      return {
        ...snapshot(
          "next",
          { close, price: quote(true), move: move(false), first: quote(false) },
          true
        ),
        groups: {
          root: { before: true, after: true },
          filters: { before: false, after: true },
        },
      }
    case "advanced":
      return snapshot(
        "next",
        { close, move: move(true), price: quote(true) },
        true
      )
    case "conflict-mobile":
      return snapshot(
        "event",
        { first: quote(false), move: move(false) },
        false
      )
    case "event-time":
      return snapshot("trigger", { close, price: quote(true) }, true)
    case "event-wait":
    case "event-skipped":
      return snapshot(
        scenario === "event-wait" ? "pending" : "skipped",
        {
          close,
          move: {
            result: null,
            detail: vi ? "Chờ đóng nến 1m" : "1m close pending",
            skippedDetail: vi ? "Thiếu giá đóng 1m" : "1m close missing",
          },
        },
        null
      )
    case "waiting":
      return snapshot(
        "waiting",
        {
          move: {
            result: null,
            detail: vi
              ? "Thiếu mốc 15:00 UTC · 1h trước"
              : "1h reference price missing · 15:00 UTC",
          },
          price: quote(true),
        },
        null
      )
    case "missing":
      return snapshot(
        "waiting",
        {
          move: {
            result: null,
            detail: vi
              ? "Thiếu giá đóng 1m tại 14:26 UTC · 5m trước"
              : "No 1m close at 14:26 UTC · 5m ago",
          },
          price: quote(true),
        },
        null
      )
    case "not":
      return snapshot(
        "conditions",
        { move: move(true), price: quote(false) },
        true,
        false
      )
    case "not-unknown":
      return snapshot("waiting", { move: missing, price: quote(false) }, null)
    case "and-false":
      return snapshot(
        "conditions",
        { close, move: missing, price: quote(false) },
        false
      )
    case "or-true":
      return snapshot(
        "trigger",
        { close, move: missing, price: quote(true) },
        true
      )
    case "contradictory":
      return {
        ...snapshot(
          "conditions",
          { price: quote(false), first: quote(false) },
          false
        ),
        issue: "contradictory",
      }
    case "always":
    case "always-event":
      return {
        ...snapshot(
          "next",
          { close, price: quote(false), first: quote(true) },
          true
        ),
        issue: "always",
      }
    case "repeated":
      return snapshot(
        "conditions",
        { price: quote(false), second: quote(false) },
        false
      )
  }
}
