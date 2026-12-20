import { describe, expect, it } from "vitest"
import { writes } from "@/app/lib/signal-engine/builder"

describe("private builder boundary", () => {
  const id = "11111111-1111-4111-a111-111111111111"
  const edit = {
    workspaceId: 1,
    assetId: 2,
    id,
    baseVersion: 1,
    source: "ASK",
    data: {
      strategy: id,
      drawing: id,
      drawingVersion: 1,
      setRevision: 1,
      mode: "FOLLOW",
      buffer: "0.3",
      tolerance: "0.2",
      deadline: "2026-12-21T00:00:00Z",
      margin: 10,
      cycles: 2,
      cooldownSeconds: 30,
      destination: null,
      language: "vi",
      sharedOptIn: false,
    },
  }
  it("requires a version and rejects owner overrides", () => {
    const schema = writes.drafts[0]
    expect(schema.safeParse(edit).success).toBe(true)
    expect(schema.safeParse({ ...edit, owner: 2 }).success).toBe(false)
    expect(schema.safeParse({ ...edit, baseVersion: -1 }).success).toBe(false)
  })
  it("blocks a sixth cycle and fixture destination", () => {
    for (const patch of [{ cycles: 6 }, { destination: "fixture-private" }]) {
      expect(
        writes.drafts[0].safeParse({
          ...edit,
          data: { ...edit.data, ...patch },
        }).success
      ).toBe(false)
    }
  })
})
