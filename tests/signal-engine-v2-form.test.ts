import { expect, it } from "vitest"
import { monitorForm, validParameter } from "@/app/lib/signal-engine/v2"

it("accepts pinned parameter order and enforces step, bounds and the locked M15 bar count", () => {
  const fields = [
    { name: "buffer", unit: "ATR", min: 0.2, max: 0.5, step: 0.05 },
    { name: "tolerance", unit: "ATR", min: 0.05, max: 0.5, step: 0.05 },
    { name: "bars", unit: "M15", min: 1, max: 6, step: 1, fixed: 3 },
  ]
  const form = { digest: "a".repeat(64), fields }
  const parsed = monitorForm.parse(form)
  expect(
    ["0.20", "0.30", "0.50"].every((v) => validParameter(v, parsed.fields[0]))
  ).toBe(true)
  expect(
    ["", "0.1", "0.21", "5e-1", "0.55"].some((v) =>
      validParameter(v, parsed.fields[0])
    )
  ).toBe(false)
  expect(
    monitorForm.safeParse({
      ...form,
      fields: [fields[0], fields[0], fields[2]],
    }).success
  ).toBe(false)
  expect(
    monitorForm.safeParse({
      ...form,
      fields: [fields[0], fields[1], { ...fields[2], fixed: 7 }],
    }).success
  ).toBe(false)
})

it("never presents an expired or stale Entry as available", async () => {
  const { signalSnapshot } = await import("@/app/lib/signal-engine/v2")
  const now = Date.now()
  const at = (ms: number) => new Date(now + ms).toISOString()
  const parse = (age: number, end: number) =>
    signalSnapshot.parse({
      stream: "BINANCE_SPOT/BTCUSDT/LAST",
      tasks: [],
      background: false,
      autoSend: false,
      assessment: {
        scope: crypto.randomUUID(),
        version: 2,
        gate: "VERIFIED_AT_REVIEW",
        until: at(90000),
        scenarios: {},
        evidence: [],
        entry: {
          status: "AVAILABLE",
          revision: 1,
          confirmed: at(-30000),
          entryUntil: at(end),
          until: at(90000),
          lastObservation: at(-age),
          lower: "1",
          upper: "2",
          stop: "0.9",
          targets: ["3"],
        },
      },
    }).assessment?.entry?.status
  expect(parse(15000, 45000)).toBe("UNKNOWN")
  expect(parse(1000, -2000)).toBe("UNKNOWN")
  expect(parse(1000, 45000)).toBe("AVAILABLE")
})
