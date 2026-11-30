// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const { routerPush, routerRefresh } = vi.hoisted(() => ({
  routerPush: vi.fn(),
  routerRefresh: vi.fn(),
}))

vi.mock("@/app/api/system-prompts/action", () => ({
  updateSystemPrompt: vi.fn(),
}))
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, refresh: routerRefresh }),
}))
vi.mock("@/components/localized-link", () => ({
  useLocalizedPath: (path: string) => path,
}))
vi.mock("sonner", () => ({ toast: { success: vi.fn() } }))

import { updateSystemPrompt } from "@/app/api/system-prompts/action"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import type { Dictionary } from "@/app/lib/i18n/dictionary-types"
import type { SystemPromptContentResponse } from "@/app/lib/system-prompts/definitions"
import { SystemPromptForm } from "@/app/[lang]/(main)/system-prompts/system-prompt-form"
import { SystemPromptDraftProvider } from "@/app/[lang]/(main)/system-prompts/system-prompt-draft-provider"
import { renderToString } from "react-dom/server"
import { toast } from "sonner"

const initialData = {
  promptType: "MARKET_QUESTION_UNDERSTANDING",
  name: "AI assistant · Question understanding",
  content: "Understand {locale}: {rawQuestion}",
  requiredVariables: [
    "locale",
    "asOfTime",
    "rawQuestion",
    "watchlistAssetCandidates",
    "deterministicAssetMatches",
    "deterministicThemeMatches",
    "previousConversationHints",
  ],
  lastModifiedDate: "2026-10-18T13:21:00.000Z",
}

const localizations = [
  { locale: "vi" as const, dictionary: viDictionary },
  { locale: "en" as const, dictionary: enDictionary },
]

function renderForm(
  locale: "vi" | "en" = "vi",
  dictionary: Dictionary = viDictionary,
  prompt: SystemPromptContentResponse = initialData,
  readOnly = false
) {
  return render(
    <LocalizationProvider locale={locale} dictionary={dictionary}>
      <SystemPromptDraftProvider>
        <SystemPromptForm initialData={prompt} readOnly={readOnly} />
      </SystemPromptDraftProvider>
    </LocalizationProvider>
  )
}

