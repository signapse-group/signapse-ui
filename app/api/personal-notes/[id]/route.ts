import { NextRequest, NextResponse } from "next/server"

import { getBackendAuthHeaders } from "@/app/api/auth/action"
import { getRequestLocale } from "@/app/lib/i18n/server"
import { injectTraceContextForBackend } from "@/app/lib/observability/server"

export async function PUT(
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

  const contentType = request.headers.get("content-type")
  if (
    !contentType?.toLowerCase().startsWith("multipart/form-data; boundary=")
  ) {
    return new NextResponse(null, { status: 415 })
  }

  const baseUrl = process.env.API_BASE_URL
  if (!baseUrl || !request.body) {
    return new NextResponse(null, { status: baseUrl ? 400 : 502 })
  }

  try {
    const locale = await getRequestLocale()
    const authHeaders = await getBackendAuthHeaders()
    const url = new URL(`/me/notes/${id}`, baseUrl)
    const headers: Record<string, string> = {
      Accept: "application/json",
      "Accept-Language": locale,
      "Content-Type": contentType,
      ...authHeaders,
    }
    injectTraceContextForBackend(headers, url.toString(), baseUrl)

    const response = await fetch(url, {
      method: "PUT",
      cache: "no-store",
      headers,
      body: request.body,
      signal: request.signal,
      duplex: "half",
      opentelemetry: {
        ignore: true,
        propagateContext: false,
      },
    } as RequestInit)

    const responseHeaders = new Headers({ "Cache-Control": "no-store" })
    for (const name of [
      "content-type",
      "content-language",
      "vary",
      "retry-after",
    ]) {
      const value = response.headers.get(name)
      if (value) responseHeaders.set(name, value)
    }

    return new NextResponse(response.body, {
      status: response.status,
      headers: responseHeaders,
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
