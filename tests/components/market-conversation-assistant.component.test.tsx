// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest"

const {
  createMarketConversation,
  getCurrentMarketConversationTurn,
  getMarketConversationMessages,
  getMarketConversations,
  stopMarketConversationTurn,
  submitMarketConversationMessage,
  streamMarketConversationTurn,
} = vi.hoisted(() => ({
  createMarketConversation: vi.fn(),
  getCurrentMarketConversationTurn: vi.fn(),
  getMarketConversationMessages: vi.fn(),
  getMarketConversations: vi.fn(),
  stopMarketConversationTurn: vi.fn(),
  submitMarketConversationMessage: vi.fn(),
  streamMarketConversationTurn: vi.fn(),
}))

const { getWorkspaceWatchlistAssets } = vi.hoisted(() => ({
  getWorkspaceWatchlistAssets: vi.fn(),
}))

vi.mock("@/app/api/watchlists/action", () => ({ getWorkspaceWatchlistAssets }))

vi.mock("@/app/api/market-conversations/action", () => ({
  createMarketConversation,
  getCurrentMarketConversationTurn,
  getMarketConversationMessages,
  getMarketConversations,
  stopMarketConversationTurn,
  submitMarketConversationMessage,
}))

vi.mock("@/components/market-conversation-assistant/turn-stream", () => ({
  streamMarketConversationTurn,
}))

vi.mock("sonner", () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))

import { vi as viDictionary } from "@/app/lib/i18n/dictionaries/vi"
import { en as enDictionary } from "@/app/lib/i18n/dictionaries/en"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { PermissionProvider } from "@/components/permission-provider"
import { SidebarProvider } from "@/components/ui/sidebar"
import { MarketConversationAssistant } from "@/components/market-conversation-assistant/market-conversation-assistant"

const conversation = {
  id: 42,
  title: "What moved gold today?",
  workspaceId: 7,
  createdDate: "2026-09-24T00:00:00Z",
  lastModifiedDate: "2026-09-24T00:00:00Z",
}

const acceptedTurn = {
  submissionId: 108,
  userMessage: {
    id: 501,
    role: "USER" as const,
    status: "COMPLETED" as const,
    content: "What moved gold today?",
    failureReason: null,
  },
  expiresAt: new Date(Date.now() + 180_000).toISOString(),
  eventsUrl: "/market-conversations/42/turns/108/events",
}

const successfulTurn = {
  userMessage: acceptedTurn.userMessage,
  assistantMessage: {
    id: 502,
    role: "ASSISTANT" as const,
    status: "COMPLETED" as const,
    content: "Gold moved **higher** after the report.",
    failureReason: null,
  },
}

const stoppedTurn = {
  submissionId: 108,
  status: "FAILED" as const,
  expiresAt: acceptedTurn.expiresAt,
  userMessage: acceptedTurn.userMessage,
  assistantMessage: {
    id: 502,
    role: "ASSISTANT" as const,
    status: "FAILED" as const,
    content: null,
    failureReason: "message.market-conversation-turn-stopped",
  },
  progress: [],
  eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
}

function assistantForWorkspace(
  locale: "en" | "vi" = "vi",
  workspaceId: number | null = 7,
  permissions: readonly string[] = []
) {
  return (
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "vi" ? viDictionary : enDictionary}
    >
      <PermissionProvider permissions={permissions}>
        <SidebarProvider defaultOpen>
          <MarketConversationAssistant
            key={workspaceId ?? "no-workspace"}
            displayName="Tam"
            workspaceId={workspaceId}
          />
        </SidebarProvider>
      </PermissionProvider>
    </LocalizationProvider>
  )
}

function renderAssistant(
  locale: "en" | "vi" = "vi",
  workspaceOrPermissions: number | null | readonly string[] = 7
) {
  const workspaceId = Array.isArray(workspaceOrPermissions)
    ? 7
    : (workspaceOrPermissions as number | null)
  const permissions = Array.isArray(workspaceOrPermissions)
    ? workspaceOrPermissions
    : []
  return render(assistantForWorkspace(locale, workspaceId, permissions))
}

async function openHistoryConversation(
  user: ReturnType<typeof userEvent.setup>,
  title: string
) {
  await user.click(
    screen.getByRole("button", {
      name: new RegExp(viDictionary.demoConversation.historyTitle),
    })
  )
  await user.click(await screen.findByRole("option", { name: title }))
}

async function openAndSubmit(message: string) {
  const user = userEvent.setup()
  await user.click(
    screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
  )
  const composer = screen.getByRole("textbox", {
    name: viDictionary.demoConversation.persistedComposerLabel,
  })
  await user.type(composer, message)
  await user.click(
    screen.getByRole("button", { name: viDictionary.demoConversation.send })
  )
  return { composer, user }
}