describe("system prompt content editor", () => {
  beforeEach(() => {
    routerPush.mockReset()
    routerRefresh.mockReset()
    vi.mocked(updateSystemPrompt).mockReset().mockResolvedValue({
      success: true,
      data: initialData,
    })
    vi.mocked(toast.success).mockReset()
  })

  afterEach(() => cleanup())

  it("keeps the editor unavailable until hydration can retain changes", () => {
    const html = renderToString(
      <LocalizationProvider locale="en" dictionary={enDictionary}>
        <SystemPromptDraftProvider>
          <SystemPromptForm initialData={initialData} />
        </SystemPromptDraftProvider>
      </LocalizationProvider>
    )
    const document = new DOMParser().parseFromString(html, "text/html")
    expect(
      document.querySelector("#prompt-content")?.hasAttribute("disabled")
    ).toBe(true)
    expect(
      document.querySelector('button[type="submit"]')?.hasAttribute("disabled")
    ).toBe(true)

    renderForm("en", enDictionary)
    expect(
      screen.getByRole("textbox", { name: /^Prompt content/ })
    ).toBeEnabled()
    expect(screen.getByRole("button", { name: "Save hotfix" })).toBeEnabled()
  })

  it.each(localizations)(
    "shows localized lifecycle warnings in $locale",
    ({ locale, dictionary }) => {
      renderForm(locale, dictionary)

      expect(
        screen.getByText(dictionary.systemPrompts.editorWarningTitle)
      ).toBeInTheDocument()
      for (const variable of initialData.requiredVariables) {
        expect(screen.getByText(`{${variable}}`)).toBeInTheDocument()
      }
      expect(
        screen.getByRole("textbox", {
          name: new RegExp(`^${dictionary.systemPrompts.content}`),
        })
      ).toHaveValue(initialData.content)
    }
  )

  it.each(localizations)(
    "explains an empty required-variable list in $locale",
    ({ locale, dictionary }) => {
      renderForm(locale, dictionary, {
        ...initialData,
        requiredVariables: [],
      })

      expect(
        screen.getByText(dictionary.systemPrompts.noRequiredPlaceholders)
      ).toBeInTheDocument()
    }
  )

  it("shows prompt content without update controls for read-only users", () => {
    renderForm("en", enDictionary, initialData, true)

    expect(
      screen.getByRole("heading", {
        name: enDictionary.systemPrompts.viewTitle,
      })
    ).toBeInTheDocument()
    expect(
      screen.getByRole("textbox", {
        name: enDictionary.systemPrompts.content,
      })
    ).toHaveAttribute("readonly")
    expect(
      screen.getByText(
        enDictionary.systemPrompts.placeholdersReadOnlyDescription
      )
    ).toBeInTheDocument()
    expect(
      screen.queryByText(enDictionary.systemPrompts.contentDescription)
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("button", {
        name: enDictionary.systemPrompts.saveHotfix,
      })
    ).not.toBeInTheDocument()
    expect(updateSystemPrompt).not.toHaveBeenCalled()
  })

  it("blocks blank and over-limit content before the action", async () => {
    const user = userEvent.setup()
    renderForm()
    const content = screen.getByRole("textbox", {
      name: new RegExp(`^${viDictionary.systemPrompts.content}`),
    })

    await user.clear(content)
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.systemPrompts.saveHotfix,
      })
    )
    expect(screen.getByRole("alert")).toHaveTextContent(
      viDictionary.systemPrompts.contentRequired
    )

    fireEvent.change(content, { target: { value: "x".repeat(10_001) } })
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.systemPrompts.saveHotfix,
      })
    )
    expect(screen.getByRole("alert")).toHaveTextContent(
      viDictionary.systemPrompts.contentTooLong
    )
    expect(updateSystemPrompt).not.toHaveBeenCalled()
  })

  it.each(localizations)(
    "lists missing producer placeholders and keeps the draft in $locale without submitting",
    async ({ locale, dictionary }) => {
      const user = userEvent.setup()
      renderForm(locale, dictionary)

      const content = screen.getByRole("textbox", {
        name: new RegExp(`^${dictionary.systemPrompts.content}`),
      })
      const editedContent = "Reworded {locale} {rawQuestion}"
      const missingVariables = initialData.requiredVariables
        .filter((variable) => !["locale", "rawQuestion"].includes(variable))
        .map((variable) => `{${variable}}`)
        .join(", ")
      const expectedError =
        dictionary.systemPrompts.missingPlaceholders.replace(
          "{variables}",
          missingVariables
        )
      fireEvent.change(content, { target: { value: editedContent } })
      await user.click(
        screen.getByRole("button", {
          name: dictionary.systemPrompts.saveHotfix,
        })
      )

      expect(await screen.findByRole("alert")).toHaveTextContent(expectedError)
      expect(content).toHaveValue(editedContent)
      expect(updateSystemPrompt).not.toHaveBeenCalled()
    }
  )

  it("keeps edited content when the producer rejects an update", async () => {
    const user = userEvent.setup()
    const producerError = "The producer rejected this prompt update."
    vi.mocked(updateSystemPrompt).mockResolvedValue({
      success: false,
      error: producerError,
    })
    renderForm()

    const content = screen.getByRole("textbox", {
      name: new RegExp(`^${viDictionary.systemPrompts.content}`),
    })
    const editedContent = initialData.requiredVariables
      .map((variable) => `{${variable}}`)
      .join(" ")
    fireEvent.change(content, { target: { value: editedContent } })
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.systemPrompts.saveHotfix,
      })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(producerError)
    expect(screen.getByText(producerError)).toHaveAttribute(
      "id",
      "prompt-content-error"
    )
    expect(content).toHaveValue(editedContent)
    expect(content).toHaveAttribute("aria-invalid", "true")
    expect(updateSystemPrompt).toHaveBeenCalledWith(initialData.promptType, {
      content: editedContent,
    })
    expect(routerPush).not.toHaveBeenCalled()
  })

  it("prevents new edits during a save and restores the draft after rejection", async () => {
    const user = userEvent.setup()
    let finish!: (
      result: Awaited<ReturnType<typeof updateSystemPrompt>>
    ) => void
    vi.mocked(updateSystemPrompt).mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      })
    )
    renderForm("en", enDictionary)
    const content = screen.getByRole("textbox", { name: /^Prompt content/ })
    const draft = initialData.requiredVariables
      .map((variable) => `{${variable}}`)
      .join(" ")
    fireEvent.change(content, { target: { value: draft } })
    await user.click(screen.getByRole("button", { name: "Save hotfix" }))
    expect(content).toBeDisabled()

    finish({ success: false, error: "Rejected" })
    await waitFor(() => {
      expect(content).toBeEnabled()
      expect(content).toHaveFocus()
    })
    expect(content).toHaveValue(draft)
    expect(screen.getByRole("alert")).toHaveTextContent("Rejected")
  })

  it("keeps the draft and reports a retryable error if the action fails", async () => {
    const user = userEvent.setup()
    vi.mocked(updateSystemPrompt).mockRejectedValueOnce(new Error("network"))
    renderForm("en", enDictionary)
    const content = screen.getByRole("textbox", { name: /^Prompt content/ })
    const draft = initialData.requiredVariables
      .map((variable) => `{${variable}}`)
      .join(" ")
    fireEvent.change(content, { target: { value: draft } })
    await user.click(screen.getByRole("button", { name: "Save hotfix" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(
      enDictionary.systemPrompts.updateError
    )
    expect(content).toHaveValue(draft)
    await waitFor(() => expect(content).toHaveFocus())
    expect(routerPush).not.toHaveBeenCalled()
  })

  it("uses Engine seed variables and accepts moving them within the draft", async () => {
    const user = userEvent.setup()
    const enginePrompt = {
      promptType: "SIGNAL_ENGINE_ASSESSMENT",
      name: "Signapse Signal Engine",
      content: "Assess both directions at {asOfTime}.",
      requiredVariables: ["asOfTime"],
      lastModifiedDate: null,
    }
    renderForm("en", enDictionary, enginePrompt)
    const content = screen.getByRole("textbox", { name: /^Prompt content/ })
    fireEvent.change(content, { target: { value: "Assess both directions." } })
    await user.click(screen.getByRole("button", { name: "Save hotfix" }))
    expect(screen.getByRole("alert")).toHaveTextContent("{asOfTime}")
    expect(updateSystemPrompt).not.toHaveBeenCalled()

    fireEvent.change(content, {
      target: { value: "At {asOfTime}, assess both directions." },
    })
    await user.click(screen.getByRole("button", { name: "Save hotfix" }))
    await waitFor(() =>
      expect(updateSystemPrompt).toHaveBeenCalledWith(enginePrompt.promptType, {
        content: "At {asOfTime}, assess both directions.",
      })
    )
  })

  it("counts and submits Unicode code points at the limit, and rejects one more", async () => {
    const user = userEvent.setup()
    const enginePrompt = {
      promptType: "SIGNAL_ENGINE_ASSESSMENT",
      name: "Signapse Signal Engine",
      content: "Assess at {asOfTime}.",
      requiredVariables: ["asOfTime"],
      lastModifiedDate: null,
    }
    const limitContent = `{asOfTime}${"😀".repeat(9_990)}`
    vi.mocked(updateSystemPrompt).mockResolvedValue({
      success: true,
      data: { ...enginePrompt, content: limitContent },
    })
    renderForm("en", enDictionary, enginePrompt)
    const content = screen.getByRole("textbox", { name: /^Prompt content/ })
    expect(content).not.toHaveAttribute("maxlength")

    fireEvent.change(content, { target: { value: limitContent + "😀" } })
    expect(screen.getByRole("status")).toHaveTextContent("10,001")
    await user.click(screen.getByRole("button", { name: "Save hotfix" }))
    expect(screen.getByRole("alert")).toHaveTextContent(
      enDictionary.systemPrompts.contentTooLong
    )
    expect(updateSystemPrompt).not.toHaveBeenCalled()

    fireEvent.change(content, { target: { value: limitContent } })
    expect(screen.getByRole("status")).toHaveTextContent("10,000")
    await user.click(screen.getByRole("button", { name: "Save hotfix" }))
    await waitFor(() =>
      expect(updateSystemPrompt).toHaveBeenCalledWith(enginePrompt.promptType, {
        content: limitContent,
      })
    )
  })

  it("shows save confirmation and leaves the editor only after API success", async () => {
    const user = userEvent.setup()
    const savedData = {
      ...initialData,
      content: `Updated ${[...initialData.requiredVariables]
        .reverse()
        .map((variable) => `{${variable}}`)
        .join(", ")}`,
    }
    vi.mocked(updateSystemPrompt).mockResolvedValue({
      success: true,
      data: savedData,
    })
    renderForm()

    fireEvent.change(
      screen.getByRole("textbox", {
        name: new RegExp(`^${viDictionary.systemPrompts.content}`),
      }),
      { target: { value: savedData.content } }
    )
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.systemPrompts.saveHotfix,
      })
    )

    await waitFor(() => {
      expect(toast.success).toHaveBeenCalledWith(
        viDictionary.systemPrompts.updateSuccess
      )
      expect(routerPush).toHaveBeenCalledWith("/system-prompts")
      expect(routerRefresh).not.toHaveBeenCalled()
    })
  })
})
