// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent } from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as vn } from "@/app/lib/i18n/dictionaries/vi"
import { TelegramSignalEnginePreview } from "@/app/[lang]/(main)/telegram/telegram-signal-engine-preview"
vi.mock("@/app/lib/signal-engine/v2", () => ({ signalV2: true }))
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it.each(["en", "vi"] as const)(
  "shows only illustrative V2 route messages in %s without sending",
  async (locale) => {
    const http = vi.fn()
    vi.stubGlobal("fetch", http)
    const dictionary = locale === "vi" ? vn : en
    render(
      <LocalizationProvider locale={locale} dictionary={dictionary}>
        <TelegramSignalEnginePreview
          destinationLabel="Demo"
          languageLabel={locale}
          languageIsoCode={locale}
        />
      </LocalizationProvider>
    )
    fireEvent.click(screen.getByTestId("signal-engine-preview-trigger"))
    expect(await screen.findByText(/NOTIFY ·/)).toBeTruthy()
    expect(screen.getByText(/MONITOR ·/)).toBeTruthy()
    expect(
      screen.getByText(locale === "vi" ? /Đã sửa tay/ : /Edited manually/)
    ).toBeTruthy()
    expect(screen.queryByText(/72\/100/)).toBeNull()
    expect(http).not.toHaveBeenCalled()
  }
)
