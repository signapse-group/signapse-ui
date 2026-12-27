// @vitest-environment jsdom
import { afterEach, it, expect, vi } from "vitest"
import { act, render, cleanup } from "@testing-library/react"
import { BoundaryTime } from "@/app/[lang]/(main)/market-charts/alerts/conditions/boundary-time"
import {
  previewSchema,
  previewFor,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/reading"
import {
  singleRule,
  validRule,
  leaf,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/model"
import {
  encodeRule,
  decodeRule,
} from "@/app/[lang]/(main)/market-charts/alerts/contract"
import { priceMarks } from "@/app/[lang]/(main)/market-charts/alerts/chart-alerts"
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const at = "2026-12-27T10:00:00Z"
const next = "2026-12-27T10:00:02Z"
function response(timing: object, value = "FALSE") {
  return previewSchema.parse({
    draftId: crypto.randomUUID(),
    revision: 2,
    errors: [],
    warnings: [],
    current: {
      evaluatedAt: at,
      reason: value === "UNKNOWN" ? "MISSING_DATA" : "WAITING",
      sequence: 4,
      phase: "LIVE",
      whenStatus: "WAITING",
      result: value,
      trueLeaves: 0,
      totalLeaves: 1,
      nodes: [{ id: "C1", value, beforeNot: value, timing }],
    },
  })
}
it("keeps an unknown window distinct from a confirmed empty schedule and strips private data", () => {
  const rule = singleRule({ operator: "upcoming" })
  const unknown = previewFor(
    response({ unavailable: "INCOMPLETE", provider: "private" }, "UNKNOWN"),
    rule,
    "en"
  )
  expect(unknown.rows.first.detail).toContain("Incomplete coverage")
  expect(unknown.outcome).toBeNull()
  expect(validRule(rule, unknown)).toBe(true)
  expect(previewFor(response({}), rule, "en").rows.first.detail).toContain(
    "No upcoming releases"
  )
  expect(JSON.stringify(unknown)).not.toContain("private")
})
it("counts down to the producer boundary without claiming a new result on the client", () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(at))
  const rule = singleRule({ operator: "withinLast" })
  const view = previewFor(
    response({
      detectedAt: at,
      occurredAt: "2026-12-27T09:35:00Z",
      nextEvaluationAt: next,
      endsAt: "2026-12-27T10:15:00Z",
    }),
    rule,
    "en"
  )
  expect(view.rows.first.detail).toMatch(/Occurred .*Detected/)
  const { container } = render(
    <BoundaryTime lang="en" at={view.rows.first.boundary} />
  )
  expect(container).toHaveTextContent("00:00:02")
  act(() => vi.advanceTimersByTime(2000))
  expect(container).toBeEmptyDOMElement()
})
it("preserves the XAUUSD expression and projects only the 4500 crossing", () => {
  const rule = {
    logic: "AND" as const,
    not: false,
    event: leaf({ id: "C1", operator: "crossAbove", price: "4500" }),
    children: [
      {
        logic: "OR" as const,
        not: false,
        id: "group",
        children: [
          leaf({ id: "C2", operator: "withinLast" }),
          leaf({ id: "C3", operator: "recentlyReleased", duration: "10" }),
        ],
      },
      leaf({ id: "C4", operator: "upcoming", duration: "30", not: true }),
    ],
  }
  const saved = encodeRule(rule)
  expect(encodeRule(decodeRule(saved))).toEqual(saved)
  expect(priceMarks(decodeRule(saved))).toEqual([
    { price: "4500", target: { id: "C1", field: "price" } },
  ])
  const sample = response({})
  const issue = { code: "ALWAYS_TRUE", path: "condition.state" }
  expect(
    validRule(rule, previewFor({ ...sample, warnings: [issue] }, rule, "en"))
  ).toBe(true)
  const states = { ...rule, event: undefined }
  expect(
    validRule(states, previewFor({ ...sample, errors: [issue] }, states, "en"))
  ).toBe(false)
  expect(
    validRule(
      rule,
      previewFor(
        { ...sample, errors: [{ ...issue, code: "TIME_CONFLICT" }] },
        rule,
        "en"
      )
    )
  ).toBe(false)
})
