// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, afterEach, expect, it, vi } from "vitest"
import { TemplateDashboard } from "@/app/[lang]/(main)/telegram/templates/template-dashboard"
import { loadEditorCatalog } from "@/app/[lang]/(main)/telegram/templates/editor/load-catalog"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  getTemplate,
  inspectDeletion,
  deleteTemplate,
  getAppliedTemplates,
  createTemplate,
  copyStarter,
  duplicateTemplate,
  saveDraft,
} from "@/app/api/telegram/templates"
import type { TemplateDetail } from "@/app/lib/telegram/templates"

const router = vi.hoisted(() => ({ refresh: vi.fn(), push: vi.fn() }))
vi.mock("@/app/[lang]/(main)/telegram/templates/editor/load-catalog", () => ({
  loadEditorCatalog: vi.fn(),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(location.search),
}))
vi.mock("@/app/api/telegram/templates", () => ({
  getTemplateSamples: vi.fn(async () => ({
    data: [
      {
        asset: "XAU/USD",
        scenario: "FULL",
        analysisTime: "2026-11-23T09:00:00+07:00",
        variables: {
          V01: {
            state: "AVAILABLE",
            raw: "XAU/USD",
            en: "XAU/USD",
            vi: "XAU/USD",
          },
        },
        zones: {},
        evidence: {},
        projections: [],
      },
    ],
  })),
  inspectDeletion: vi.fn(),
  deleteTemplate: vi.fn(),
  getAppliedTemplates: vi.fn(),
  getTemplate: vi.fn(),
  createTemplate: vi.fn(),
  copyStarter: vi.fn(),
  duplicateTemplate: vi.fn(),
  saveDraft: vi.fn(),
  discardDraft: vi.fn(),
  copyContent: vi.fn(),
}))
beforeEach(() =>
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  history.replaceState(null, "", "/")
})
const t = en.telegramTemplates
const detail: TemplateDetail = {
  id: 4,
  status: "UNPUBLISHED_CHANGES",
  revision: 5,
  lastModifiedDate: "2026-12-31T01:00:00Z",
  content: { name: "Tokyo", language: "ja", configuration: null },
  schedules: [{ id: 13, workspaceId: 1, name: "Monday" }],
}
const props = {
  editorCatalog: {
    variables: [],
    languages: [{ key: "ja", label: "Japanese" }],
  },
  accountId: 7,
  canCreate: true,
  canUpdate: true,
  canReadSchedules: true,
  list: { data: [{ ...detail, ...detail.content, scheduleCount: 1 }] },
  examples: {
    vi: [{ key: "MORNING_BRIEF" as const, illustration: "Vàng\nBản tin" }],
    en: [{ key: "MORNING_BRIEF" as const, illustration: "Gold\nMorning news" }],
  },
}
function show(
  overrides: Partial<React.ComponentProps<typeof TemplateDashboard>> = {}
) {
  render(
    <LocalizationProvider locale="en" dictionary={en}>
      <TemplateDashboard {...props} {...overrides} />
    </LocalizationProvider>
  )
  return userEvent.setup()
}
it("opens a run template once with read-only access and focuses its preview", async () => {
  history.replaceState(null, "", "/?runTemplate=4")
  vi.mocked(getTemplate).mockResolvedValueOnce({ data: detail })
  show({ canUpdate: false })
  expect(
    await screen.findByText(en.telegramIllustration.language)
  ).toBeVisible()
  expect(getTemplate).toHaveBeenCalledExactlyOnceWith(7, 4)
  expect(screen.getByRole("region", { name: t.name })).toHaveFocus()
  expect(location.search).toBe("")
})
it("does not fetch a run template removed from the account", async () => {
  history.replaceState(null, "", "/?runTemplate=8")
  show()
  expect(await screen.findByText(t.openFailed)).toBeVisible()
  expect(getTemplate).not.toHaveBeenCalled()
})
it("keeps read access independent and opens the account snapshot without edit or schedule permissions", async () => {
  vi.mocked(getTemplate).mockResolvedValueOnce({ data: detail })
  const user = show({
    canCreate: false,
    canUpdate: false,
    canReadSchedules: false,
  })
  expect(screen.queryByText(t.newTemplate)).toBeNull()
  expect(
    screen.queryByRole("button", { name: /Edit|Actions|Scheduled analysis/ })
  ).toBeNull()
  const opener = screen.getByRole("button", { name: "Preview · Tokyo" })
  await user.click(opener)
  expect(
    await screen.findByText(en.telegramIllustration.language)
  ).toBeVisible()
  expect(getTemplate).toHaveBeenCalledWith(7, 4)
  expect(screen.queryByText("Monday")).toBeNull()
  await user.click(screen.getByRole("button", { name: t.mine }))
  await waitFor(() => expect(opener).toHaveFocus())
  expect(router.refresh).toHaveBeenCalledOnce()
})
it("loads related schedules and restores the library before editing", async () => {
  vi.mocked(getTemplate).mockResolvedValue({ data: detail })
  const user = show()
  await user.click(screen.getByRole("button", { name: "1 schedule" }))
  expect(await screen.findByText("Monday")).toBeVisible()
  await user.click(screen.getByRole("button", { name: t.mine }))
  await user.click(screen.getByRole("button", { name: "Edit · Tokyo" }))
  expect(
    await screen.findByLabelText(en.telegramEditor.language)
  ).toHaveTextContent("Japanese")
})
it("retries only editor data without refreshing a dirty form", async () => {
  vi.mocked(getTemplate).mockResolvedValueOnce({ data: detail })
  vi.mocked(loadEditorCatalog).mockResolvedValueOnce(props.editorCatalog)
  vi.mocked(saveDraft).mockResolvedValueOnce({ errorCode: "REQUEST_FAILED" })
  const user = show({ editorCatalog: { variables: null, languages: null } })
  await user.click(screen.getByRole("button", { name: "Edit · Tokyo" }))
  const name = await screen.findByLabelText(en.telegramEditor.name)
  await user.type(name, " unpublished")
  expect(name).toHaveFocus()
  expect(name).toHaveValue("Tokyo unpublished")
  await user.click(screen.getByRole("button", { name: t.retry }))
  expect(
    await screen.findByRole("combobox", { name: en.telegramEditor.language })
  ).toHaveTextContent("Japanese")
  expect(name).toHaveValue("Tokyo unpublished")
  expect(router.refresh).not.toHaveBeenCalled()
  expect(loadEditorCatalog).toHaveBeenCalledWith(7)
})

