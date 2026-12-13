import type { ReactElement, ReactNode } from "react"
import { isValidElement } from "react"
import { beforeEach, describe, expect, it, vi } from "vitest"

const { signIn, signUp, auth, redirect, isDevAuthModeEnabled } = vi.hoisted(
  () => ({
    signIn: vi.fn(),
    signUp: vi.fn(),
    auth: vi.fn(),
    redirect: vi.fn((href: string) => {
      throw new Error(`redirect:${href}`)
    }),
    isDevAuthModeEnabled: vi.fn(),
  })
)

type ClerkElementProps = {
  withSignUp?: boolean
  signUpUrl?: string
  signUpFallbackRedirectUrl?: string
  fallbackRedirectUrl?: string
  forceRedirectUrl?: string
  signInUrl?: string
  signInFallbackRedirectUrl?: string
  appearance?: unknown
  children?: ReactNode
}

vi.mock("@clerk/nextjs", () => ({ SignIn: signIn, SignUp: signUp }))
vi.mock("@clerk/nextjs/server", () => ({ auth }))
vi.mock("next/navigation", () => ({ redirect }))
vi.mock("@/app/lib/dev-auth-mode", () => ({ isDevAuthModeEnabled }))

import SignInPage from "@/app/[lang]/(auth)/sign-in/[[...sign-in]]/page"
import SignUpPage from "@/app/[lang]/(auth)/sign-up/[[...sign-up]]/page"

function findElement(
  node: ReactNode,
  type: unknown
): ReactElement<ClerkElementProps> | undefined {
  if (!isValidElement<ClerkElementProps>(node)) return undefined
  if (node.type === type) return node

  const children = (node.props as { children?: ReactNode }).children
  if (Array.isArray(children)) {
    for (const child of children) {
      const match = findElement(child, type)
      if (match) return match
    }
  }

  return findElement(children, type)
}

describe("localized Clerk authentication routes", () => {
  beforeEach(() => {
    auth.mockResolvedValue({ isAuthenticated: false })
    isDevAuthModeEnabled.mockReturnValue(false)
    redirect.mockClear()
  })

  it.each(["vi", "en"])("links sign-in to sign-up in %s", async (locale) => {
    const page = await SignInPage({ params: Promise.resolve({ lang: locale }) })
    const element = findElement(page, signIn)

    // Omitting this prop can enable Clerk's combined flow and hide the link.
    expect(element?.props.withSignUp).toBe(false)
    expect(element?.props).toMatchObject({
      signUpUrl: `/${locale}/sign-up`,
      signUpFallbackRedirectUrl: `/${locale}`,
      fallbackRedirectUrl: `/${locale}`,
    })
  })

  it.each(["vi", "en"])(
    "uses Clerk's default sign-up and continues to the %s dashboard",
    async (locale) => {
      const page = await SignUpPage({
        params: Promise.resolve({ lang: locale }),
      })
      const element = findElement(page, signUp)

      expect(element?.props).toMatchObject({
        forceRedirectUrl: `/${locale}`,
        signInUrl: `/${locale}/sign-in`,
        signInFallbackRedirectUrl: `/${locale}`,
      })
      expect(element?.props.appearance).toBeUndefined()
    }
  )

  it("redirects an already signed-in visitor to the same-language dashboard", async () => {
    auth.mockResolvedValue({ isAuthenticated: true })

    await expect(
      SignUpPage({ params: Promise.resolve({ lang: "vi" }) })
    ).rejects.toThrow("redirect:/vi")
  })
})
