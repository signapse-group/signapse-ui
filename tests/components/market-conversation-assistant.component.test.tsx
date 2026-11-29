// @vitest-environment jsdom

import {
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
  submitMarketConversationMessage,
  streamMarketConversationTurn,
} = vi.hoisted(() => ({
  createMarketConversation: vi.fn(),
  getCurrentMarketConversationTurn: vi.fn(),
  getMarketConversationMessages: vi.fn(),
  getMarketConversations: vi.fn(),
  submitMarketConversationMessage: vi.fn(),
  streamMarketConversationTurn: vi.fn(),
}))

vi.mock("@/app/api/market-conversations/action", () => ({
  createMarketConversation,
  getCurrentMarketConversationTurn,
  getMarketConversationMessages,
  getMarketConversations,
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

function assistantForWorkspace(
  locale: "en" | "vi" = "vi",
  workspaceId: number | null = 7
) {
  return (
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "vi" ? viDictionary : enDictionary}
    >
      <SidebarProvider defaultOpen>
        <MarketConversationAssistant
          key={workspaceId ?? "no-workspace"}
          displayName="Tam"
          workspaceId={workspaceId}
        />
      </SidebarProvider>
    </LocalizationProvider>
  )
}

function renderAssistant(
  locale: "en" | "vi" = "vi",
  workspaceId: number | null = 7
) {
  return render(assistantForWorkspace(locale, workspaceId))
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
    submitMarketConversationMessage.mockReset()
    streamMarketConversationTurn.mockReset()
    createMarketConversation.mockResolvedValue({
      success: true,
      data: conversation,
    })
  })

  afterEach(cleanup)

  it("renders the approved launcher pill and AI notice", async () => {
    renderAssistant()
    const user = userEvent.setup()
    const launcher = screen.getByRole("button", {
      name: "Ask Signapse",
    })

    expect(launcher).toHaveTextContent("Ask Signapse")
    await user.click(launcher)
    expect(
      screen.getByText(
        "AI can make mistakes. Please verify important information.",
        { exact: true }
      )
    ).toBeVisible()
  })

  it("restores ordered progress, updates duplicate step identities once, and preserves collapse", async () => {
    const understanding = {
      stepId: "understanding",
      sequenceNumber: 1,
      stepType: "UNDERSTANDING",
      status: "COMPLETED",
      publicMessage: "I will check the market context first.",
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

    expect(
      await screen.findByText("I will check the market context first.")
    ).toBeVisible()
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

    streamOptions.onProgress(tool)
    expect(
      screen.getAllByText("Checking market events", { exact: true })
    ).toHaveLength(1)

    const progress = screen.getByRole("button", {
      name: "Tiến độ: Đang xử lý",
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

  it("does not offer retry for a generic failure before its expiry", async () => {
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
      expiresAt: "2099-01-01T00:00:00Z",
      userMessage: acceptedTurn.userMessage,
      assistantMessage: failedAssistant,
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
      await screen.findByText(viDictionary.demoConversation.messageFailed)
    ).toBeVisible()
    expect(
      screen.queryByRole("button", {
        name: viDictionary.demoConversation.retryTurn,
      })
    ).not.toBeInTheDocument()
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()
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

  it("renders an understanding message before ordered task steps and the saved Markdown answer", async () => {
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
    resolveAcceptance({ success: true, data: acceptedTurn })
    await waitFor(() => {
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
    })
    expect((await screen.findAllByText("Đã nhận câu hỏi"))[0]).toBeVisible()

    const streamOptions = streamMarketConversationTurn.mock.calls[0]?.[0]
    expect(streamOptions.afterSequence).toBeUndefined()
    streamOptions.onProgress({
      stepId: "understanding",
      sequenceNumber: 1,
      stepType: "UNDERSTANDING",
      status: "COMPLETED",
      publicMessage: "I will check the market context first.",
    })
    streamOptions.onProgress({
      stepId: "tool-1",
      sequenceNumber: 2,
      stepType: "TOOL",
      status: "IN_PROGRESS",
      publicMessage: "Checking market events",
    })

    expect(
      await screen.findByText("I will check the market context first.")
    ).toBeVisible()
    expect(await screen.findByText("Checking market events")).toBeVisible()
    expect(
      screen.getByRole("button", { name: "Tiến độ: Đang xử lý" })
    ).toHaveAttribute("aria-expanded", "true")
    expect(screen.queryByText("Gold moved", { exact: false })).toBeNull()

    streamOptions.onProgress({
      stepId: "tool-1",
      sequenceNumber: 3,
      stepType: "TOOL",
      status: "COMPLETED",
      publicMessage: "Market events checked",
    })
    await waitFor(() => {
      expect(screen.getByText("Market events checked")).toBeVisible()
    })
    expect(screen.queryByText("Checking market events")).toBeNull()

    await user.click(screen.getByRole("button", { name: "Tiến độ: Hoàn tất" }))
    expect(
      screen.getByRole("button", { name: "Tiến độ: Hoàn tất" })
    ).toHaveAttribute("aria-expanded", "false")
    streamOptions.onProgress({
      stepId: "tool-2",
      sequenceNumber: 4,
      stepType: "TOOL",
      status: "IN_PROGRESS",
      publicMessage: "Checking source details",
    })
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "Tiến độ: Đang xử lý" })
      ).toHaveAttribute("aria-expanded", "false")
    })

    resolveStream(successfulTurn)
    expect(await screen.findByText("higher")).toBeVisible()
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

    const failedStep = await screen.findByText("Market events lookup failed", {
      exact: true,
    })
    expect(failedStep).toBeVisible()
    expect(
      screen.getAllByText("Market events lookup failed", { exact: true })
    ).toHaveLength(1)
    expect(screen.queryByText("Checking market events")).not.toBeInTheDocument()
  })

  it("keeps one new idempotency key across an uncertain expired-turn retry", async () => {
    const expiredTurn = {
      ...acceptedTurn,
      expiresAt: new Date(Date.now() - 1_000).toISOString(),
    }
    const failedTurn = {
      ...successfulTurn,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        status: "FAILED" as const,
        content: null,
        failureReason: "Turn expired",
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
      .mockResolvedValueOnce({ success: true, data: expiredTurn })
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

  it("retains sequence zero as the reconnect cursor after receiving that update", async () => {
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
          stepId: "tool-zero",
          sequenceNumber: 0,
          stepType: "TOOL",
          status: "IN_PROGRESS",
          publicMessage: "Checking market events",
        })
        return Promise.reject(new Error("Connection dropped"))
      })
      .mockReturnValueOnce(new Promise(() => {}))

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    const reconnect = await screen.findByRole("button", {
      name: "Kết nối lại",
    })
    await user.click(reconnect)

    await waitFor(() => {
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    })
    expect(streamMarketConversationTurn.mock.calls[1]?.[0]).toMatchObject({
      conversationId: 42,
      submissionId: 108,
      afterSequence: 0,
    })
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

    expect((await screen.findAllByText("Question received"))[0]).toBeVisible()
    expect(
      await screen.findByRole("button", { name: "Progress: In progress" })
    ).toBeVisible()
  })
})
