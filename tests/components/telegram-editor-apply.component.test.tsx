// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import {
  act,
  render,
  screen,
  cleanup,
  waitFor,
  within,
  fireEvent,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { TemplateDraftWorkspace } from "@/app/[lang]/(main)/telegram/templates/draft-workspace"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import {
  applyTemplate,
  validateTemplate,
  getTemplate,
  saveDraft,
} from "@/app/api/telegram/templates"
import type { TemplateDetail } from "@/app/lib/telegram/templates"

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
  applyTemplate: vi.fn(),
  validateTemplate: vi.fn(),
  saveDraft: vi.fn(),
  getTemplate: vi.fn(),
  discardDraft: vi.fn(),
  copyContent: vi.fn(),
}))

const t = en.telegramApply
const content = {
  name: " Gold ",
  language: "en",
  configuration: {
    blocks: [{ id: "price", field: "V07", type: "DATA" }],
    style: "Keep me",
  },
}
const initial: TemplateDetail = {
  content,
  id: 9,
  revision: 4,
  status: "DRAFT",
  schedules: [],
  lastModifiedDate: "2026-12-31T00:00:00Z",
}
const scope = { scheduleCount: 2, workspaceCount: 1, errors: [], warnings: [] }
const reviewed = { ...scope, revision: 4, confirmation: "first" }
const applied = {
  ...content,
  name: "Gold",
  configuration: {
    ...content.configuration,
    publication: { includeChart: true },
  },
}
const retry = vi.fn()
const onClose = vi.fn()
const props = {
  initial,
  canUpdate: true,
  canCreate: true,
  accountId: 18,
  onClose,
  onCopy: vi.fn(),
  onReloadCatalog: retry,
  mode: "edit" as const,
  catalog: { variables: [], languages: [{ key: "en", label: "English" }] },
}
function setup(
  overrides: Partial<React.ComponentProps<typeof TemplateDraftWorkspace>> = {}
) {
  render(
    <LocalizationProvider dictionary={en} locale="en">
      <TemplateDraftWorkspace {...props} {...overrides} />
    </LocalizationProvider>
  )
  return userEvent.setup()
}
beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.mocked(validateTemplate).mockResolvedValue({ data: reviewed })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
async function confirm(user: ReturnType<typeof setup>) {
  await user.click(screen.getByRole("button", { name: t.apply }))
  const dialog = within(await screen.findByRole("dialog"))
  expect(
    await dialog.findByText("Affected schedules: 2. Workspaces: 1.")
  ).toBeVisible()
  expect(applyTemplate).not.toHaveBeenCalled()
  await user.click(dialog.getByRole("button", { name: t.apply }))
  expect(applyTemplate).toHaveBeenCalledWith(18, 9, 4, "first")
  return dialog
}
it("autosaves writing style without regenerating or replacing any content", async () => {
  const user = setup()
  await user.click(
    screen.getByRole("button", { name: en.telegramEditor.style })
  )
  const input = await screen.findByPlaceholderText(en.telegramAi.styleHint)
  expect(input).toHaveValue("Keep me")
  fireEvent.change(input, { target: { value: "Neutral" } })
  await waitFor(
    () =>
      expect(saveDraft).toHaveBeenCalledWith(18, 9, 4, {
        ...content,
        configuration: { ...content.configuration, style: "Neutral" },
      }),
    { timeout: 4000 }
  )
  expect(validateTemplate).not.toHaveBeenCalled()
})
it("blocks application separately from draft editing on lost schedule access", () => {
  setup({ canApply: false })
  expect(screen.getByRole("button", { name: t.apply })).toBeDisabled()
  expect(screen.getByLabelText(en.telegramEditor.name)).not.toHaveAttribute(
    "readonly"
  )
})
it("matches starter language codes without changing their saved representation", () => {
  setup({ initial: { ...initial, content: { ...content, language: "EN" } } })
  expect(screen.getByLabelText(en.telegramEditor.language)).toHaveTextContent(
    "English"
  )
  expect(saveDraft).not.toHaveBeenCalled()
})

