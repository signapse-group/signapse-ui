// @vitest-environment jsdom
import { afterEach, it, expect, vi } from "vitest"
import { act, cleanup, renderHook } from "@testing-library/react"
import { fixtureRule } from "@/app/[lang]/(main)/market-charts/alerts/conditions/fixtures"
import {
  previewFor,
  previewSchema,
} from "@/app/[lang]/(main)/market-charts/alerts/conditions/reading"
import { useConditionPreview } from "@/app/[lang]/(main)/market-charts/alerts/conditions/live"
const poll = vi.hoisted(() => vi.fn())
vi.mock("@/app/[lang]/(main)/market-charts/alerts/action", () => ({
  previewAlert: poll,
}))
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})
const at = "2026-12-24T10:05:00Z"
const sample = {
  sequence: 1,
  phase: "LIVE",
  reason: "WAITING",
  evaluatedAt: at,
  whenStatus: "WAITING",
  result: "FALSE",
  trueLeaves: 1,
  totalLeaves: 2,
  price: 96320,
  at,
  nodes: [
    { id: "C1", beforeNot: "FALSE", value: "TRUE", actual: 1.24 },
    { id: "C2", beforeNot: "FALSE", value: "FALSE", actual: 96320 },
    { id: "condition.state", beforeNot: "TRUE", value: "FALSE" },
  ],
}
const data = {
  draftId: crypto.randomUUID(),
  revision: 1,
  source: "Spot",
  errors: [],
  warnings: [],
  current: sample,
}
it("uses the producer outcome for root NOT independently of leaf count and signs", () => {
  const view = previewFor(previewSchema.parse(data), fixtureRule("not"), "en")
  expect(view.rows.move).toMatchObject({ result: true, detail: "1.24% · 5m" })
  expect(view.groups.root).toEqual({ before: true, after: false })
  expect(view.outcome).toBe(false)
  expect(view.status).toBe("conditions")
})
it.each(["PENDING", "SKIPPED", "DECIDED"])(
  "keeps %s pinned to the event close and separates the newer quote",
  (phase) => {
    const current = {
      ...sample,
      price: 99,
      sequence: 2,
      at: "2026-12-24T10:05:01Z",
    }
    const event = {
      ...sample,
      phase,
      deadline: "2026-12-24T10:05:01Z",
      reason:
        phase === "SKIPPED"
          ? "EVENT_TIMEOUT"
          : phase === "DECIDED"
            ? "MATCHED"
            : "MISSING_DATA",
      whenStatus: "OCCURRED",
      price: 101,
      result: phase === "DECIDED" ? "TRUE" : "UNKNOWN",
      nodes: [
        { id: "C1", value: "TRUE", beforeNot: "TRUE", actual: 101, at },
        {
          id: "C2",
          value: "UNKNOWN",
          beforeNot: "UNKNOWN",
          missing: "CLOSE_UNAVAILABLE",
          missingAt: "2026-12-24T10:00:00Z",
        },
      ],
    }
    const view = previewFor(
      previewSchema.parse({ ...data, event, current }),
      fixtureRule("event-wait"),
      "en"
    )
    expect(view.price).toBe(101)
    expect(view.latest?.price).toBe(99)
    expect(view.rows.move.detail).toContain(" · 5m")
    expect(view.rows.move.result).toBeNull()
    expect(view.status).toBe(
      phase === "DECIDED" ? "trigger" : phase.toLowerCase()
    )
  }
)
it("maps nested issues to the affected controls", () => {
  const view = previewFor(
    previewSchema.parse({
      ...data,
      errors: [
        {
          code: "PRICE_CONFLICT",
          path: "condition.state.children[1].children[0]",
        },
      ],
    }),
    fixtureRule("nested"),
    "en"
  )
  expect(view.invalidIds).toEqual(["move"])
  expect(view.issue).toBe("contradictory")
})
it("discards late responses across rule revisions, ignores regressions and stops on close", async () => {
  vi.useFakeTimers()
  let finish!: (value: unknown) => void
  const ready = (sequence: number, price: number) => ({
    kind: "ready",
    sample: { ...data, current: { ...sample, sequence, price } },
  })
  poll
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve
        })
    )
    .mockResolvedValueOnce(ready(4, 90))
    .mockResolvedValueOnce(ready(3, 80))
  const { result, rerender, unmount } = renderHook(
    (rule) => useConditionPreview(5, { assetId: 8, rule }, "en"),
    { initialProps: fixtureRule("not") }
  )
  const advance = (n: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(n)
    })
  await advance(200)
  rerender(fixtureRule("advanced"))
  await advance(200)
  expect(poll.mock.calls[1][2]).toBe(poll.mock.calls[0][2])
  expect(poll.mock.calls[1][3]).toBe(2)
  await act(async () => finish(ready(6, 120)))
  await advance(1000)
  expect(result.current.preview?.price).toBe(90)
  unmount()
  await advance(2000)
  expect(poll).toHaveBeenCalledTimes(3)
})
it("resumes the current reading without restarting the draft or hiding the next Event", async () => {
  vi.useFakeTimers()
  const rule = fixtureRule("event-wait")
  const ready = (sequence: number) => ({
    kind: "ready",
    sample: {
      ...data,
      event: {
        ...sample,
        phase: "SKIPPED",
        reason: "EVENT_TIMEOUT",
        deadline: "2026-12-24T10:05:01Z",
        sequence,
      },
      current: { ...sample, sequence: sequence + 1 },
    },
  })
  poll
    .mockResolvedValueOnce(ready(3))
    .mockResolvedValueOnce(ready(3))
    .mockResolvedValueOnce(ready(5))
  const { result } = renderHook(() =>
    useConditionPreview(5, { assetId: 8, rule }, "en")
  )
  const advance = async (n: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(n)
    })
  await advance(200)
  expect(result.current.preview?.status).toBe("skipped")
  act(() => result.current.followLive?.())
  await advance(1000)
  expect(result.current.preview?.eventTime).toBe(false)
  expect(poll.mock.calls[1].slice(2, 4)).toEqual(poll.mock.calls[0].slice(2, 4))
  await advance(1000)
  expect(result.current.preview?.status).toBe("skipped")
})
it("rejects an incomplete timeout instead of inferring one from elapsed polling time", () => {
  const event = { ...sample, phase: "SKIPPED", reason: "EVENT_TIMEOUT" }
  expect(previewSchema.safeParse({ ...data, event }).success).toBe(false)
  expect(
    previewSchema.safeParse({
      ...data,
      event: { ...event, deadline: at, reason: "WAITING" },
    }).success
  ).toBe(false)
  expect(
    previewSchema.safeParse({
      ...data,
      current: { ...sample, evaluatedAt: undefined },
    }).success
  ).toBe(false)
})
