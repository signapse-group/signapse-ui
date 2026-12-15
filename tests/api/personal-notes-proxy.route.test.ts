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

import { PUT } from "@/app/api/personal-notes/[id]/route"
import { GET as getImage } from "@/app/api/personal-notes/images/[id]/route"

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  authHeaders.mockClear()
  requestLocale.mockClear()
  traceContext.mockClear()
})

describe("personal note private API proxies", () => {
  it("forwards multipart updates with server-side auth and the active locale", async () => {
    vi.stubEnv("API_BASE_URL", "https://api.example.test")
    const upstreamNote = {
      id: 3,
      title: null,
      content: [{ type: "p", children: [{ text: "Updated" }] }],
      contentSchemaVersion: 1,
      createdDate: "2026-12-15T00:00:00Z",
      lastModifiedDate: "2026-12-15T00:01:00Z",
    }
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(upstreamNote), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    )
    vi.stubGlobal("fetch", fetchMock)
    const formData = new FormData()
    formData.append(
      "request",
      new Blob([JSON.stringify({ content: [], contentSchemaVersion: 1 })], {
        type: "application/json",
      }),
      "request.json"
    )
    formData.append(
      "images",
      new Blob([new Uint8Array([1, 2, 3])]),
      "image.png"
    )
    const request = new NextRequest(
      "https://dashboard.example.test/api/personal-notes/3",
      { method: "PUT", body: formData }
    )

    const response = await PUT(request, {
      params: Promise.resolve({ id: "3" }),
    })

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual(upstreamNote)
    expect(fetchMock).toHaveBeenCalledOnce()
    const [target, options] = fetchMock.mock.calls[0] as [URL, RequestInit]
    expect(String(target)).toBe("https://api.example.test/me/notes/3")
    expect(options.method).toBe("PUT")
    expect(options.headers).toMatchObject({
      Accept: "application/json",
      "Accept-Language": "vi",
      Authorization: "Bearer server-secret",
    })
    expect((options.headers as Record<string, string>)["Content-Type"]).toMatch(
      /^multipart\/form-data; boundary=/
    )
    expect(response.headers.get("Authorization")).toBeNull()
  })

  it("serves private note images without caching or exposing auth headers", async () => {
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
