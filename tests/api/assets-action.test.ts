import { beforeEach, describe, expect, it, vi } from "vitest"

const { fetchAuthenticated } = vi.hoisted(() => ({
  fetchAuthenticated: vi.fn(),
}))

vi.mock("@/app/api/auth/action", () => ({ fetchAuthenticated }))

import { getAssets } from "@/app/api/assets/action"

describe("getAssets catalog lookup boundary", () => {
  beforeEach(() => {
    fetchAuthenticated.mockReset()
  })

  it("sends only the published name/symbol search to the read-only assets endpoint", async () => {
    const response = { content: [], totalPages: 0 }
    fetchAuthenticated.mockResolvedValue(response)

    await expect(
      getAssets({
        filter:
          "(containsIgnoreCase(name,'Silver') or containsIgnoreCase(symbol,'Silver'))",
        page: 0,
        size: 20,
        sort: [{ field: "name", direction: "asc" }],
      })
    ).resolves.toBe(response)

    expect(fetchAuthenticated).toHaveBeenCalledTimes(1)
    const [path, options] = fetchAuthenticated.mock.calls[0]
    const request = new URL(path, "https://api.example.test")

    expect(request.pathname).toBe("/assets")
    expect(request.searchParams.get("$filter")).toBe(
      "(containsIgnoreCase(name,'Silver') or containsIgnoreCase(symbol,'Silver'))"
    )
    expect(request.searchParams.get("page")).toBe("0")
    expect(request.searchParams.get("size")).toBe("20")
    expect(request.searchParams.get("sort")).toBe("name,asc")
    expect(request.searchParams.has("workspaceId")).toBe(false)
    expect(request.pathname).not.toMatch(/watchlist|workspace/i)
    expect(options).toBeUndefined()
  })
})
