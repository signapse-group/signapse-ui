// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import type { TemplateDetail } from "@/app/lib/telegram/templates"
import {
  getTemplate,
  getTemplateSamples,
  copyContent,
  saveDraft,
} from "@/app/api/telegram/templates"
import { TemplateDraftWorkspace } from "@/app/[lang]/(main)/telegram/templates/draft-workspace"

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
  getTemplate: vi.fn(),
  copyContent: vi.fn(),
  saveDraft: vi.fn(),
  discardDraft: vi.fn(),
}))

const t = en.telegramDraft
const blocks: Record<string, string>[] = [
  { type: "TEXT", text: "<img src=x>" },
  { type: "AI", instruction: "Summary" },
  { type: "DATA", field: "asset.symbol" },
]
const configuration = { blocks, publication: { linkPrevious: true } }
const initial: TemplateDetail = {
  id: 10,
  revision: 3,
  status: "DRAFT",
  content: { name: null, language: null, configuration },
  lastModifiedDate: "2026-12-31T00:00:00Z",
  schedules: [],
}
const props = {
  catalog: { variables: [], languages: [{ key: "en", label: "English" }] },
  onReloadCatalog: vi.fn(),
  initial,
  accountId: 7,
  mode: "edit" as const,
  canUpdate: true,
  canCreate: true,
  onClose: vi.fn(),
  onCopy: vi.fn(),
}
function view(
  overrides: Partial<React.ComponentProps<typeof TemplateDraftWorkspace>> = {}
) {
  return (
    <LocalizationProvider locale="en" dictionary={en}>
      <TemplateDraftWorkspace {...props} {...overrides} />
    </LocalizationProvider>
  )
}
function edit(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}
async function tick() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600)
  })
}
describe("Telegram template workspace", () => {
  beforeEach(() => {
    vi.stubGlobal("PointerEvent", MouseEvent)
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })
  it("saves an explicit opt-out and restores it in draft and applied snapshots", async () => {
    const content = {
      ...initial.content,
      configuration: { blocks, publication: { linkPrevious: false } },
    }
    const saved = { ...initial, revision: 4, content }
    vi.mocked(saveDraft).mockResolvedValueOnce({ data: saved })
    const open = () => {
      fireEvent.click(
        screen.getByRole("button", { name: en.telegramEditor.advanced })
      )
      return screen.getByRole("switch", { name: en.telegramEditor.previous })
    }
    const editor = render(view())
    fireEvent.click(open())
    await tick()
    expect(saveDraft).toHaveBeenCalledWith(7, 10, 3, content)
    editor.unmount()
    for (const status of ["DRAFT", "APPLIED"] as const) {
      const reopened = render(view({ initial: { ...saved, status } }))
      expect(open()).not.toBeChecked()
      reopened.unmount()
    }
  })
  it.each([{ canUpdate: false }, { canApply: false }])(
    "locks previous-post linking without permission %o",
    async (access) => {
      render(view(access))
      fireEvent.click(
        screen.getByRole("button", { name: en.telegramEditor.advanced })
      )
      const toggle = screen.getByRole("switch", {
        name: en.telegramEditor.previous,
      })
      expect(toggle).toHaveAttribute("aria-disabled", "true")
      fireEvent.click(toggle)
      await tick()
      expect(toggle).toBeChecked()
      expect(saveDraft).not.toHaveBeenCalled()
    }
  )
  it("preserves the complete snapshot, checks a lost response and guards exit", async () => {
    const content = { ...initial.content, name: "Gold", language: "incomplete" }
    vi.mocked(saveDraft).mockResolvedValueOnce({
      errorCode: "REQUEST_FAILED",
      uncertain: true,
    })
    vi.mocked(getTemplate).mockResolvedValueOnce({
      data: {
        ...initial,
        revision: 4,
        content: {
          ...content,
          configuration: { publication: configuration.publication, blocks },
        },
      },
    })
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false)
    render(
      view({
        initial: {
          ...initial,
          content: { ...initial.content, language: "incomplete" },
        },
      })
    )
    edit(t.name, "Gold")
    expect(screen.getByLabelText(en.telegramEditor.language)).toHaveTextContent(
      "incomplete"
    )
    fireEvent.click(screen.getByLabelText(en.telegramEditor.back))
    expect(confirm).toHaveBeenCalledWith(en.telegramEditor.unsaved)
    expect(props.onClose).not.toHaveBeenCalled()
    await tick()
    expect(saveDraft).toHaveBeenCalledWith(7, 10, 3, content)
    fireEvent.click(screen.getByText(t.retry))
    await tick()
    expect(getTemplate).toHaveBeenCalledWith(7, 10)
    expect(screen.getByText(t.saved)).toBeVisible()
    await tick()
    expect(saveDraft).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByLabelText(en.telegramEditor.back))
    expect(props.onClose).toHaveBeenCalledOnce()
  })
  it("keeps a mismatched acknowledgement dirty until a read confirms the edit", async () => {
    vi.mocked(saveDraft).mockResolvedValueOnce({ data: initial })
    vi.mocked(getTemplate).mockResolvedValueOnce({
      data: {
        ...initial,
        revision: 4,
        content: { ...initial.content, name: "Gold" },
      },
    })
    render(view())
    edit(t.name, "Gold")
    await tick()
    expect(screen.getByText(t.failed)).toBeVisible()
    fireEvent.click(screen.getByText(t.retry))
    await tick()
    expect(getTemplate).toHaveBeenCalledOnce()
    expect(screen.getByText(t.saved)).toBeVisible()
    expect(saveDraft).toHaveBeenCalledOnce()
  })

  it("retains local edits when identity is temporarily unavailable or create permission is lost", async () => {
    vi.mocked(saveDraft).mockResolvedValueOnce({ errorCode: "REQUEST_FAILED" })
    vi.mocked(copyContent).mockResolvedValueOnce({
      errorCode: "ACTION_FORBIDDEN",
    })
    render(view())
    edit(t.name, "Unsaved")
    await tick()
    expect(screen.getByText(t.failed)).toBeVisible()
    fireEvent.click(screen.getByLabelText(en.telegramEditor.more))
    await tick()
    fireEvent.click(screen.getByText(t.copy))
    await tick()
    expect(screen.getByText(t.copyFailed)).toBeVisible()
    expect(screen.getByLabelText(t.name)).toHaveValue("Unsaved")
    expect(screen.getByText(t.retry)).toBeEnabled()
  })

  it("copies conflicting content without switching away automatically", async () => {
    vi.mocked(saveDraft).mockResolvedValueOnce({
      errorCode: "TEMPLATE_REVISION_CONFLICT",
    })
    const created = {
      ...initial,
      id: 12,
      content: { ...initial.content, name: "Copy" },
    }
    vi.mocked(copyContent).mockResolvedValueOnce({ data: created })
    render(view())
    edit(t.name, "Mine")
    await tick()
    fireEvent.click(screen.getByText(t.copy))
    await tick()
    expect(copyContent).toHaveBeenCalledWith(7, {
      ...initial.content,
      name: "Mine",
    })
    expect(props.onCopy).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText(t.openCopy))
    expect(props.onCopy).toHaveBeenCalledWith(created)
  })
  it("does not automatically retry an unconfirmed creation", async () => {
    vi.mocked(copyContent).mockResolvedValueOnce({
      errorCode: "REQUEST_FAILED",
      uncertain: true,
    })
    render(view({ canUpdate: false }))
    expect(screen.getByLabelText(t.name)).toHaveAttribute("readonly")
    fireEvent.click(screen.getByLabelText(en.telegramEditor.more))
    await tick()
    fireEvent.click(screen.getByText(t.copy))
    await tick()
    expect(screen.getByText(t.copyUncertain)).toBeVisible()
    fireEvent(window, new Event("online"))
    await tick()
    expect(copyContent).toHaveBeenCalledTimes(1)
  })
  it.each(["ACCOUNT_CHANGED", "UNAUTHORIZED", "FORBIDDEN"])(
    "hides stale content after %s",
    async (errorCode) => {
      vi.mocked(saveDraft).mockResolvedValueOnce({ errorCode })
      render(view())
      edit(t.name, "private")
      await tick()
      expect(screen.getByText(t.noAccess)).toBeVisible()
      expect(screen.queryByRole("textbox")).toBeNull()
      expect(screen.queryByText(/Summary/)).toBeNull()
    }
  )
  it("renders escaped blocks and only the supplied schedules", async () => {
    const { rerender } = render(
      view({
        mode: "preview",
        initial: {
          ...initial,
          content: {
            ...initial.content,
            language: "EN",
            configuration: {
              blocks: blocks.map((block, i) => ({ ...block, id: String(i) })),
            },
          },
        },
      })
    )
    await tick()
    expect(screen.getByRole("article")).toHaveTextContent("<img src=x>")
    expect(screen.queryByRole("img")).toBeNull()
    expect(
      screen.getByText(
        en.telegramTemplates.preview + " · " + en.telegramTemplates.en
      )
    ).toBeVisible()
    expect(screen.getByText("[AI content preview]")).toBeVisible()
    expect(screen.getByRole("article")).toHaveTextContent("XAU/USD")
    expect(getTemplateSamples).toHaveBeenCalledWith(7)
    expect(saveDraft).not.toHaveBeenCalled()
    expect(screen.queryByRole("textbox")).toBeNull()
    rerender(
      view({
        mode: "schedules",
        initial: {
          ...initial,
          schedules: [{ id: 2, name: "Market", workspaceId: 5 }],
        },
      })
    )
    expect(screen.getByText("Market")).toBeVisible()
    expect(screen.getByText("Workspace #5")).toBeVisible()
    expect(screen.queryByText(t.copy)).toBeNull()
  })
  it("retries only the sample request and keeps the editor dirty", async () => {
    vi.mocked(getTemplateSamples).mockResolvedValueOnce({
      errorCode: "REQUEST_FAILED",
    })
    render(
      view({
        initial: {
          ...initial,
          content: {
            ...initial.content,
            language: "vi",
            configuration: { blocks: [] },
          },
        },
      })
    )
    await tick()
    edit(t.name, "In progress")
    fireEvent.click(
      screen.getByRole("tab", { name: en.telegramEditor.preview })
    )
    expect(screen.getByText(en.telegramPreview.error)).toBeVisible()
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: en.common.retry }))
    )
    expect(screen.getByLabelText(t.name)).toHaveValue("In progress")
    expect(getTemplateSamples).toHaveBeenCalledTimes(2)
    expect(screen.getByText(en.telegramPreview.skipped)).toBeVisible()
    expect(saveDraft).not.toHaveBeenCalled()
  })
  it("removes the stale account preview if sample access is revoked", async () => {
    vi.mocked(getTemplateSamples).mockResolvedValueOnce({
      errorCode: "FORBIDDEN",
    })
    const onAccessLost = vi.fn()
    render(view({ mode: "preview", onAccessLost }))
    await tick()
    expect(screen.getByText(t.noAccess)).toBeVisible()
    expect(onAccessLost).toHaveBeenCalledOnce()
    expect(screen.queryByRole("article")).toBeNull()
  })
})
