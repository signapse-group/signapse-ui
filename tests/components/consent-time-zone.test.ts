import { expect, it, vi } from "vitest"
import { getRequestTimeZone } from "@/app/lib/i18n/time-zone-server"
const state = vi.hoisted(() => ({
  dest: "document",
  site: "same-origin",
  allowed: false,
  read: vi.fn(() => ({ value: "Asia/Ho_Chi_Minh" })),
}))
vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({ "sec-fetch-dest": state.dest, "sec-fetch-site": state.site }),
  cookies: async () => ({
    has: (name: string) => name === "signapse-pref-generation" && state.allowed,
    get: state.read,
  }),
}))
it("uses UTC until the consent bridge enables same-origin time zone refresh", async () => {
  const fallback = { timeZone: "UTC", known: false }
  state.allowed = true
  expect(await getRequestTimeZone()).toEqual(fallback)
  state.dest = "empty"
  state.site = "cross-site"
  expect(await getRequestTimeZone()).toEqual(fallback)
  state.site = "same-origin"
  state.allowed = false
  expect(await getRequestTimeZone()).toEqual(fallback)
  expect(state.read).not.toHaveBeenCalled()
  state.allowed = true
  expect(await getRequestTimeZone()).toEqual({
    timeZone: "Asia/Ho_Chi_Minh",
    known: true,
  })
  expect(state.read).toHaveBeenCalledWith("signapse-browser-time-zone")
})
