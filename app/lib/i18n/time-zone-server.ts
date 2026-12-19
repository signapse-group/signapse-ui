import "server-only"

import { cookies, headers } from "next/headers"

import { BROWSER_TIME_ZONE_COOKIE, normalizeTimeZone } from "./time-zone"

export async function getRequestTimeZone() {
  const cookieStore = await cookies()
  // Never restore optional state on initial entry before the DEV bridge has answered.
  // Next removes internal Flight headers before exposing headers() to the app.
  const request = await headers()
  const enabled =
    request.get("sec-fetch-dest") === "empty" &&
    request.get("sec-fetch-site") === "same-origin" &&
    cookieStore.has("signapse-pref-generation")
  const cookieValue = enabled
    ? cookieStore.get(BROWSER_TIME_ZONE_COOKIE)?.value
    : undefined
  const timeZone = normalizeTimeZone(cookieValue)

  return {
    timeZone,
    known: Boolean(cookieValue && cookieValue === timeZone),
  }
}
