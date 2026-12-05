import { beforeEach, describe, expect, it, vi } from "vitest"

const { getAssets } = vi.hoisted(() => ({ getAssets: vi.fn() }))

vi.mock("@/app/api/assets/action", () => ({ getAssets }))

import { GET } from "@/app/api/assets/route"

describe("asset catalog browser endpoint", () => {
  beforeEach(() => {
    getAssets.mockReset()
  })

  it("uses only the common name/symbol catalog search and keeps results private", async () => {
    const page = { content: [{ id: 42, name: "Gold", symbol: "XAU" }] }
    getAssets.mockResolvedValue(page)

    const response = await GET(
      new Request("https://dashboard.example.test/api/assets?query=Gold")
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("no-store")
    await expect(response.json()).resolves.toEqual(page)
    expect(getAssets).toHaveBeenCalledTimes(1)
    expect(getAssets).toHaveBeenCalledWith({
      filter:
        "(containsIgnoreCase(name,'Gold') or containsIgnoreCase(symbol,'Gold'))",
      page: 0,
      size: 2000,
      sort: [{ field: "name", direction: "asc" }],
    })
  })

  it("rejects a missing search without making a catalog request", async () => {
    const response = await GET(
      new Request("https://dashboard.example.test/api/assets?query=%20")
    )

    expect(response.status).toBe(400)
    expect(getAssets).not.toHaveBeenCalled()
  })

  it.each([401, 403, 503])("preserves upstream HTTP %i", async (status) => {
    getAssets.mockRejectedValueOnce(
      Object.assign(new Error("Synthetic upstream error"), { status })
    )

    const response = await GET(
      new Request("https://dashboard.example.test/api/assets?query=Gold")
    )

    expect(response.status).toBe(status)
    await expect(response.text()).resolves.toBe("")
  })
})
