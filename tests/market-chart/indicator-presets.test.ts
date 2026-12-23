import { beforeEach, describe, expect, it, vi } from "vitest"
import { indicatorPresets } from "@/app/api/market-charts/indicator-presets"
import {
  mutationSchema,
  presetSetSchema,
} from "@/app/lib/market-charts/indicator-presets"
const { send } = vi.hoisted(() => ({ send: vi.fn() }))
vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated: send }))
vi.mock("@/app/lib/permissions-server", () => ({
  getCurrentMe: async () => ({ id: 7 }),
}))
const root = "/market-charts/indicator-presets"
const meta = { requestId: crypto.randomUUID(), expectedRevision: 1 }
const config = {
  schemaVersion: 1 as const,
  indicators: [
    {
      id: crypto.randomUUID(),
      name: "RSI" as const,
      visible: false,
      calcParams: [7],
    },
    {
      id: crypto.randomUUID(),
      name: "RSI" as const,
      visible: true,
      calcParams: [14],
    },
  ],
}
const post = { ...meta, op: "create" as const, config, name: "Demo" }
const response = { revision: 2, defaultPresetId: null, presets: [] }
beforeEach(() => {
  send.mockReset().mockResolvedValue(response)
})
describe("indicator preset API", () => {
  it("uses the account endpoint and never sends owner or UI operation keys", async () => {
    await indicatorPresets(7)
    await indicatorPresets(7, post)
    await indicatorPresets(7, {
      ...meta,
      op: "rename",
      presetId: 9,
      name: "Test",
    })
    await indicatorPresets(7, { ...meta, op: "update", presetId: 9, config })
    await indicatorPresets(7, { ...meta, op: "default", presetId: null })
    await indicatorPresets(7, { ...meta, op: "delete", presetId: 9 })
    expect(
      send.mock.calls.map(([path, o]) => [
        path,
        o.method,
        o.body && JSON.parse(o.body),
      ])
    ).toEqual([
      [root, "GET", undefined],
      [root, "POST", { ...meta, name: "Demo", config }],
      [root + "/9", "PATCH", { ...meta, name: "Test" }],
      [root + "/9", "PATCH", { ...meta, config }],
      [root + "/default", "PUT", { ...meta, presetId: null }],
      [
        root + "/9?expectedRevision=1&requestId=" + meta.requestId,
        "DELETE",
        undefined,
      ],
    ])
  })
  it("refuses a stale account and invalid indicator lists before sending", async () => {
    expect(await indicatorPresets(8, post)).toEqual({ error: "session" })
    for (const indicators of [
      [config.indicators[0], config.indicators[0]],
      Array.from({ length: 31 }, () => ({
        ...config.indicators[0],
        id: crypto.randomUUID(),
      })),
    ]) {
      expect(
        await indicatorPresets(7, {
          ...post,
          config: { ...config, indicators },
        })
      ).toEqual({ error: "invalid" })
    }
    expect(send).not.toHaveBeenCalled()
  })
  it("retains order, hidden studies and decimal multipliers", () => {
    const indicators = [
      ...config.indicators,
      ...[
        ["BOLL", [20, 2.5]],
        ["ATR", [14]],
        ["PVT", []],
        ["ICHIMOKU", [9, 26, 52, 26]],
      ].map(([name, calcParams]) => ({
        id: crypto.randomUUID(),
        visible: true,
        name,
        calcParams,
      })),
    ]
    const example = { ...post, config: { ...config, indicators } }
    expect(mutationSchema.parse(example)).toEqual(example)
    expect(
      presetSetSchema.safeParse({ ...response, defaultPresetId: 99 }).success
    ).toBe(false)
  })
  it("retries with identical mutation and reads the current collection after replay", async () => {
    send
      .mockRejectedValueOnce({ status: 503, retryAfter: "0" })
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ ...response, revision: 4 })
    expect(await indicatorPresets(7, post)).toEqual({
      data: { ...response, revision: 4 },
    })
    expect(send.mock.calls[1]).toEqual(send.mock.calls[0])
    expect(send.mock.calls[2][1].method).toBe("GET")
  })
  it.each([
    [401, undefined, "session"],
    [403, undefined, "denied"],
    [409, "PRESET_REVISION_CONFLICT", "conflict"],
    [409, "PRESET_NAME_CONFLICT", "duplicate"],
    [404, undefined, "missing"],
  ])("handles %i %s", async (status, code, error) => {
    send.mockRejectedValueOnce({ status, code })
    expect(await indicatorPresets(7, post)).toEqual({ error })
    expect(send).toHaveBeenCalledTimes(1)
  })
})