it("removes the underlying library as well as the editor when the account changes", async () => {
  vi.mocked(getTemplate).mockResolvedValueOnce({ data: detail })
  vi.mocked(saveDraft).mockResolvedValueOnce({ errorCode: "ACCOUNT_CHANGED" })
  const user = show()
  await user.click(screen.getByRole("button", { name: "Edit · Tokyo" }))
  await user.type(
    await screen.findByLabelText(en.telegramDraft.name),
    " private"
  )
  await waitFor(
    () => expect(screen.getByRole("alert")).toHaveTextContent(t.denied),
    { timeout: 3500 }
  )
  expect(screen.queryByText("Tokyo")).toBeNull()
  expect(screen.queryByDisplayValue("Tokyo private")).toBeNull()
})

it("copies the selected starter variant and opens the returned draft", async () => {
  vi.mocked(copyStarter).mockResolvedValueOnce({
    data: { ...detail, id: 9, status: "DRAFT", schedules: [] },
  })
  const user = show()
  await user.click(screen.getByRole("tab", { name: t.starters }))
  expect(screen.getByText("Gold")).toBeVisible()
  await user.click(screen.getByRole("combobox"))
  await user.click(await screen.findByRole("option", { name: t.vi }))
  expect(screen.getByText("Vàng")).toBeVisible()
  await user.click(screen.getByRole("button", { name: /Use template/ }))
  expect(copyStarter).toHaveBeenCalledWith(7, "MORNING_BRIEF", "VI")
  expect(await screen.findByLabelText(en.telegramDraft.name)).toHaveValue(
    "Tokyo"
  )
})
it("does not replay an uncertain create and refreshes the list on request", async () => {
  vi.mocked(createTemplate).mockResolvedValueOnce({
    errorCode: "REQUEST_FAILED",
    uncertain: true,
  })
  const user = show({ list: { data: [] } })
  await user.click(screen.getByRole("button", { name: t.blank }))
  expect(await screen.findByRole("alert")).toHaveTextContent(t.uncertain)
  await user.click(screen.getByRole("button", { name: t.reload }))
  expect(createTemplate).toHaveBeenCalledOnce()
  expect(router.refresh).toHaveBeenCalledOnce()
})
it("passes the chosen source and hides the library on account mismatch", async () => {
  vi.mocked(duplicateTemplate).mockResolvedValueOnce({
    errorCode: "ACCOUNT_CHANGED",
  })
  const user = show()
  await user.click(screen.getByRole("button", { name: "Actions · Tokyo" }))
  await user.click(await screen.findByRole("menuitem", { name: t.copyDraft }))
  expect(duplicateTemplate).toHaveBeenCalledWith(7, 4, true)
  expect(await screen.findByRole("alert")).toHaveTextContent(t.denied)
  expect(screen.queryByText("Tokyo")).toBeNull()
})