it("continues editing from the applied revision and preserves producer defaults", async () => {
  vi.mocked(applyTemplate).mockResolvedValueOnce({
    data: { ...scope, revision: 5, applied },
  })
  const user = setup()
  const dialog = await confirm(user)
  await user.click(await dialog.findByRole("button", { name: t.edit }))
  const name = screen.getByLabelText(en.telegramEditor.name)
  await waitFor(() => expect(name).toHaveValue("Gold"))
  expect(saveDraft).not.toHaveBeenCalled()
  fireEvent.change(name, { target: { value: "Gold 2" } })
  expect(screen.getByRole("button", { name: t.apply })).toBeDisabled()
  await waitFor(
    () =>
      expect(saveDraft).toHaveBeenCalledWith(18, 9, 5, {
        ...applied,
        name: "Gold 2",
      }),
    { timeout: 3000 }
  )
})
it("ignores a late conflict read after cancelling review", async () => {
  let finish!: (result: { errorCode: string }) => void
  vi.mocked(validateTemplate).mockResolvedValueOnce({
    errorCode: "TEMPLATE_REVISION_CONFLICT",
  })
  vi.mocked(getTemplate).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve
      })
  )
  const user = setup()
  await user.click(screen.getByRole("button", { name: t.apply }))
  await waitFor(() => expect(getTemplate).toHaveBeenCalledOnce())
  await user.click(
    screen.getByRole("button", { name: en.telegramDraft.cancel })
  )
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  await act(async () => finish({ errorCode: "ACCOUNT_CHANGED" }))
  expect(screen.queryByText(en.telegramDraft.conflict)).toBeNull()
  expect(screen.getByLabelText(en.telegramEditor.name)).toHaveValue(" Gold ")
  expect(screen.getByRole("button", { name: t.apply })).toBeEnabled()
})

it("requires another review when the impacted schedules change", async () => {
  vi.mocked(applyTemplate).mockResolvedValueOnce({
    errorCode: "TEMPLATE_IMPACT_CHANGED",
  })
  vi.mocked(getTemplate).mockResolvedValueOnce({ data: initial })
  const user = setup()
  const dialog = await confirm(user)
  expect(await dialog.findByText(t.stale)).toBeVisible()
  vi.mocked(validateTemplate).mockResolvedValueOnce({
    data: { ...reviewed, scheduleCount: 3, confirmation: "second" },
  })
  await user.click(dialog.getByRole("button", { name: t.retry }))
  expect(
    await dialog.findByText("Affected schedules: 3. Workspaces: 1.")
  ).toBeVisible()
  expect(applyTemplate).toHaveBeenCalledOnce()
  expect(getTemplate).toHaveBeenCalledWith(18, 9)
})
it("keeps the original draft on revision conflict and offers an independent copy", async () => {
  vi.mocked(validateTemplate).mockResolvedValueOnce({
    errorCode: "TEMPLATE_REVISION_CONFLICT",
  })
  vi.mocked(getTemplate).mockResolvedValueOnce({
    data: { ...initial, revision: 7 },
  })
  const user = setup()
  await user.click(screen.getByRole("button", { name: t.apply }))
  expect(await screen.findByText(en.telegramDraft.conflict)).toBeVisible()
  expect(screen.getByLabelText(en.telegramEditor.name)).toHaveValue(" Gold ")
  expect(
    screen.getByRole("button", { name: en.telegramDraft.copy })
  ).toBeEnabled()
  expect(applyTemplate).not.toHaveBeenCalled()
})
it("requires the catalogs and permits retry without submitting or discarding", async () => {
  const user = setup({ catalog: { variables: null, languages: null } })
  expect(screen.getByRole("button", { name: t.apply })).toBeDisabled()
  await user.click(
    screen.getByRole("button", { name: en.telegramTemplates.retry })
  )
  expect(retry).toHaveBeenCalledOnce()
  expect(onClose).not.toHaveBeenCalled()
  expect(validateTemplate).not.toHaveBeenCalled()
})
it.each([3199, 3200, 4000, 4001])(
  "shows the fixed-text bound separately at %i characters",
  async (size) => {
    const user = setup({
      initial: {
        ...initial,
        content: {
          ...content,
          configuration: {
            blocks: [
              { type: "TEXT", id: "text", text: "x".repeat(size) },
              ...content.configuration.blocks,
            ],
          },
        },
      },
    })
    await user.click(
      screen.getByRole("tab", { name: en.telegramEditor.preview })
    )
    if (size === 3199)
      expect(screen.queryByText(en.telegramEditor.fixedNear)).toBeNull()
    else if (size === 4001)
      expect(
        screen.getByText(en.telegramEditor.fixedOver.replace("{count}", "1"))
      ).toBeVisible()
    else expect(screen.getByText(en.telegramEditor.fixedNear)).toBeVisible()
    expect(screen.getByRole("button", { name: t.apply })).toBeEnabled()
    expect(applyTemplate).not.toHaveBeenCalled()
  }
)
