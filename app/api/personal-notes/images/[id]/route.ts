import { NextRequest, NextResponse } from "next/server"

import { getBackendAuthHeaders } from "@/app/api/auth/action"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { injectTraceContextForBackend } from "@/app/lib/observability/server"

const PERSONAL_NOTE_IMAGE_TYPES = new Set(["image/png", "image/jpeg"])

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params
  if (
    !/^\d+$/.test(id) ||
    !Number.isSafeInteger(Number(id)) ||
    Number(id) <= 0
  ) {
    return new NextResponse(null, { status: 404 })
  }

  const baseUrl = process.env.API_BASE_URL
  if (!baseUrl) return new NextResponse(null, { status: 502 })

  try {
    const locale = await getRequestLocale()
    const authHeaders = await getBackendAuthHeaders()
    const url = new URL(`/me/notes/images/${id}`, baseUrl)
    const headers: Record<string, string> = {
      Accept: "image/png, image/jpeg",
      "Accept-Language": locale,
      ...authHeaders,
    }
    injectTraceContextForBackend(headers, url.toString(), baseUrl)

    const response = await fetch(url, {
      cache: "no-store",
      headers,
      signal: request.signal,
      opentelemetry: {
        ignore: true,
        propagateContext: false,
      },
    })

    if (!response.ok) {
      return new NextResponse(null, { status: response.status })
    }

    const contentType = response.headers
      .get("content-type")
      ?.split(";", 1)[0]
      .toLowerCase()
    if (
      !contentType ||
      !PERSONAL_NOTE_IMAGE_TYPES.has(contentType) ||
      !response.body
    ) {
      return new NextResponse(null, { status: 502 })
    }

    return new NextResponse(response.body, {
      status: 200,
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": "inline",
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
      },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
