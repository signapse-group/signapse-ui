import { NextRequest } from "next/server"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/api/auth/action", () => ({
  getBackendAuthHeaders: vi.fn(async () => ({
    Authorization: "Bearer fixture",
  })),
}))

vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: vi.fn(async () => "en"),
}))

vi.mock("@/app/lib/observability/server", () => ({
  injectTraceContextForBackend: vi.fn(),
}))

import { GET } from "@/app/api/personal-notes/images/[id]/route"

const originalApiBaseUrl = process.env.API_BASE_URL
const fetchMock = vi.fn()

beforeEach(() => {
  process.env.API_BASE_URL = "https://api.example.test"
  vi.stubGlobal("fetch", fetchMock)
  fetchMock.mockReset()
})

afterEach(() => {
  vi.unstubAllGlobals()
  if (originalApiBaseUrl === undefined) {
    delete process.env.API_BASE_URL
  } else {
    process.env.API_BASE_URL = originalApiBaseUrl
  }
})

describe("personal note image route", () => {
  it("rejects invalid image IDs before making an upstream request", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/personal-notes/images/0"),
      { params: Promise.resolve({ id: "0" }) }
    )

    expect(response.status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it("proxies owner-scoped private image bytes without caching", async () => {
    fetchMock.mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      })
    )

    const response = await GET(
      new NextRequest("http://localhost/api/personal-notes/images/42"),
      { params: Promise.resolve({ id: "42" }) }
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    expect(response.headers.get("Content-Type")).toBe("image/png")
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff")
    expect([...new Uint8Array(await response.arrayBuffer())]).toEqual([1, 2, 3])
    const [url, options] = fetchMock.mock.calls[0] ?? []
    expect(String(url)).toBe("https://api.example.test/me/notes/images/42")
    expect(options).toMatchObject({
      cache: "no-store",
      headers: {
        Accept: "image/png, image/jpeg",
        Authorization: "Bearer fixture",
      },
    })
  })

  it("rejects upstream content types outside the producer image contract", async () => {
    fetchMock.mockResolvedValue(
      new Response("not an image", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      })
    )

    const response = await GET(
      new NextRequest("http://localhost/api/personal-notes/images/42"),
      { params: Promise.resolve({ id: "42" }) }
    )

    expect(response.status).toBe(502)
  })
})
