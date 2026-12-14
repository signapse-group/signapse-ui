import { beforeEach, describe, expect, it, vi } from "vitest"

import SignInPage from "@/app/[lang]/(auth)/sign-in/[[...sign-in]]/page"
import SignUpPage from "@/app/[lang]/(auth)/sign-up/[[...sign-up]]/page"

const { auth, isDevAuthModeEnabled } = vi.hoisted(() => ({
  auth: vi.fn(),
  isDevAuthModeEnabled: vi.fn(),
}))
vi.mock("@/app/[lang]/(auth)/auth-panel", () => ({ AuthPanel: vi.fn() }))
vi.mock("@clerk/nextjs/server", () => ({ auth }))
vi.mock("next/navigation", () => ({
  redirect: (href: string) => {
    throw new Error(`redirect:${href}`)
  },
}))
vi.mock("@/app/lib/dev-auth-mode", () => ({ isDevAuthModeEnabled }))

describe.each([
  ["sign-in", SignInPage],
  ["sign-up", SignUpPage],
] as const)("%s route", (mode, Page) => {
  beforeEach(() => {
    auth.mockResolvedValue({ isAuthenticated: false })
    isDevAuthModeEnabled.mockReturnValue(false)
  })
  it.each(["vi", "en"])("keeps the %s dashboard destination", async (lang) => {
    const page = await Page({ params: Promise.resolve({ lang }) })
    expect(page.props).toMatchObject({ mode, dashboardHref: `/${lang}` })
  })
  it("redirects signed-in visitors", async () => {
    auth.mockResolvedValue({ isAuthenticated: true })
    await expect(
      Page({ params: Promise.resolve({ lang: "vi" }) })
    ).rejects.toThrow("redirect:/vi")
  })
  it("skips Clerk when dev auth is disabled", async () => {
    isDevAuthModeEnabled.mockReturnValue(true)
    await expect(
      Page({ params: Promise.resolve({ lang: "en" }) })
    ).rejects.toThrow("redirect:/en")
    expect(auth).not.toHaveBeenCalled()
  })
})
