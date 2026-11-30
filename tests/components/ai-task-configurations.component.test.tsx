// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { ComponentProps } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

vi.mock("@/app/api/ai-task-configurations/action", () => ({
  getAiTaskModelCatalog: vi.fn(),
  updateAiTaskSelection: vi.fn(),
  updateAiTaskOutputTokens: vi.fn(),
}))
vi.mock("@/components/localized-link", () => ({
  LocalizedLink: ({
    href,
    children,
    className,
  }: ComponentProps<"a"> & { prefetch?: boolean }) => (
    <a href={href} className={className}>
      {children}
    </a>
  ),
}))

import {
  getAiTaskModelCatalog,
  updateAiTaskOutputTokens,
  updateAiTaskSelection,
} from "@/app/api/ai-task-configurations/action"
import { AiTaskConfigurationsList } from "@/app/[lang]/(main)/ai-task-configurations/ai-task-configurations-list"
import { AiTaskConfigurationsSkeleton } from "@/app/[lang]/(main)/ai-task-configurations/ai-task-configurations-skeleton"
import {
  AI_TASK_TYPES,
  type AiTaskConfiguration,
} from "@/app/lib/ai-task-configurations/definitions"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"

const engine: AiTaskConfiguration = {
  task: "SIGNAL_ENGINE_ASSESSMENT",
  feature: "SIGNAL_ENGINE",
  purpose: "One assessment for both directions",
  defaultOutputTokens: 8192,
  promptTypes: ["SIGNAL_ENGINE_ASSESSMENT"],
  configured: true,
  selectedConnectionId: 14,
  selectedProviderType: "DEEPSEEK",
  selectedModel: "old-model",
  customOutputTokens: 4096,
  effectiveOutputTokens: 4096,
}

function renderList(canReadPrompts = true, canUpdate = true) {
  return render(
    <LocalizationProvider locale="en" dictionary={en}>
      <AiTaskConfigurationsList
        configurations={[engine]}
        connections={[{ id: 14, providerType: "DEEPSEEK" }]}
        canUpdate={canUpdate}
        canReadConnections
        canReadModelCatalog
        canReadPrompts={canReadPrompts}
      />
    </LocalizationProvider>
  )
}

async function changeModel(
  user: ReturnType<typeof userEvent.setup>,
  row: HTMLElement
) {
  await user.click(within(row).getAllByRole("combobox")[1])
  await user.click(await screen.findByRole("option", { name: "new-model" }))
  expect(within(row).getAllByRole("combobox")[1]).toHaveTextContent("new-model")
}

