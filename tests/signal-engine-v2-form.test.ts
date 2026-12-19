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
