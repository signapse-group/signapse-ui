// @vitest-environment jsdom
import { StrictMode } from "react"
import { afterEach, beforeEach, vi, it, expect } from "vitest"
import {
  render,
  cleanup,
  screen,
  within,
  waitFor,
  renderHook,
  act,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { TemplateDashboard } from "@/app/[lang]/(main)/telegram/templates/template-dashboard"
import ScheduleTemplateEditor from "@/app/[lang]/(main)/telegram/schedule-template-editor"
import { useScheduleAccess } from "@/app/[lang]/(main)/telegram/schedule-access"
const push = vi.hoisted(() => vi.fn())
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}))
const detail = {
  id: 9,
  revision: 1,
  status: "DRAFT" as const,
  content: { name: "Today", language: "ja", configuration: null },
  schedules: [],
  lastModifiedDate: "2026-12-31T01:00:00Z",
}
const catalog = { variables: [], languages: [{ key: "ja", label: "Japanese" }] }
const response = {
  revision: 1,
  workspaceCount: 0,
  scheduleCount: 0,
  errors: [],
  warnings: [],
  confirmation: "confirmed",
}
vi.mock("@/app/[lang]/(main)/telegram/templates/editor/load-catalog", () => ({
  loadEditorCatalog: async () => catalog,
}))
vi.mock("@/app/api/telegram/templates", () => ({
  getTemplate: vi.fn(async () => ({ data: detail })),
  createTemplate: vi.fn(async () => ({ data: detail })),
  duplicateTemplate: vi.fn(async () => ({ data: detail })),
  getTemplateSamples: vi.fn(async () => ({ errorCode: "REQUEST_FAILED" })),
  saveDraft: vi.fn(),
  copyContent: vi.fn(),
  copyStarter: vi.fn(),
  discardDraft: vi.fn(),
  validateTemplate: vi.fn(async () => ({ data: response })),
  applyTemplate: vi.fn(async () => ({
    data: { ...response, revision: 2, applied: detail.content },
  })),
}))
import {
  duplicateTemplate,
  createTemplate,
  applyTemplate,
} from "@/app/api/telegram/templates"
const owner = {
  accountId: 7,
  permissions: [
    "telegram-template:use",
    "telegram-template:read",
    "telegram-template:update",
    "telegram-template:create",
    "telegram-market-analysis-schedule:create",
  ],
}
const t = en.telegramApply
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
      unobserve() {}
    }
  )
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
  history.replaceState(null, "", "/")
})
async function apply(user: ReturnType<typeof userEvent.setup>) {
  const button = await screen.findByRole("button", { name: t.apply })
  await waitFor(() => expect(button).toBeEnabled())
  await user.click(button)
  const dialog = await screen.findByText(/Affected schedules/)
  await user.click(
    within(dialog.closest<HTMLElement>('[role="dialog"]')!).getByRole(
      "button",
      { name: t.apply }
    )
  )
}
it("opens create from a library Apply with a one-use owner-scoped selection", async () => {
  const user = userEvent.setup()
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <TemplateDashboard
        accountId={7}
        canCreateSchedule
        canReadSchedules
        canUpdate
        canCreate
        editorCatalog={catalog}
        examples={{ en: [], vi: [] }}
        list={{ data: [{ ...detail, ...detail.content, scheduleCount: 0 }] }}
      />
    </LocalizationProvider>
  )
  await user.click(screen.getByRole("button", { name: "Edit · Today" }))
  await apply(user)
  await user.click(await screen.findByRole("button", { name: t.schedule }))
  await waitFor(() =>
    expect(push).toHaveBeenCalledWith(
      expect.stringContaining("telegram?scheduleTemplate=7.9")
    )
  )
  history.replaceState(null, "", push.mock.calls.at(-1)![0])
  const { result, rerender } = renderHook(
    (id: number) => useScheduleAccess({ ...owner, accountId: id }),
    { initialProps: 4 }
  )
  expect(result.current.initialTemplateId).toBeUndefined()
  rerender(7)
  expect(result.current.initialTemplateId).toBe(9)
  act(() => result.current.onInitialTemplateConsumed())
  expect(result.current.initialTemplateId).toBeUndefined()
  expect(location.search).toBe("")
})
it("creates only one copy of the applied version and returns its id after confirmation", async () => {
  const user = userEvent.setup(),
    onApplied = vi.fn()
  render(
    <StrictMode>
      <LocalizationProvider locale="en" dictionary={en}>
        <ScheduleTemplateEditor
          {...owner}
          source={{ kind: "copy", templateId: 3 }}
          readOnly={false}
          canApply
          onBack={vi.fn()}
          onApplied={onApplied}
        />
      </LocalizationProvider>
    </StrictMode>
  )
  await screen.findByDisplayValue("Today")
  expect(duplicateTemplate).toHaveBeenCalledExactlyOnceWith(7, 3, false)
  expect(createTemplate).not.toHaveBeenCalled()
  expect(onApplied).not.toHaveBeenCalled()
  await apply(user)
  await waitFor(() => expect(onApplied).toHaveBeenCalledWith(9))
  expect(applyTemplate).toHaveBeenCalledExactlyOnceWith(7, 9, 1, "confirmed")
})
