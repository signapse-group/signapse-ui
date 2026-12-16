import { afterEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

const { authHeaders, requestLocale, traceContext } = vi.hoisted(() => ({
  authHeaders: vi.fn(async () => ({ Authorization: "Bearer server-secret" })),
  requestLocale: vi.fn(async () => "vi"),
  traceContext: vi.fn(),
}))

vi.mock("@/app/api/auth/action", () => ({
  getBackendAuthHeaders: authHeaders,
}))
vi.mock("@/app/lib/i18n/server", () => ({
  getRequestLocale: requestLocale,
}))
vi.mock("@/app/lib/observability/server", () => ({
  injectTraceContextForBackend: traceContext,
}))

import { GET as getImage } from "@/app/api/personal-notes/images/[id]/route"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  authHeaders.mockClear()
  requestLocale.mockClear()
  traceContext.mockClear()
})

describe("personal note private image proxy", () => {
  it("serves private images without caching or exposing auth headers", async () => {
    vi.stubEnv("API_BASE_URL", "https://api.example.test")
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([137, 80, 78, 71]), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)
    const request = new NextRequest(
      "https://dashboard.example.test/api/personal-notes/images/42"
    )

    const response = await getImage(request, {
      params: Promise.resolve({ id: "42" }),
    })

    expect(response.status).toBe(200)
    expect(response.headers.get("Cache-Control")).toBe("private, no-store")
    expect(response.headers.get("Content-Type")).toBe("image/png")
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff")
    expect(response.headers.get("Authorization")).toBeNull()
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      "https://api.example.test/me/notes/images/42"
    )
  })

  it("rejects invalid IDs before making a backend request", async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal("fetch", fetchMock)
    const response = await getImage(
      new NextRequest(
        "https://dashboard.example.test/api/personal-notes/images/nope"
      ),
      { params: Promise.resolve({ id: "nope" }) }
    )

    expect(response.status).toBe(404)
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