describe("MarketConversationAssistant submission contract", () => {
  beforeAll(() => {
    Object.defineProperty(window, "PointerEvent", {
      configurable: true,
      value: MouseEvent,
    })
    Object.defineProperty(window, "matchMedia", {
      configurable: true,
      value: vi.fn(
        (media: string) =>
          ({
            matches: media.includes("prefers-reduced-motion"),
            media,
            onchange: null,
            addListener: vi.fn(),
            removeListener: vi.fn(),
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            dispatchEvent: vi.fn(),
          }) as MediaQueryList
      ),
    })
    class TestResizeObserver implements ResizeObserver {
      constructor() {}
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    Object.defineProperty(globalThis, "ResizeObserver", {
      configurable: true,
      value: TestResizeObserver,
    })
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: vi.fn(),
    })
  })

  beforeEach(() => {
    createMarketConversation.mockReset()
    getCurrentMarketConversationTurn.mockReset().mockResolvedValue(null)
    getMarketConversationMessages.mockReset()
    getMarketConversations.mockReset()
    getWorkspaceWatchlistAssets.mockReset()
    stopMarketConversationTurn.mockReset()
    submitMarketConversationMessage.mockReset()
    streamMarketConversationTurn.mockReset()
    createMarketConversation.mockResolvedValue({
      success: true,
      data: conversation,
    })
  })

  afterEach(() => {
    cleanup()
    window.localStorage.removeItem("signapse.assistant-launcher-side")
    vi.unstubAllGlobals()
  })

  it("opens from the icon launcher with the keyboard and restores launcher focus", async () => {
    renderAssistant()
    const user = userEvent.setup()
    const launcher = screen.getByRole("button", {
      name: "Ask Signapse",
    })

    expect(launcher).toHaveAttribute("data-launcher-side", "right")
    expect(launcher).toHaveAccessibleName("Ask Signapse")
    launcher.focus()
    await user.keyboard("{Enter}")
    expect(
      screen.getByText(
        "AI can make mistakes. Please verify important information.",
        { exact: true }
      )
    ).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.close })
    )
    await waitFor(() => expect(launcher).toHaveFocus())
  })

  it("restores the saved launcher side on mount", () => {
    window.localStorage.setItem("signapse.assistant-launcher-side", "left")
    renderAssistant()
    expect(
      screen.getByRole("button", { name: "Ask Signapse" })
    ).toHaveAttribute("data-launcher-side", "left")
  })

  it("hides the watchlist suggestion after an empty result and hides the row while typing", async () => {
    getWorkspaceWatchlistAssets.mockResolvedValue({ totalElements: 0 })
    renderAssistant("en", ["watchlist:read"])
    const user = userEvent.setup()
    const { suggestions } = enDictionary.demoConversation

    await user.click(screen.getByRole("button", { name: "Ask Signapse" }))

    expect(
      await screen.findByRole("button", { name: suggestions.market })
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: suggestions.calendar })
    ).toBeVisible()
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: suggestions.watchlist })
      ).toBeNull()
    )
    expect(getWorkspaceWatchlistAssets).toHaveBeenCalledWith(
      expect.objectContaining({ page: 0, size: 1 })
    )

    await user.type(
      screen.getByRole("textbox", {
        name: enDictionary.demoConversation.persistedComposerLabel,
      }),
      "Gold"
    )
    expect(screen.queryByRole("group", { name: suggestions.label })).toBeNull()
  })

  it("submits a localized suggestion once and restores its exact text for retry", async () => {
    const { suggestions, persistedComposerLabel, send } =
      viDictionary.demoConversation
    const error = "Không thể gửi câu hỏi."
    submitMarketConversationMessage.mockResolvedValue({ success: false, error })
    renderAssistant()
    const user = userEvent.setup()

    await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
    const suggestion = screen.getByRole("button", {
      name: suggestions.watchlist,
    })
    suggestion.focus()
    await user.keyboard("{Enter}{Enter}")

    expect(await screen.findByRole("alert")).toHaveTextContent(error)
    expect(createMarketConversation).toHaveBeenCalledTimes(1)
    expect(submitMarketConversationMessage).toHaveBeenCalledExactlyOnceWith(
      conversation.id,
      { message: suggestions.watchlist },
      expect.any(String)
    )
    const composer = screen.getByRole("textbox", {
      name: persistedComposerLabel,
    })
    expect(composer).toHaveValue(suggestions.watchlist)
    await waitFor(() => expect(composer).toHaveFocus())
    expect(screen.queryByRole("group", { name: suggestions.label })).toBeNull()
    expect(getWorkspaceWatchlistAssets).not.toHaveBeenCalled()

    await user.click(screen.getByRole("button", { name: send }))
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    )
    expect(submitMarketConversationMessage.mock.calls[1]).toEqual(
      submitMarketConversationMessage.mock.calls[0]
    )
  })

  it("changes the launcher side from the chat menu using the keyboard", async () => {
    renderAssistant("en")
    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
    screen
      .getByRole("button", { name: enDictionary.aiAssistant.options })
      .focus()
    await user.keyboard("{Enter}")
    expect(
      screen.getByRole("menuitem", { name: enDictionary.aiAssistant.moveLeft })
    ).toHaveFocus()
    await user.keyboard("{Enter}")
    await user.click(
      screen.getByRole("button", { name: enDictionary.demoConversation.close })
    )
    expect(
      screen.getByRole("button", { name: "Ask Signapse" })
    ).toHaveAttribute("data-launcher-side", "left")
  })

  it("shows the native History empty state only after a successful empty response", async () => {
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )
    let resolveHistory!: (page: { content: never[]; last: boolean }) => void
    getMarketConversations.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveHistory = resolve
      })
    )
    const user = userEvent.setup()
    renderAssistant()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(screen.getByRole("button", { name: /Lịch sử hội thoại:/ }))
    const labels = viDictionary.demoConversation
    expect(await screen.findByText(labels.historyLoading)).toBeVisible()
    expect(screen.queryByText(labels.historyEmpty)).toBeNull()
    resolveHistory({ content: [], last: true })
    expect(await screen.findByText(labels.historyEmpty)).toHaveAttribute(
      "data-slot",
      "command-empty"
    )

    getMarketConversations.mockRejectedValueOnce(
      new Error("History unavailable")
    )
    await user.type(
      screen.getByPlaceholderText(labels.historySearchPlaceholder),
      "gold"
    )
    expect(await screen.findByText("History unavailable")).toBeVisible()
    expect(screen.queryByText(labels.historyEmpty)).toBeNull()
  })

  it("restores ordered progress, updates duplicate step identities once, and preserves collapse", async () => {
    const understanding = {
      stepId: "understanding",
      sequenceNumber: 1,
      stepType: "UNDERSTANDING",
      status: "COMPLETED",
      publicMessage: "  I will check the market context first.\n  Next step.  ",
    }
    const tool = {
      stepId: "tool-1",
      sequenceNumber: 2,
      stepType: "TOOL",
      status: "IN_PROGRESS",
      publicMessage: "Checking market events",
    }
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      submissionId: 108,
      status: "RESERVED",
      expiresAt: acceptedTurn.expiresAt,
      userMessage: acceptedTurn.userMessage,
      progress: [understanding, tool],
      eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=2",
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    const restoredUnderstanding = await screen.findByText(
      /I will check the market context first/,
      { selector: "span[aria-hidden=true]" }
    )
    expect(restoredUnderstanding).toBeVisible()
    expect(restoredUnderstanding.textContent).toBe(understanding.publicMessage)
    expect(await screen.findByText("Checking market events")).toBeVisible()
    expect(await screen.findByText("Đang xử lý")).toBeVisible()
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeDisabled()

    const streamOptions = streamMarketConversationTurn.mock.calls[0]?.[0]
    expect(streamOptions.afterSequence).toBe(2)
    expect(
      screen.queryByRole("status", {
        name: "I will check the market context first.",
      })
    ).not.toBeInTheDocument()
    expect(
      screen.queryByRole("status", { name: "Checking market events" })
    ).not.toBeInTheDocument()
    expect(
      screen.getByRole("status", { name: "Checking market events: Đang chạy" })
    ).toHaveAttribute("aria-live", "off")

    streamOptions.onProgress(tool)
    expect(
      screen.getAllByText("Checking market events", { exact: true })
    ).toHaveLength(1)

    const progress = screen.getByRole("button", {
      name: viDictionary.demoConversation.lookupMarketData,
    })
    await user.click(progress)
    expect(progress).toHaveAttribute("aria-expanded", "false")

    streamOptions.onProgress({
      ...tool,
      sequenceNumber: 3,
      status: "COMPLETED",
      publicMessage: "Market events checked",
    })

    expect(
      await screen.findByText("Market events checked: Hoàn tất", {
        selector: "span[role='status']",
      })
    ).toBeInTheDocument()
    expect(progress).toHaveAttribute("aria-expanded", "false")
    await user.click(progress)
    expect(progress).toHaveAttribute("aria-expanded", "true")
    expect(
      screen.getAllByText("Market events checked", { exact: true })
    ).toHaveLength(1)
  })

  it("shows processing while a restored turn has no understanding message yet", async () => {
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      submissionId: 108,
      status: "RESERVED",
      expiresAt: acceptedTurn.expiresAt,
      userMessage: acceptedTurn.userMessage,
      progress: [],
      eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(await screen.findByText("Đang xử lý")).toBeVisible()
    expect(
      screen.queryByText("I will check the market context first.")
    ).not.toBeInTheDocument()
    expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
  })

  it("shows checking and processing while the restored turn status is unknown", async () => {
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockRejectedValue(
      new Error("Current turn status unavailable")
    )

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(
      await screen.findByText("Đang kiểm tra trạng thái lượt trả lời...")
    ).toBeVisible()
    expect(await screen.findByText("Đang xử lý")).toBeVisible()
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeDisabled()
  })

  it("keeps a saved answer readable but locks the composer when turn verification fails", async () => {
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage, successfulTurn.assistantMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn
      .mockRejectedValueOnce(new Error("Current turn status unavailable"))
      .mockResolvedValueOnce({
        ...acceptedTurn,
        status: "COMPLETED",
        assistantMessage: successfulTurn.assistantMessage,
        progress: [],
      })

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(await screen.findByText("higher")).toBeVisible()
    expect(
      screen.getByText(viDictionary.demoConversation.checkingTurn)
    ).toBeVisible()
    const composer = screen.getByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    expect(composer).toBeDisabled()
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.streamRetry,
      })
    )
    await waitFor(() => expect(composer).toBeEnabled())
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()
  })

  it("reports turn checking while the current-turn request is pending", async () => {
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockReturnValue(new Promise(() => {}))

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(
      screen.getByText(viDictionary.demoConversation.checkingTurn)
    ).toBeVisible()
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeDisabled()
  })

  it("renders a saved answer from the restore response without opening SSE", async () => {
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      submissionId: 108,
      status: "COMPLETED",
      expiresAt: acceptedTurn.expiresAt,
      userMessage: acceptedTurn.userMessage,
      assistantMessage: successfulTurn.assistantMessage,
      progress: [],
      eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
    })

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(await screen.findByText("higher")).toBeVisible()
    expect(streamMarketConversationTurn).not.toHaveBeenCalled()
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()
  })

  it("renders the saved result arriving as a restored stream connects", async () => {
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      ...acceptedTurn,
      status: "RESERVED",
      progress: [
        {
          stepId: "tool-1",
          sequenceNumber: 2,
          stepType: "TOOL",
          status: "IN_PROGRESS",
          publicMessage: "Checking market events",
        },
      ],
    })
    streamMarketConversationTurn.mockResolvedValue(successfulTurn)

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(await screen.findByText("higher")).toBeVisible()
    expect(streamMarketConversationTurn.mock.calls[0]?.[0]).toMatchObject({
      conversationId: 42,
      submissionId: 108,
      afterSequence: 2,
    })
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeEnabled()
  })

  it("stops a restored turn and ignores a late stream result", async () => {
    let resolveStream!: (result: typeof successfulTurn) => void
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      ...acceptedTurn,
      status: "RESERVED",
      progress: [],
    })
    streamMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveStream = resolve
      })
    )
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)
    await user.click(
      await screen.findByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )

    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(stopMarketConversationTurn).toHaveBeenCalledWith(conversation.id)
    await act(async () => resolveStream(successfulTurn))
    expect(screen.queryByText("higher")).not.toBeInTheDocument()
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeEnabled()
  })

  it("retries a backend-confirmed interrupted turn once with its original question", async () => {
    const interruptedAssistant = {
      id: 502,
      role: "ASSISTANT" as const,
      status: "FAILED" as const,
      content: null,
      failureReason: "message.market-conversation-turn-interrupted",
    }
    const retryAcceptedTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: { ...acceptedTurn.userMessage, id: 503 },
      eventsUrl: "/market-conversations/42/turns/109/events",
    }
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage, interruptedAssistant],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      submissionId: 108,
      status: "FAILED",
      expiresAt: acceptedTurn.expiresAt,
      userMessage: acceptedTurn.userMessage,
      assistantMessage: interruptedAssistant,
      progress: [],
      eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
    })
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: retryAcceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    expect(
      await screen.findByText("Lượt trả lời bị gián đoạn. Bạn có thể thử lại.")
    ).toBeVisible()
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()

    await user.dblClick(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.retryTurn,
      })
    )

    await waitFor(() => {
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    })
    expect(submitMarketConversationMessage).toHaveBeenCalledWith(
      conversation.id,
      { message: "What moved gold today?" },
      expect.any(String)
    )
    expect(createMarketConversation).not.toHaveBeenCalled()
  })

  it.each([
    ["before", "2099-01-01T00:00:00Z"],
    ["after", "2020-01-01T00:00:00Z"],
  ])(
    "shows a saved timeout %s its deadline from the persisted reason",
    async (_, expiresAt) => {
      const timedOutAssistant = {
        id: 502,
        role: "ASSISTANT" as const,
        status: "FAILED" as const,
        content: null,
        failureReason: "message.market-conversation-turn-timed-out",
      }
      getMarketConversations.mockResolvedValue({
        content: [conversation],
        last: true,
      })
      getMarketConversationMessages.mockResolvedValue({
        content: [acceptedTurn.userMessage, timedOutAssistant],
        hasMore: false,
        nextBeforeMessageId: null,
      })
      getCurrentMarketConversationTurn.mockResolvedValue({
        submissionId: 108,
        status: "FAILED",
        expiresAt,
        userMessage: acceptedTurn.userMessage,
        assistantMessage: timedOutAssistant,
        progress: [],
        eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
      })

      renderAssistant()
      const user = userEvent.setup()
      await user.click(
        screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
      )
      await openHistoryConversation(user, conversation.title)

      expect(
        await screen.findByText(viDictionary.demoConversation.turnExpired)
      ).toBeVisible()
      expect(
        screen.queryByText(viDictionary.demoConversation.messageFailed)
      ).not.toBeInTheDocument()
    }
  )

  it.each([
    ["before", "2099-01-01T00:00:00Z"],
    ["after", "2020-01-01T00:00:00Z"],
  ])(
    "retains a generic failure and offers retry %s its deadline",
    async (_, expiresAt) => {
      const failedAssistant = {
        id: 502,
        role: "ASSISTANT" as const,
        status: "FAILED" as const,
        content: null,
        failureReason: "message.market-query-failed",
      }
      getMarketConversations.mockResolvedValue({
        content: [conversation],
        last: true,
      })
      getMarketConversationMessages.mockResolvedValue({
        content: [acceptedTurn.userMessage, failedAssistant],
        hasMore: false,
        nextBeforeMessageId: null,
      })
      getCurrentMarketConversationTurn.mockResolvedValue({
        submissionId: 108,
        status: "FAILED",
        expiresAt,
        userMessage: acceptedTurn.userMessage,
        assistantMessage: failedAssistant,
        progress: [],
        eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
      })

      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: {
          ...acceptedTurn,
          submissionId: 109,
          userMessage: { ...acceptedTurn.userMessage, id: 503 },
        },
      })
      streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))

      renderAssistant()
      const user = userEvent.setup()
      await user.click(
        screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
      )
      await openHistoryConversation(user, conversation.title)

      expect(
        await screen.findByText(viDictionary.demoConversation.messageFailed)
      ).toBeVisible()
      expect(
        screen.queryByText(viDictionary.demoConversation.turnExpired)
      ).toBeNull()
      expect(submitMarketConversationMessage).not.toHaveBeenCalled()
      await user.dblClick(
        screen.getByRole("button", {
          name: viDictionary.demoConversation.retryTurn,
        })
      )
      await waitFor(() =>
        expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
      )
      expect(submitMarketConversationMessage).toHaveBeenCalledWith(
        conversation.id,
        { message: acceptedTurn.userMessage.content },
        expect.any(String)
      )
    }
  )

  it("offers retry for a live generic terminal failure", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockResolvedValue({
      ...successfulTurn,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        status: "FAILED",
        content: null,
        failureReason: "message.market-query-failed",
      },
    })

    renderAssistant()
    await openAndSubmit(acceptedTurn.userMessage.content)

    expect(
      await screen.findByText(viDictionary.demoConversation.messageFailed)
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.retryTurn,
      })
    ).toBeEnabled()
  })

  it("labels a live timeout from its persisted failure reason", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockResolvedValue({
      ...successfulTurn,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        status: "FAILED",
        content: null,
        failureReason: "message.market-conversation-turn-timed-out",
      },
    })

    renderAssistant()
    await openAndSubmit(acceptedTurn.userMessage.content)

    expect(
      await screen.findByText(viDictionary.demoConversation.turnExpired)
    ).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.retryTurn,
      })
    ).toBeEnabled()
  })

  it("keeps old workspace responses out after a pending history load", async () => {
    let resolveOldMessages!: (page: {
      content: Array<typeof acceptedTurn.userMessage>
      hasMore: boolean
      nextBeforeMessageId: null
    }) => void
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockReturnValue(
      new Promise((resolve) => {
        resolveOldMessages = resolve
      })
    )
    getCurrentMarketConversationTurn.mockResolvedValue(null)

    const { rerender } = renderAssistant("vi", 7)
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    rerender(assistantForWorkspace("vi", 8))
    resolveOldMessages({
      content: [acceptedTurn.userMessage],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    await waitFor(() => {
      expect(
        screen.queryByText("What moved gold today?", { selector: "p" })
      ).not.toBeInTheDocument()
    })
  })

  it("preserves Shift+Enter and ignores Enter while an IME composition is active", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    const composer = screen.getByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    await user.type(composer, "Line one{Shift>}{Enter}{/Shift}Line two")
    expect(composer).toHaveValue("Line one\nLine two")

    fireEvent.keyDown(composer, {
      key: "Enter",
      isComposing: true,
    })
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()

    await user.keyboard("{Enter}")
    await waitFor(() => {
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    })
  })

  it("retries a connection failure with the same request identity", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Kết nối bị gián đoạn.",
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")

    await waitFor(() => {
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
      expect(composer).toHaveValue("What moved gold today?")
    })

    const firstKey = submitMarketConversationMessage.mock.calls[0]?.[2]
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    )

    await waitFor(() => {
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    })
    expect(submitMarketConversationMessage.mock.calls[1]?.[2]).toBe(firstKey)
  })

  it("shows quota rejection without rendering a completed turn", async () => {
    const quotaError = "Đã vượt hạn mức lượt AI trong tháng."
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: quotaError,
    })

    renderAssistant()
    const { composer } = await openAndSubmit("Try one more question")

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(quotaError)
    })
    expect(composer).toHaveValue("Try one more question")
    expect(
      screen.queryByText("Try one more question", { selector: "p" })
    ).not.toBeInTheDocument()
    expect(getMarketConversationMessages).not.toHaveBeenCalled()
  })

  it("discloses understanding before ordered tool steps and the saved Markdown answer", async () => {
    let resolveAcceptance!: (result: {
      success: true
      data: typeof acceptedTurn
    }) => void
    let resolveStream!: (result: typeof successfulTurn) => void
    submitMarketConversationMessage.mockReturnValue(
      new Promise((resolve) => {
        resolveAcceptance = resolve
      })
    )
    streamMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveStream = resolve
      })
    )

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")

    const question = await screen.findByText("What moved gold today?", {
      selector: "p",
    })
    expect(question).toBeVisible()
    expect(question.closest('[data-slot="bubble"]')).toHaveAttribute(
      "data-variant",
      "muted"
    )
    expect((await screen.findAllByText("Đang gửi"))[0]).toBeVisible()
    const runningLabel = viDictionary.demoConversation.understandingRequest
    const completedLabel = viDictionary.demoConversation.requestUnderstood
    expect(screen.queryByText(runningLabel)).toBeNull()
    resolveAcceptance({ success: true, data: acceptedTurn })
    await waitFor(() => {
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
    })
    expect(
      await screen.findByText("Đã nhận", { selector: "[role=status]" })
    ).toBeVisible()
    expect(
      screen.getByText(runningLabel).closest("[data-status=running]")
    ).toBeTruthy()
    expect(document.querySelector("[data-slot=spinner]")).toBeNull()

    const streamOptions = streamMarketConversationTurn.mock.calls[0]?.[0]
    expect(streamOptions.afterSequence).toBeUndefined()
    const understandingStep = {
      stepId: "understanding",
      sequenceNumber: 1,
      stepType: "UNDERSTANDING",
      status: "IN_PROGRESS",
    }
    await act(async () => streamOptions.onProgress(understandingStep))
    expect(screen.getByText(runningLabel)).toBeVisible()
    expect(screen.queryByRole("button", { name: runningLabel })).toBeNull()
    const publicMessage = "I will check the market context first."
    streamOptions.onProgress({
      ...understandingStep,
      sequenceNumber: 2,
      publicMessage,
    })

    const runningUnderstanding = await screen.findByRole("button", {
      name: runningLabel,
    })
    expect(runningUnderstanding).toHaveAttribute("aria-expanded", "true")
    expect(
      screen.getByText(publicMessage, { selector: "span[aria-hidden=true]" })
    ).toBeVisible()

    streamOptions.onProgress({
      ...understandingStep,
      sequenceNumber: 3,
      status: "COMPLETED",
      publicMessage,
    })
    streamOptions.onProgress({
      stepId: "tool-1",
      sequenceNumber: 4,
      stepType: "TOOL",
      status: "IN_PROGRESS",
      publicMessage: "Checking market events",
    })

    expect(runningUnderstanding).toHaveAccessibleName(runningLabel)
    expect(runningUnderstanding).toHaveAttribute("aria-expanded", "true")
    expect(await screen.findByText("Checking market events")).toBeVisible()
    expect(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.lookupMarketData,
      })
    ).toHaveAttribute("aria-expanded", "true")
    expect(screen.queryByText("Gold moved", { exact: false })).toBeNull()

    streamOptions.onProgress({
      stepId: "tool-1",
      sequenceNumber: 5,
      stepType: "TOOL",
      status: "COMPLETED",
      publicMessage: "Market events checked",
    })
    const trigger = await screen.findByRole("button", {
      name: "Tiến độ: Hoàn tất",
    })
    expect(trigger).toHaveAttribute("data-slot", "trace-collapsible-trigger")
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(
      trigger.querySelector('[data-slot="trace-line"]')
    ).not.toHaveAttribute("data-status", "running")
    expect(trigger.querySelector(".animate-spin")).toBeNull()
    expect(screen.queryByText("Checking market events")).toBeNull()
    expect(screen.getByText("Market events checked")).toBeVisible()
    await user.click(trigger)
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    streamOptions.onProgress({
      stepId: "tool-2",
      sequenceNumber: 6,
      stepType: "TOOL",
      status: "IN_PROGRESS",
      publicMessage: "Checking source details",
    })
    await waitFor(() => {
      expect(
        screen.getByRole("button", {
          name: viDictionary.demoConversation.lookupMarketData,
        })
      ).toHaveAttribute("aria-expanded", "false")
    })

    resolveStream(successfulTurn)
    expect(await screen.findByText("higher")).toBeVisible()
    const completedUnderstanding = screen.getByRole("button", {
      name: completedLabel,
    })
    expect(completedUnderstanding).toHaveAttribute("aria-expanded", "false")
    completedUnderstanding.focus()
    await user.keyboard("{Enter}")
    expect(completedUnderstanding).toHaveAttribute("aria-expanded", "true")
    expect(screen.queryByRole("button", { name: /Telegram/i })).toBeNull()
    expect(
      completedUnderstanding.compareDocumentPosition(
        screen.getByRole("button", { name: "Tiến độ: Chưa hoàn tất" })
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const finalTask = screen.getByRole("button", {
      name: "Tiến độ: Chưa hoàn tất",
    })
    expect(finalTask.querySelector(".animate-spin")).toBeNull()
    expect(finalTask).toHaveAttribute("aria-expanded", "false")
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeEnabled()
  })

  it("updates a failed tool step in place with a localized status", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockImplementation((options) => {
      options.onProgress({
        stepId: "tool-1",
        sequenceNumber: 1,
        stepType: "TOOL",
        status: "IN_PROGRESS",
        publicMessage: "Checking market events",
      })
      options.onProgress({
        stepId: "tool-1",
        sequenceNumber: 2,
        stepType: "TOOL",
        status: "FAILED",
        publicMessage: "Market events lookup failed",
      })
      return new Promise(() => {})
    })

    renderAssistant()
    await openAndSubmit("What moved gold today?")

    const failedTask = await screen.findByRole("button", {
      name: "Tiến độ: Thất bại",
    })
    expect(failedTask).toHaveAttribute("aria-expanded", "true")
    const failedStep = await screen.findByRole("status", {
      name: "Market events lookup failed: Thất bại",
    })
    expect(failedStep).toHaveAttribute("data-slot", "trace-line")
    expect(failedStep).toHaveAttribute("data-status", "error")
    expect(failedStep).toBeVisible()
    expect(
      screen.getAllByText("Market events lookup failed", { exact: true })
    ).toHaveLength(1)
    expect(screen.queryByText("Checking market events")).not.toBeInTheDocument()
  })

  it("keeps one new idempotency key across an uncertain failed-turn retry", async () => {
    const failedTurn = {
      ...successfulTurn,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        status: "FAILED" as const,
        content: null,
        failureReason: "message.market-query-failed",
      },
    }
    const retryAcceptedTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: { ...acceptedTurn.userMessage, id: 503 },
      eventsUrl: "/market-conversations/42/turns/109/events",
    }
    let resolveUncertainRetry: (result: {
      success: false
      error: string
    }) => void = () => {}
    const uncertainRetry = new Promise<{ success: false; error: string }>(
      (resolve) => {
        resolveUncertainRetry = resolve
      }
    )
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockReturnValueOnce(uncertainRetry)
      .mockResolvedValueOnce({ success: true, data: retryAcceptedTurn })
    streamMarketConversationTurn
      .mockResolvedValueOnce(failedTurn)
      .mockReturnValueOnce(new Promise(() => {}))

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    await screen.findByRole("button", { name: "Thử lại" })
    const firstKey = submitMarketConversationMessage.mock.calls[0]?.[2]
    const retry = screen.getByRole("button", { name: "Thử lại" })
    await user.dblClick(retry)

    await waitFor(() => {
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    })

    const uncertainRetryCall = submitMarketConversationMessage.mock.calls[1]
    expect(uncertainRetryCall?.[2]).not.toBe(firstKey)
    expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)

    resolveUncertainRetry({ success: false, error: "Network error" })
    expect(await screen.findByText("Network error")).toBeVisible()
    await user.click(retry)

    await waitFor(() => {
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(3)
    })
    expect(submitMarketConversationMessage.mock.calls[2]).toEqual(
      uncertainRetryCall
    )
  })

  it("keeps the composer locked after a stream error and reconnects without a cursor before progress", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      submissionId: acceptedTurn.submissionId,
      status: "RESERVED",
      expiresAt: acceptedTurn.expiresAt,
      userMessage: acceptedTurn.userMessage,
      progress: [],
      eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
    })
    streamMarketConversationTurn
      .mockRejectedValueOnce(new Error("Connection dropped"))
      .mockReturnValueOnce(new Promise(() => {}))

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    const reconnect = await screen.findByRole("button", {
      name: "Kết nối lại",
    })
    expect(
      await screen.findByText("Đang kiểm tra trạng thái lượt trả lời...")
    ).toBeVisible()
    expect(
      screen.queryByRole("button", {
        name: viDictionary.demoConversation.retryTurn,
      })
    ).not.toBeInTheDocument()
    const composer = screen.getByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    expect(composer).toBeDisabled()
    await user.click(reconnect)

    await waitFor(() => {
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    })
    expect(streamMarketConversationTurn.mock.calls[1]?.[0]).toMatchObject({
      conversationId: 42,
      submissionId: 108,
    })
    expect(
      streamMarketConversationTurn.mock.calls[1]?.[0].afterSequence
    ).toBeUndefined()
  })

  it.each([false, true])(
    "ignores an older reconnect snapshot after Stop (new submission: %s)",
    async (submitNewTurn) => {
      const runningSnapshot = {
        ...acceptedTurn,
        status: "RESERVED" as const,
        progress: [],
      }
      let resolveSnapshot!: (snapshot: typeof runningSnapshot) => void
      getCurrentMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => {
          resolveSnapshot = resolve
        })
      )
      submitMarketConversationMessage
        .mockResolvedValueOnce({ success: true, data: acceptedTurn })
        .mockResolvedValueOnce({
          success: true,
          data: {
            ...acceptedTurn,
            submissionId: 109,
            userMessage: {
              ...acceptedTurn.userMessage,
              id: 503,
              content: "A new question",
            },
          },
        })
      streamMarketConversationTurn
        .mockRejectedValueOnce(new Error("Connection dropped"))
        .mockReturnValue(new Promise(() => {}))
      stopMarketConversationTurn.mockResolvedValue({
        success: true,
        data: stoppedTurn,
      })

      renderAssistant()
      const { composer, user } = await openAndSubmit(
        acceptedTurn.userMessage.content
      )
      await user.click(
        await screen.findByRole("button", { name: "Kết nối lại" })
      )
      expect(getCurrentMarketConversationTurn).toHaveBeenCalledTimes(1)
      await user.click(
        screen.getByRole("button", { name: viDictionary.demoConversation.stop })
      )
      expect(
        await screen.findByText(viDictionary.demoConversation.turnStopped)
      ).toBeVisible()
      expect(composer).toBeEnabled()

      if (submitNewTurn) {
        await user.type(composer, "A new question")
        await user.click(
          screen.getByRole("button", {
            name: viDictionary.demoConversation.send,
          })
        )
        await waitFor(() =>
          expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
        )
      }

      await act(async () => resolveSnapshot(runningSnapshot))
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(
        submitNewTurn ? 2 : 1
      )
      if (submitNewTurn) {
        expect(composer).toBeDisabled()
        expect(
          screen.getByText("A new question", { selector: "p" })
        ).toBeVisible()
      } else {
        expect(composer).toBeEnabled()
      }
    }
  )

  it("ignores a failed reconnect check after Stop is confirmed", async () => {
    let rejectSnapshot!: (error: Error) => void
    getCurrentMarketConversationTurn.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectSnapshot = reject
      })
    )
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockRejectedValue(
      new Error("Connection dropped")
    )
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit(
      acceptedTurn.userMessage.content
    )
    await user.click(await screen.findByRole("button", { name: "Kết nối lại" }))
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.stop })
    )
    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()

    await act(async () => rejectSnapshot(new Error("Connection dropped")))
    expect(
      screen.queryByText(viDictionary.demoConversation.checkingTurn)
    ).toBeNull()
    expect(composer).toBeEnabled()
  })

  it("keeps the manually collapsed understanding step through reconnect from sequence zero", async () => {
    let interrupt!: (error: Error) => void
    const publicMessage = "I will check the market context first."
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    getCurrentMarketConversationTurn.mockResolvedValue({
      submissionId: acceptedTurn.submissionId,
      status: "RESERVED",
      expiresAt: acceptedTurn.expiresAt,
      userMessage: acceptedTurn.userMessage,
      progress: [
        {
          stepId: "tool-zero",
          sequenceNumber: 0,
          stepType: "TOOL",
          status: "IN_PROGRESS",
          publicMessage: "Checking market events",
        },
      ],
      eventsUrl: "/market-conversations/42/turns/108/events?afterSequence=0",
    })
    streamMarketConversationTurn
      .mockImplementationOnce((options) => {
        options.onProgress({
          stepId: "understanding",
          sequenceNumber: 0,
          stepType: "UNDERSTANDING",
          status: "IN_PROGRESS",
          publicMessage,
        })
        return new Promise((_resolve, reject) => {
          interrupt = reject
        })
      })
      .mockReturnValueOnce(new Promise(() => {}))

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    const runningLabel = viDictionary.demoConversation.understandingRequest
    const trigger = await screen.findByRole("button", { name: runningLabel })
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    await user.click(trigger)
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    interrupt(new Error("Connection dropped"))

    const reconnect = await screen.findByRole("button", {
      name: "Kết nối lại",
    })
    expect(trigger).toHaveAccessibleName(
      viDictionary.demoConversation.understandingInterrupted
    )
    expect(trigger.querySelector(".animate-spin")).toBeNull()
    await user.click(reconnect)

    await waitFor(() => {
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    })
    expect(streamMarketConversationTurn.mock.calls[1]?.[0]).toMatchObject({
      conversationId: 42,
      submissionId: 108,
      afterSequence: 0,
    })
    expect(trigger).toHaveAccessibleName(runningLabel)
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    expect(
      screen.getByText(publicMessage, { selector: "span[aria-hidden=true]" })
    ).not.toBeVisible()
  })

  it("uses the English progress labels for the same turn pattern", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockImplementation((options) => {
      options.onProgress({
        stepId: "tool-1",
        sequenceNumber: 1,
        stepType: "TOOL",
        status: "IN_PROGRESS",
        publicMessage: "Checking market context",
      })
      return new Promise(() => {})
    })

    renderAssistant("en")
    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
    const composer = screen.getByRole("textbox", { name: "Message" })
    await user.type(composer, "What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Send" }))

    expect((await screen.findAllByText("Received"))[0]).toBeVisible()
    expect(
      await screen.findByRole("button", { name: "Looking up market data" })
    ).toBeVisible()
  })

  it("keeps Stop enabled with an empty locked draft and restores Send focus after confirmation", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await waitFor(() => expect(composer).toBeDisabled())
    expect(composer).toHaveValue("")

    const stop = screen.getByRole("button", {
      name: viDictionary.demoConversation.stop,
    })
    expect(stop).toHaveAttribute("type", "button")
    expect(stop).toBeEnabled()
    expect(stop.parentElement).toHaveAttribute("data-align", "block-end")
    stop.focus()
    await user.keyboard("{Enter}")

    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(stopMarketConversationTurn).toHaveBeenCalledWith(42)
    expect(getCurrentMarketConversationTurn).not.toHaveBeenCalled()
    expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    expect(
      screen.queryByText(viDictionary.demoConversation.taskProgress)
    ).toBeNull()
    expect(composer).toBeEnabled()
    expect(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    ).toBeDisabled()
    expect(document.activeElement).toBe(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    )
  })

  it("allows a new submission after Stop even if the old stream returns late", async () => {
    let resolveOldStream!: (result: typeof successfulTurn) => void
    let resolveNewSubmission!: (result: {
      success: false
      error: string
    }) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveNewSubmission = resolve
          })
      )
    streamMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveOldStream = resolve
      })
    )
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.stop })
    )
    await waitFor(() => expect(composer).toBeEnabled())

    await user.type(composer, "A new question")
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    )
    expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    await act(async () => resolveOldStream(successfulTurn))

    expect(screen.getByText("A new question", { selector: "p" })).toBeVisible()
    expect(composer).toBeDisabled()
    expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    await act(async () =>
      resolveNewSubmission({ success: false, error: "Network error" })
    )
    expect(await screen.findByText("Network error")).toBeVisible()
  })

  it("keeps the composer locked while a Stop request is awaiting confirmation", async () => {
    const completedSnapshot = {
      ...stoppedTurn,
      status: "COMPLETED" as const,
      assistantMessage: successfulTurn.assistantMessage,
    }
    let resolveStream!: (result: typeof successfulTurn) => void
    let resolveStop!: (result: {
      success: true
      data: typeof completedSnapshot
    }) => void
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveStream = resolve
      })
    )
    stopMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveStop = resolve
      })
    )

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.stop })
    )
    await act(async () => resolveStream(successfulTurn))
    expect(composer).toBeDisabled()

    await act(async () =>
      resolveStop({ success: true, data: completedSnapshot })
    )
    await waitFor(() => expect(composer).toBeEnabled())
  })

  it("keeps the understanding and visible tool steps before the confirmed stop marker", async () => {
    const progress = [
      {
        stepId: "understanding",
        sequenceNumber: 1,
        stepType: "UNDERSTANDING" as const,
        status: "IN_PROGRESS" as const,
        publicMessage: "I will check the market context first.",
      },
      {
        stepId: "tool-1",
        sequenceNumber: 2,
        stepType: "TOOL" as const,
        status: "IN_PROGRESS" as const,
        publicMessage: "Checking market events",
      },
    ]
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockImplementation((options) => {
      progress.forEach((step) => options.onProgress(step))
      return new Promise(() => {})
    })
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: {
        ...stoppedTurn,
        progress: [
          ...progress,
          { ...progress[0], sequenceNumber: 3, status: "FAILED" as const },
        ],
      },
    })

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    const question = await screen.findByText("What moved gold today?", {
      selector: "p",
    })
    const understanding = await screen.findByRole("button", {
      name: viDictionary.demoConversation.understandingRequest,
    })
    expect(understanding).toHaveAttribute("aria-expanded", "true")
    const tool = await screen.findByText("Checking market events")
    const stop = screen.getByRole("button", {
      name: viDictionary.demoConversation.stop,
    })
    await user.click(stop)
    const marker = await screen.findByText(
      viDictionary.demoConversation.turnStopped
    )
    expect(understanding).toHaveAccessibleName(
      viDictionary.demoConversation.understandingStopped
    )
    expect(understanding).toHaveAttribute("aria-expanded", "false")
    expect(understanding.querySelector(".animate-spin")).toBeNull()

    for (const [before, after] of [
      [question, understanding],
      [understanding, tool],
      [tool, marker],
    ]) {
      expect(
        before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    }
    expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull()
  })

  it("verifies an unacknowledged stop before adding the marker", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
    getCurrentMarketConversationTurn.mockResolvedValue(stoppedTurn)

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )

    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(getCurrentMarketConversationTurn).toHaveBeenCalledWith(42)
    expect(stopMarketConversationTurn).toHaveBeenCalledWith(42)
  })

  it("does not add a stop marker when the outcome cannot be verified", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    getCurrentMarketConversationTurn.mockResolvedValue(null)

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )

    expect(await screen.findByRole("alert")).toHaveTextContent(
      viDictionary.demoConversation.stopUnverified
    )
    expect(
      screen.queryByText(viDictionary.demoConversation.turnStopped)
    ).toBeNull()
    expect(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    ).toBeEnabled()
  })

  it("keeps Stop active when verification confirms the turn is still running", async () => {
    const stillRunningTurn = {
      ...stoppedTurn,
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    getCurrentMarketConversationTurn.mockResolvedValue(stillRunningTurn)

    renderAssistant()
    const { user, composer } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )

    expect(
      await screen.findByText(viDictionary.demoConversation.stopStillRunning)
    ).toBeVisible()
    expect(
      screen.queryByText(viDictionary.demoConversation.turnStopped)
    ).toBeNull()
    expect(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    ).toBeEnabled()
    expect(composer).toBeDisabled()
  })

  it("shows a saved Markdown answer when completion wins the stop race", async () => {
    const completedSnapshot = {
      ...stoppedTurn,
      status: "COMPLETED" as const,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        content: "The saved **answer** is ready.",
      },
    }
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: completedSnapshot,
    })

    renderAssistant()
    const { user, composer } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )

    expect(await screen.findByText("answer")).toBeVisible()
    expect(
      screen.queryByText(viDictionary.demoConversation.turnStopped)
    ).toBeNull()
    expect(composer).toBeEnabled()
  })

  it("ignores a late stream answer after the stop result is confirmed", async () => {
    let resolveLateStream!: (result: typeof successfulTurn) => void
    const lateStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveLateStream = resolve
    })
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(lateStream)
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )
    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()

    await act(async () => {
      resolveLateStream(successfulTurn)
      await lateStream
    })

    expect(
      screen.getByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(screen.queryByText("higher")).toBeNull()
    expect(composer).toBeEnabled()
  })

  it("stops the conversation's current turn when an older tab shows another run", async () => {
    const currentTurn = {
      ...stoppedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Question submitted from the other tab",
      },
      assistantMessage: {
        ...stoppedTurn.assistantMessage,
        id: 602,
      },
    }
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: currentTurn,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [
        acceptedTurn.userMessage,
        successfulTurn.assistantMessage,
        currentTurn.userMessage,
        currentTurn.assistantMessage,
      ],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.stop,
      })
    )

    expect(
      await screen.findByText("Question submitted from the other tab", {
        selector: "p",
      })
    ).toBeVisible()
    expect(await screen.findByText("higher")).toBeVisible()
    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(stopMarketConversationTurn).toHaveBeenCalledWith(42)
  })

  it("shows persisted stop markers after reopening a conversation", async () => {
    const stoppedAssistant = {
      ...stoppedTurn.assistantMessage,
    }
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [acceptedTurn.userMessage, stoppedAssistant],
      hasMore: false,
      nextBeforeMessageId: null,
    })
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    )

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(screen.getByRole("button", { name: /Lịch sử hội thoại:/ }))
    await user.click(
      await screen.findByRole("option", { name: conversation.title })
    )

    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
  })

  it("stops after stream reconnection with the English control and marker labels", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn
      .mockRejectedValueOnce(new Error("Connection dropped"))
      .mockReturnValueOnce(new Promise(() => {}))
    getCurrentMarketConversationTurn.mockResolvedValue({
      ...acceptedTurn,
      status: "RESERVED",
      progress: [],
    })
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant("en")
    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
    const composer = screen.getByRole("textbox", { name: "Message" })
    await user.type(composer, "What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Send" }))
    const reconnect = await screen.findByRole("button", { name: "Reconnect" })
    await user.click(reconnect)
    await waitFor(() => {
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    })
    expect(composer).toBeDisabled()

    const stop = screen.getByRole("button", { name: "Stop" })
    await user.pointer({
      keys: "[TouchA>]",
      target: stop,
    })
    await user.pointer({
      keys: "[/TouchA]",
      target: stop,
    })

    expect(await screen.findByText("You stopped this turn.")).toBeVisible()
    expect(stopMarketConversationTurn).toHaveBeenCalledWith(42)
    expect(composer).toBeEnabled()
  })
})