describe("Signal Engine configuration row", () => {
  beforeEach(() => {
    vi.mocked(getAiTaskModelCatalog).mockResolvedValue({
      success: true,
      data: {
        providerType: "DEEPSEEK",
        models: [{ id: "new-model", label: "new-model" }],
      },
    })
    vi.mocked(updateAiTaskSelection).mockReset()
    vi.mocked(updateAiTaskOutputTokens).mockReset()
  })
  afterEach(() => cleanup())

  it("keeps loading groups, notes and rows aligned with the complete catalog", () => {
    const loading = render(<AiTaskConfigurationsSkeleton />)
    const loaded = render(
      <LocalizationProvider locale="en" dictionary={en}>
        <AiTaskConfigurationsList
          configurations={AI_TASK_TYPES.map((task) => ({ ...engine, task }))}
          connections={[{ id: 14, providerType: "DEEPSEEK" }]}
          canUpdate
          canReadConnections
          canReadModelCatalog
          canReadPrompts
        />
      </LocalizationProvider>
    )
    const groups = (container: HTMLElement) =>
      Array.from(
        container.querySelectorAll('[data-slot="app-list-table"] > section')
      )
    const loadingGroups = groups(loading.container)
    const loadedGroups = groups(loaded.container)

    expect(loadingGroups).toHaveLength(loadedGroups.length)
    expect(
      loadingGroups.map((group) => [
        group.children[0].children.length,
        group.children[1].children.length,
      ])
    ).toEqual(
      loadedGroups.map((group) => [
        group.children[0].children.length,
        group.querySelectorAll("form").length,
      ])
    )
  })

  it("shows the producer-mapped prompt only with prompt read permission", () => {
    const view = renderList()
    const row = screen.getByRole("form", { name: "Signal Engine scoring" })
    expect(
      within(row).getByText("Default: 8,192 per request")
    ).toBeInTheDocument()
    expect(
      within(row).getByRole("link", { name: "Open prompt" })
    ).toHaveAttribute("href", "/system-prompts/SIGNAL_ENGINE_ASSESSMENT/view")
    view.unmount()
    renderList(false, false)
    expect(
      screen.queryByRole("link", { name: "Open prompt" })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", { name: "Save" })
    ).not.toBeInTheDocument()
  })

  it("keeps the last selection visible when it is rejected while tokens save", async () => {
    const user = userEvent.setup()
    vi.mocked(updateAiTaskSelection).mockResolvedValue({
      success: false,
      error: "Model unavailable",
    })
    vi.mocked(updateAiTaskOutputTokens).mockResolvedValue({
      success: true,
      data: {
        ...engine,
        customOutputTokens: 6000,
        effectiveOutputTokens: 6000,
      },
    })
    renderList()
    const row = screen.getByRole("form", { name: "Signal Engine scoring" })
    await changeModel(user, row)
    fireEvent.change(within(row).getByLabelText("Output token limit"), {
      target: { value: "6000" },
    })
    await user.click(within(row).getByRole("button", { name: "Save" }))

    expect(await within(row).findByRole("alert")).toHaveTextContent(
      "Model unavailable"
    )
    expect(within(row).getByRole("alert")).toHaveTextContent("old-model")
    expect(within(row).getByLabelText("Output token limit")).toHaveValue(6000)
    expect(updateAiTaskSelection).toHaveBeenCalledWith(engine.task, {
      connectionId: 14,
      model: "new-model",
    })
    expect(updateAiTaskOutputTokens).toHaveBeenCalledWith(engine.task, {
      maxOutputTokens: 6000,
    })
    expect(within(row).getByRole("status")).toHaveTextContent(
      "Output token limit saved"
    )
  })

  it("keeps the last token value visible when it is rejected while selection saves", async () => {
    const user = userEvent.setup()
    vi.mocked(updateAiTaskSelection).mockResolvedValue({
      success: true,
      data: { ...engine, selectedModel: "new-model" },
    })
    vi.mocked(updateAiTaskOutputTokens).mockResolvedValue({
      success: false,
      error: "Token rejected",
    })
    renderList()
    const row = screen.getByRole("form", { name: "Signal Engine scoring" })
    await changeModel(user, row)
    fireEvent.change(within(row).getByLabelText("Output token limit"), {
      target: { value: "6000" },
    })
    await user.click(within(row).getByRole("button", { name: "Save" }))

    expect(await within(row).findByRole("alert")).toHaveTextContent(
      "Token rejected"
    )
    expect(within(row).getByRole("alert")).toHaveTextContent("4,096")
    expect(within(row).getByLabelText("Output token limit")).toHaveValue(6000)
    await waitFor(() =>
      expect(within(row).getByRole("status")).toHaveTextContent(
        "Connection / Model saved"
      )
    )
  })

  it("rejects incomplete numeric input while still saving a valid model", async () => {
    const user = userEvent.setup()
    vi.mocked(updateAiTaskSelection).mockResolvedValue({
      success: true,
      data: { ...engine, selectedModel: "new-model" },
    })
    renderList()
    const row = screen.getByRole("form", { name: "Signal Engine scoring" })
    await changeModel(user, row)
    const input = within(row).getByLabelText("Output token limit")
    // Browsers expose an incomplete number such as 1e as an empty value.
    Object.defineProperty(input, "validity", {
      configurable: true,
      value: { badInput: true },
    })
    fireEvent.input(input, { target: { value: "" } })
    await user.click(within(row).getByRole("button", { name: "Save" }))

    expect(await within(row).findByRole("alert")).toHaveTextContent("4,096")
    expect(within(row).getByRole("status")).toHaveTextContent(
      "Connection / Model saved"
    )
    expect(updateAiTaskSelection).toHaveBeenCalledOnce()
    expect(updateAiTaskOutputTokens).not.toHaveBeenCalled()
  })

  it("resets the token limit only when the field is really cleared", async () => {
    const user = userEvent.setup()
    vi.mocked(updateAiTaskOutputTokens).mockResolvedValue({
      success: true,
      data: {
        ...engine,
        customOutputTokens: null,
        effectiveOutputTokens: 8192,
      },
    })
    renderList()
    const row = screen.getByRole("form", { name: "Signal Engine scoring" })
    await user.clear(within(row).getByLabelText("Output token limit"))
    await user.click(within(row).getByRole("button", { name: "Save" }))

    await waitFor(() =>
      expect(updateAiTaskOutputTokens).toHaveBeenCalledWith(engine.task, {
        maxOutputTokens: null,
      })
    )
  })

  it("detects bad input even when the DOM value stays empty", async () => {
    const user = userEvent.setup()
    renderList()
    const row = screen.getByRole("form", { name: "Signal Engine scoring" })
    const input = within(row).getByLabelText("Output token limit")
    await user.clear(input)
    Object.defineProperty(input, "validity", {
      configurable: true,
      value: { badInput: true },
    })
    fireEvent.input(input)
    await user.click(within(row).getByRole("button", { name: "Save" }))

    expect(await within(row).findByRole("alert")).toHaveTextContent("4,096")
    expect(updateAiTaskOutputTokens).not.toHaveBeenCalled()
  })
})
