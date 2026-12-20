// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import { afterEach, expect, it, vi } from "vitest"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { SignalReviewPolicy } from "@/app/[lang]/(main)/ai-task-configurations/signal-review-policy"
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
it.each([true, false])(
  "restricts updates and handles concurrent edits when update is %s",
  async (canUpdate) => {
    const t = en.aiTaskConfigurations.policy
    const version = {
      version: 1,
      language: "en",
      emphasis: "SUMMARY",
      research: "ADAPTIVE",
    }
    const request = vi
      .fn()
      .mockResolvedValueOnce(Response.json(version))
      .mockResolvedValueOnce(new Response(null, { status: 409 }))
    vi.stubGlobal("fetch", request)
    render(
      <LocalizationProvider dictionary={en} locale="en">
        <SignalReviewPolicy canUpdate={canUpdate} />
      </LocalizationProvider>
    )
    const selects = await screen.findAllByRole("combobox")
    expect(selects).toHaveLength(3)
    expect(request).toHaveBeenCalledTimes(1)
    if (!canUpdate) {
      expect(screen.queryByText(t.save)).toBeNull()
      expect(selects.every((el) => (el as HTMLSelectElement).disabled)).toBe(
        true
      )
      return
    }
    fireEvent.change(selects[0], { target: { value: "vi" } })
    fireEvent.click(screen.getByText(t.save))
    await waitFor(() => expect(screen.getByText(t.conflict)).toBeTruthy())
    expect(JSON.parse(request.mock.calls[1][1].body)).toEqual({
      ...version,
      language: "vi",
    })
  }
)
