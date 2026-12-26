import { ClerkProvider } from "@clerk/nextjs"
import { notFound } from "next/navigation"
import { Geist, Geist_Mono } from "next/font/google"
import NextTopLoader from "nextjs-toploader"
import type { Metadata } from "next"

import "../globals.css"

import { getDictionary, hasLocale } from "@/app/lib/i18n/dictionaries"
import { clerkLocalizations } from "@/app/lib/i18n/clerk-localization"
import { SUPPORTED_APP_LOCALES } from "@/app/lib/i18n/config"
import { isP0FixtureModeEnabled } from "@/app/lib/dev-auth-mode"
import { cn } from "@/lib/utils"
import { Providers } from "@/components/providers"
import { CookieSettings } from "@/components/cookie-settings"

const fontSans = Geist({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
})

const fontMono = Geist_Mono({
  subsets: ["latin", "latin-ext"],
  variable: "--font-mono",
})

export const metadata: Metadata = {
  title: "Signapse - Market Intelligence Platform",
  description: "Real-time market data visualization and analysis",
  robots: { index: false, follow: false },
  icons: {
    icon: "/favicon.svg",
  },
}

export async function generateStaticParams() {
  return SUPPORTED_APP_LOCALES.map((lang) => ({ lang }))
}

export default async function RootLayout({
  children,
  params,
}: Readonly<{
  children: React.ReactNode
  params: Promise<{ lang: string }>
}>) {
  const { lang } = await params

  if (!hasLocale(lang)) {
    notFound()
  }

  const dictionary = await getDictionary(lang)
  const p0FixtureMode = isP0FixtureModeEnabled()
  const appProviders = (
    <Providers locale={lang} dictionary={dictionary}>
      {p0FixtureMode ? (
        children
      ) : (
        <CookieSettings locale={lang} copy={dictionary.cookies}>
          {children}
        </CookieSettings>
      )}
    </Providers>
  )

  return (
    <html
      lang={lang}
      suppressHydrationWarning
      className={cn(
        "h-screen antialiased",
        fontMono.variable,
        "font-sans",
        fontSans.variable
      )}
    >
      <body className="flex h-screen flex-col supports-[-webkit-touch-callout:none]:relative">
        <NextTopLoader color="var(--primary)" showSpinner={false} height={3} />
        {p0FixtureMode ? (
          appProviders
        ) : (
          <ClerkProvider localization={clerkLocalizations[lang]}>
            {appProviders}
          </ClerkProvider>
        )}
      </body>
    </html>
  )
}
