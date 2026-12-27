import { expect, it } from "vitest"
import {
  conditionSchema,
  decodeRule,
  encodeRule,
} from "@/app/[lang]/(main)/market-charts/alerts/contract"
import {
  conditionName,
  singleRule,
  validRule,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"
import { priceMarks } from "@/app/[lang]/(main)/market-charts/alerts/chart-alerts"

const calendar = {
  type: "ECONOMIC_CALENDAR",
  scope: "RELATED_TO_ASSET",
  impacts: ["HIGH"],
}
it.each([
  { type: "MARKET_EVENT", operator: "NEW_EVENT" },
  { type: "MARKET_EVENT", operator: "WITHIN_LAST", minutes: 1440 },
  { ...calendar, operator: "BEFORE_RELEASE", minutes: 1 },
  { ...calendar, operator: "RELEASED" },
  { ...calendar, operator: "UPCOMING", minutes: 10 },
  {
    ...calendar,
    operator: "RECENTLY_RELEASED",
    minutes: 67,
    scope: "SELECTED_CURRENCIES",
    currencies: ["USD", "VND", "WORLD"],
    impacts: ["MEDIUM", "LOW"],
  },
  {
    ...calendar,
    operator: "EVENT_WINDOW",
    beforeMinutes: 0,
    afterMinutes: 1440,
  },
  {
    ...calendar,
    operator: "EVENT_WINDOW",
    beforeMinutes: 1440,
    afterMinutes: 0,
  },
])("round-trips $operator with no price or irrelevant fields", (input) => {
  const rule = decodeRule(conditionSchema.parse(input))
  expect(validRule(rule)).toBe(true)
  expect(priceMarks(rule)).toEqual([])
  expect(conditionName(rule, "XAUUSD", "en")).toBe("XAUUSD · 1 condition")
  expect(encodeRule(rule)).toEqual(input)
})
it("rejects invalid scopes, empty filters, foreign fields and non-integral windows at the boundary", () => {
  for (const invalid of [
    { scope: "SELECTED_CURRENCIES" },
    { scope: "SELECTED_CURRENCIES", currencies: ["ABC"] },
    { scope: "SELECTED_CURRENCIES", currencies: ["USD", "USD"] },
    { impacts: [] },
    { impacts: ["HIGH", "HIGH"] },
    { currencies: ["USD"] },
    { price: 1 },
    { minutes: 0 },
    { minutes: 1441 },
    { minutes: 1.5 },
  ]) {
    expect(
      conditionSchema.safeParse({
        ...calendar,
        operator: "UPCOMING",
        minutes: 15,
        ...invalid,
      }).success
    ).toBe(false)
  }
  expect(
    conditionSchema.safeParse({
      ...calendar,
      operator: "EVENT_WINDOW",
      beforeMinutes: 0,
      afterMinutes: 0,
    }).success
  ).toBe(false)
  for (const duration of ["", "1e2", "0", "1.1", "1441", "-1"]) {
    const rule = singleRule({ operator: "withinLast", duration })
    expect(validRule(rule)).toBe(false)
    expect(() => encodeRule(rule)).toThrow()
  }
})