const d = t.deletion
const scope = {
  id: 4,
  name: "Tokyo",
  revision: 5,
  scheduleCount: 3,
  workspaceCount: 2,
  confirmation: null,
  schedules: [1, 2, 3].map((id) => ({
    id,
    name: "Morning " + id,
    workspaceId: id === 2 ? 2 : 1,
    workspaceName: id === 2 ? "Research" : "Team",
    status: id === 2 ? ("DISABLED" as const) : ("ACTIVE" as const),
    currentLanguage: "en",
    currentIncludeChart: true,
    nextLanguage: null,
    nextIncludeChart: null,
  })),
}
const selected = {
  ...scope,
  confirmation: "choice",
  schedules: scope.schedules.map((row) => ({
    ...row,
    nextLanguage: "vi",
    nextIncludeChart: false,
  })),
}
async function openDelete(canUse = true) {
  const user = show({ canDelete: true, canUse, canUpdate: false })
  const trigger = screen.getByRole("button", { name: "Actions · Tokyo" })
  await user.click(trigger)
  await user.click(await screen.findByRole("menuitem", { name: t.remove }))
  return { user, trigger }
}
it("confirms an unused template independently and restores focus on Escape", async () => {
  vi.mocked(inspectDeletion).mockResolvedValue({
    data: {
      ...scope,
      scheduleCount: 0,
      workspaceCount: 0,
      schedules: [],
      confirmation: "unused",
    },
  })
  const { user, trigger } = await openDelete()
  await screen.findByText(d.unused)
  expect(screen.queryByRole("combobox", { name: d.replacement })).toBeNull()
  await user.keyboard("{Escape}")
  await waitFor(() => expect(trigger).toHaveFocus())
  expect(deleteTemplate).not.toHaveBeenCalled()
  await user.click(trigger)
  await user.click(await screen.findByRole("menuitem", { name: t.remove }))
  await screen.findByText(d.unused)
  vi.mocked(deleteTemplate).mockResolvedValueOnce({ data: null })
  await user.click(screen.getByRole("button", { name: t.remove }))
  expect(deleteTemplate).toHaveBeenCalledWith(7, 4, "unused", undefined)
  expect(router.refresh).toHaveBeenCalledOnce()
})
it("requires an explicit replacement and ignores stale inspections before atomic deletion", async () => {
  vi.mocked(getAppliedTemplates).mockResolvedValueOnce({
    data: [
      { id: 4, name: "Tokyo", language: "en" },
      { id: 5, name: "London", language: "vi" },
    ],
  })
  let finish!: () => void
  vi.mocked(inspectDeletion)
    .mockResolvedValueOnce({ data: scope })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = () => resolve({ data: { ...selected, confirmation: "old" } })
        })
    )
    .mockResolvedValueOnce({ data: selected })
  const { user } = await openDelete()
  const picker = await screen.findByRole("combobox", { name: d.replacement })
  expect(picker).toHaveValue("")
  expect(screen.queryByRole("option", { name: "Tokyo" })).toBeNull()
  expect(screen.getByText("3 schedules · 2 workspaces")).toBeVisible()
  expect(screen.getByText(d.inactive)).toBeVisible()
  const submit = screen.getByRole("button", { name: d.confirm })
  expect(submit).toBeDisabled()
  await user.selectOptions(picker, "SIGNAPSE")
  expect(screen.getByText(d.fallback)).toBeVisible()
  expect(submit).toBeDisabled()
  await user.selectOptions(picker, "5")
  finish()
  expect(
    await screen.findByText("Language · English → Vietnamese")
  ).toBeVisible()
  expect(screen.getByText("Image · On → Off")).toBeVisible()
  vi.mocked(deleteTemplate).mockResolvedValueOnce({ data: null })
  await user.click(submit)
  expect(deleteTemplate).toHaveBeenCalledExactlyOnceWith(7, 4, "choice", 5)
  expect(router.refresh).toHaveBeenCalledOnce()
})
it("allows Signapse without use rights and rechecks scope after conflict or lost schedule rights", async () => {
  vi.mocked(inspectDeletion)
    .mockResolvedValueOnce({ data: scope })
    .mockResolvedValueOnce({ data: selected })
    .mockResolvedValueOnce({ errorCode: "ACTION_FORBIDDEN" })
  const { user } = await openDelete(false)
  await user.selectOptions(
    await screen.findByRole("combobox", { name: d.replacement }),
    "SIGNAPSE"
  )
  expect(getAppliedTemplates).not.toHaveBeenCalled()
  vi.mocked(deleteTemplate).mockResolvedValueOnce({
    errorCode: "TEMPLATE_IMPACT_CHANGED",
  })
  await user.click(screen.getByRole("button", { name: d.confirm }))
  expect(deleteTemplate).toHaveBeenCalledWith(7, 4, "choice", "SIGNAPSE")
  await screen.findByText(d.changed)
  await user.click(screen.getByRole("button", { name: t.retry }))
  await screen.findByText(d.denied)
  expect(screen.queryByText("Research")).toBeNull()
  expect(screen.queryByRole("button", { name: d.confirm })).toBeNull()
  expect(router.refresh).not.toHaveBeenCalled()
})

it("rechecks a choice after a transient read failure and never replays a lost delete", async () => {
  vi.mocked(inspectDeletion)
    .mockResolvedValueOnce({ data: scope })
    .mockResolvedValueOnce({ errorCode: "REQUEST_FAILED" })
    .mockResolvedValueOnce({ data: selected })
  const { user } = await openDelete(false)
  await user.selectOptions(
    await screen.findByRole("combobox", { name: d.replacement }),
    "SIGNAPSE"
  )
  await user.click(await screen.findByRole("button", { name: t.retry }))
  expect(
    await screen.findByRole("combobox", { name: d.replacement })
  ).toHaveValue("SIGNAPSE")
  vi.mocked(deleteTemplate).mockRejectedValueOnce(new Error("network"))
  await user.click(screen.getByRole("button", { name: d.confirm }))
  await screen.findByText(d.uncertain)
  await user.click(screen.getByRole("button", { name: t.reload }))
  expect(deleteTemplate).toHaveBeenCalledOnce()
  expect(router.refresh).toHaveBeenCalledOnce()
})
