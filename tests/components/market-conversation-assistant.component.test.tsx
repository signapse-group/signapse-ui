// @vitest-environment jsdom

vi.mock("@/lib/consent", () => ({
  usePreferences: () => true,
  preferencesAllowed: () => true,
  onPreferenceGrant: () => undefined,
  preferenceStore: (key: "localStorage" | "sessionStorage") => window[key],
}))
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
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
import {
  dispatchMarketChartAskContext,
  MARKET_CHART_ASK_CONTEXT_EVENT,
  MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
} from "@/app/lib/market-query/chart-context-events"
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

const chartInspectionResult = {
  targetChart: {
    workspaceId: 7,
    assetId: 11,
    assetSymbol: "BTC",
    timeframe: "1h",
  },
  drawingSetRevision: 12,
  status: "MATCHED" as const,
  selection: "ALL" as const,
  candidates: [
    {
      label: "A",
      drawingId: "3a73cfd5-d888-4eae-8c92-32be12932ef8",
      version: 1,
      drawingType: "horizontal-line",
      anchors: [{ timestamp: 1796403600000, price: 90000 }],
      style: { color: "blue" as const, size: 1 },
      source: "USER_DRAWN" as const,
      priceAtTime: null,
    },
    {
      label: "B",
      drawingId: "91b21382-55fe-4824-83be-cb619544f37d",
      version: 2,
      drawingType: "horizontal-line",
      anchors: [{ timestamp: 1796403600000, price: 90000 }],
      style: { color: "blue" as const, size: 1 },
      source: "USER_DRAWN" as const,
      priceAtTime: null,
    },
  ],
  selectedCandidateLabel: null,
  totalCount: 2,
  unreadCount: 0,
  deletedLabels: [],
  nextOffset: null,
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

function assistantTree(
  locale: "en" | "vi" = "vi",
  permissions: readonly string[] = [],
  workspaceId: number | null = 7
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
  permissions: readonly string[] = [],
  workspaceId: number | null = 7
) {
  return render(assistantTree(locale, permissions, workspaceId))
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

function stubResizeObserver() {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
}

async function openAndSubmit(message: string, locale: "en" | "vi" = "vi") {
  const user = userEvent.setup()
  const dictionary = locale === "vi" ? viDictionary : enDictionary
  await user.click(
    screen.getByRole("button", { name: dictionary.aiAssistant.launcher })
  )
  const composer = screen.getByRole("textbox", {
    name: dictionary.demoConversation.persistedComposerLabel,
  })
  await user.type(composer, message)
  await user.click(
    screen.getByRole("button", { name: dictionary.demoConversation.send })
  )
  return { composer, user }
}

describe("MarketConversationAssistant submission contract", () => {
  let mobileViewport = false
  let reducedMotion = true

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
            matches:
              (reducedMotion && media.includes("prefers-reduced-motion")) ||
              (!mobileViewport && media === "(min-width: 768px)"),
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
    mobileViewport = false
    reducedMotion = true
    window.localStorage.removeItem("signapse.assistant-launcher-side")
    window.localStorage.removeItem("signapse.assistant-launcher-position")
    vi.unstubAllGlobals()
  })

  it("opens from the icon launcher with the keyboard and restores launcher focus", async () => {
    window.localStorage.setItem("signapse.assistant-launcher-side", "left")
    renderAssistant()
    const user = userEvent.setup()
    const launcher = screen.getByRole("button", {
      name: "Ask Signapse",
    })

    expect(launcher).toHaveAccessibleName("Ask Signapse")
    expect(launcher.parentElement?.style.getPropertyValue("--launcher-x")).toBe(
      "0"
    )
    launcher.focus()
    await user.keyboard("{Enter}")
    expect(
      screen.getByText(
        "AI can make mistakes. Please verify important information.",
        { exact: true }
      )
    ).toBeVisible()
    expect(screen.queryByRole("button", { name: "Tùy chọn chat" })).toBeNull()
    await user.keyboard("{Escape}")
    await waitFor(() => expect(launcher).toHaveFocus())
    await user.click(launcher)
    expect(await screen.findByRole("dialog")).toBeVisible()
  })

  it("keeps chart context immutable for retries", async () => {
    getMarketConversations.mockResolvedValue({ content: [], last: true })
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    const firstContext = {
      workspaceId: 7,
      assetId: 11,
      assetSymbol: "BTC",
      timeframe: "1h",
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
    }
    const updatedContext = {
      ...firstContext,
      timeframe: "4h",
      visibleFrom: "2026-11-20T00:00:00Z",
      visibleTo: "2026-11-30T00:00:00Z",
    }

    act(() =>
      dispatchMarketChartAskContext({ action: "open", context: firstContext })
    )
    const composer = await screen.findByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    expect(await screen.findByText("Biểu đồ: BTC · 1h")).toBeVisible()
    await user.type(composer, "Vẽ vùng hỗ trợ")
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    )
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    )

    act(() =>
      dispatchMarketChartAskContext({
        action: "update",
        context: updatedContext,
      })
    )
    expect(await screen.findByText("Biểu đồ: BTC · 4h")).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    )
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    )

    expect(submitMarketConversationMessage.mock.calls[0]?.[1]).toEqual({
      message: "Vẽ vùng hỗ trợ",
      chartContext: {
        workspaceId: 7,
        assetId: 11,
        timeframe: "1h",
        visibleFrom: "2026-11-30T08:00:00Z",
        visibleTo: "2026-11-30T14:00:00Z",
      },
    })
    expect(submitMarketConversationMessage.mock.calls[1]?.[1]).toEqual(
      submitMarketConversationMessage.mock.calls[0]?.[1]
    )
    expect(submitMarketConversationMessage.mock.calls[1]?.[2]).toBe(
      submitMarketConversationMessage.mock.calls[0]?.[2]
    )
  })

  it("captures the visible chart range at Send time after an immediate pan or zoom", async () => {
    getMarketConversations.mockResolvedValue({ content: [], last: true })
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    const initialRange = {
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
    }
    const pannedRange = {
      visibleFrom: "2026-11-29T08:00:00Z",
      visibleTo: "2026-11-29T14:00:00Z",
    }
    const initialDrawingContext = {
      visibleDrawingReferences: [
        { drawingId: "00000000-0000-4000-8000-000000000021", version: 1 },
        { drawingId: "00000000-0000-4000-8000-000000000022", version: 3 },
        { drawingId: "00000000-0000-4000-8000-000000000023", version: 2 },
      ],
      selectedDrawingReference: {
        drawingId: "00000000-0000-4000-8000-000000000022",
        version: 3,
      },
      mostRecentHandDrawnReference: {
        drawingId: "00000000-0000-4000-8000-000000000023",
        version: 2,
      },
      drawingSetRevision: 9,
    }
    const drawingContext = initialDrawingContext
    let visibleRange = initialRange
    const context = {
      workspaceId: 7,
      assetId: 11,
      assetSymbol: "BTC",
      timeframe: "1h",
      sourceTabId: "chart-tab-a",
      ...initialRange,
    }

    act(() =>
      window.dispatchEvent(
        new CustomEvent(MARKET_CHART_ASK_CONTEXT_EVENT, {
          detail: {
            action: "open",
            context,
            getVisibleTimeRange: () => visibleRange,
            getDrawingContext: () => drawingContext,
          },
        })
      )
    )
    const composer = await screen.findByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    await user.type(composer, "Vẽ vùng hỗ trợ")
    const send = screen.getByRole("button", {
      name: viDictionary.demoConversation.send,
    })
    await waitFor(() => expect(send).toBeEnabled())

    visibleRange = pannedRange
    await user.click(send)

    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    )
    expect(submitMarketConversationMessage.mock.calls[0]?.[1]).toEqual({
      message: "Vẽ vùng hỗ trợ",
      chartContext: {
        workspaceId: 7,
        assetId: 11,
        timeframe: "1h",
        sourceTabId: "chart-tab-a",
        ...pannedRange,
        ...initialDrawingContext,
      },
    })

    visibleRange = initialRange
    drawingContext.visibleDrawingReferences[0]!.version = 9
    drawingContext.drawingSetRevision = 10
    await user.click(send)
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    )
    expect(submitMarketConversationMessage.mock.calls[1]?.[1]).toEqual(
      submitMarketConversationMessage.mock.calls[0]?.[1]
    )
    expect(submitMarketConversationMessage.mock.calls[1]?.[2]).toBe(
      submitMarketConversationMessage.mock.calls[0]?.[2]
    )
  })

  it("keeps chart-originated Send disabled until a visible range is available", async () => {
    getMarketConversations.mockResolvedValue({ content: [], last: true })
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    const context = {
      workspaceId: 7,
      assetId: 11,
      assetSymbol: "BTC",
      timeframe: "1h",
    }
    let visibleRange: {
      visibleFrom: string
      visibleTo: string
    } | null = null
    const getVisibleTimeRange = () => visibleRange

    act(() =>
      window.dispatchEvent(
        new CustomEvent(MARKET_CHART_ASK_CONTEXT_EVENT, {
          detail: { action: "open", context, getVisibleTimeRange },
        })
      )
    )
    const composer = await screen.findByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    const send = screen.getByRole("button", {
      name: viDictionary.demoConversation.send,
    })
    await waitFor(() => expect(send).toBeDisabled())
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()

    visibleRange = {
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
    }
    act(() =>
      window.dispatchEvent(
        new CustomEvent(MARKET_CHART_ASK_CONTEXT_EVENT, {
          detail: { action: "update", context, getVisibleTimeRange },
        })
      )
    )
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Vẽ vùng hỗ trợ")
    await user.click(send)

    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    )
    expect(submitMarketConversationMessage.mock.calls[0]?.[1]).toMatchObject({
      chartContext: { ...visibleRange },
    })
  })

  it("retries chart history lookup before creating a conversation after a lookup failure", async () => {
    let resolveRetry!: (value: { content: never[]; last: boolean }) => void
    const retryLookup = new Promise<{ content: never[]; last: boolean }>(
      (resolve) => {
        resolveRetry = resolve
      }
    )
    getMarketConversations
      .mockRejectedValueOnce(new Error("History lookup failed"))
      .mockReturnValueOnce(retryLookup)
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    act(() =>
      dispatchMarketChartAskContext({
        action: "open",
        context: {
          workspaceId: 7,
          assetId: 11,
          assetSymbol: "BTC",
          timeframe: "1h",
          visibleFrom: "2026-11-30T08:00:00Z",
          visibleTo: "2026-11-30T14:00:00Z",
        },
      })
    )
    const composer = await screen.findByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Vẽ vùng hỗ trợ")
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.send,
      })
    )

    await waitFor(() => expect(getMarketConversations).toHaveBeenCalledTimes(2))
    expect(createMarketConversation).not.toHaveBeenCalled()
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()

    await act(async () => resolveRetry({ content: [], last: true }))
    await waitFor(() => expect(createMarketConversation).toHaveBeenCalledOnce())
    expect(submitMarketConversationMessage).toHaveBeenCalledOnce()
  })

  it("submits into the existing chart conversation found on lookup retry", async () => {
    const existing = { ...conversation, id: 77, assetId: 11 }
    getMarketConversations
      .mockRejectedValueOnce(new Error("History lookup failed"))
      .mockResolvedValueOnce({ content: [existing], last: true })
    getMarketConversationMessages.mockResolvedValue({
      content: [],
      hasMore: false,
      stoppedTurns: [],
    })
    getCurrentMarketConversationTurn.mockResolvedValue(null)
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    act(() =>
      dispatchMarketChartAskContext({
        action: "open",
        context: {
          workspaceId: 7,
          assetId: 11,
          assetSymbol: "BTC",
          timeframe: "1h",
          visibleFrom: "2026-11-30T08:00:00Z",
          visibleTo: "2026-11-30T14:00:00Z",
        },
      })
    )
    const composer = await screen.findByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Vẽ vùng hỗ trợ")
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.send })
    )

    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledOnce()
    )
    expect(submitMarketConversationMessage.mock.calls[0]?.[0]).toBe(existing.id)
    expect(createMarketConversation).not.toHaveBeenCalled()
  })

  it("keeps the chart when the same chat reopens before history finishes loading", async () => {
    let resolveHistory!: (value: { content: never[]; last: true }) => void
    getMarketConversations.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveHistory = resolve
      })
    )
    renderAssistant()
    const user = userEvent.setup()
    act(() =>
      dispatchMarketChartAskContext({
        action: "open",
        context: {
          workspaceId: 7,
          assetId: 11,
          assetSymbol: "BTC",
          timeframe: "1h",
          visibleFrom: "2026-11-30T08:00:00Z",
          visibleTo: "2026-11-30T14:00:00Z",
        },
      })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.demoConversation.close })
    )
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await act(async () => resolveHistory({ content: [], last: true }))

    const composer = screen.getByRole("textbox", {
      name: viDictionary.demoConversation.persistedComposerLabel,
    })
    await waitFor(() => expect(composer).toBeEnabled())
    expect(screen.getByText("Biểu đồ: BTC · 1h")).toBeVisible()
  })

  it("sends the last visible range in the same conversation after its chart closes", async () => {
    const existing = { ...conversation, assetId: 11 }
    getMarketConversations.mockResolvedValue({
      content: [existing],
      last: true,
    })
    getMarketConversationMessages.mockResolvedValue({
      content: [],
      stoppedTurns: [],
      hasMore: false,
    })
    submitMarketConversationMessage.mockResolvedValue({
      success: false,
      error: "Network error",
    })
    renderAssistant()
    const user = userEvent.setup()
    const range = {
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
    }
    const context = {
      workspaceId: 7,
      assetId: 11,
      assetSymbol: "BTC",
      timeframe: "1h",
      sourceTabId: "source-chart",
      ...range,
    }
    let chartOpen = true
    act(() =>
      dispatchMarketChartAskContext({
        action: "open",
        context,
        getVisibleTimeRange: () => (chartOpen ? range : null),
        getDrawingContext: () => ({ drawingSetRevision: 8 }),
      })
    )
    const labels = viDictionary.demoConversation
    const composer = await screen.findByRole("textbox", {
      name: labels.persistedComposerLabel,
    })
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Đoạn vừa xem có gì?")
    act(() => {
      dispatchMarketChartAskContext({
        action: "pending",
        sourceTabId: "source-chart",
      })
      chartOpen = false
      dispatchMarketChartAskContext({
        action: "close",
        sourceTabId: "source-chart",
      })
      dispatchMarketChartAskContext({
        action: "update",
        context: { ...context, sourceTabId: "other-chart", timeframe: "4h" },
      })
    })

    await user.click(screen.getByRole("button", { name: labels.close }))
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    expect(await screen.findByText("Biểu đồ: BTC · 1h")).toBeVisible()
    expect(
      screen.getByRole("textbox", { name: labels.persistedComposerLabel })
    ).toHaveValue("Đoạn vừa xem có gì?")
    await user.click(screen.getByRole("button", { name: labels.send }))
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledOnce()
    )
    expect(submitMarketConversationMessage.mock.calls[0]?.slice(0, 2)).toEqual([
      existing.id,
      {
        message: "Đoạn vừa xem có gì?",
        chartContext: {
          workspaceId: 7,
          assetId: 11,
          timeframe: "1h",
          sourceTabId: "source-chart",
          ...range,
        },
      },
    ])
    expect(createMarketConversation).not.toHaveBeenCalled()

    await user.click(
      screen.getByRole("button", { name: labels.newConversation })
    )
    expect(screen.queryByText("Biểu đồ: BTC · 1h")).not.toBeInTheDocument()
  })

  it("shows the submitted context and BE drawing target when the chart changes mid-turn", async () => {
    getMarketConversations.mockResolvedValue({ content: [], last: true })
    const chartAcceptedTurn = {
      ...acceptedTurn,
      userMessage: {
        ...acceptedTurn.userMessage,
        content: "Draw the 4h support",
      },
    }
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: chartAcceptedTurn,
    })
    const drawingResult = {
      targetChart: {
        workspaceId: 7,
        assetId: 11,
        assetSymbol: "BTC",
        timeframe: "4h",
      },
      analysisTimeframe: "4h",
      analysisFrom: "2026-11-20T00:00:00Z",
      analysisTo: "2026-11-30T00:00:00Z",
      savedDrawings: [
        {
          id: "3a73cfd5-d888-4eae-8c92-32be12932ef8",
          version: 1,
          data: {
            tool: "horizontal-line",
            points: [{ timestamp: 1796403600000, price: 90000 }],
            style: { color: "blue", size: 1 },
          },
          createRequestId: null,
        },
      ],
      notDrawn: [
        {
          part: "resistance",
          reason: "No confirmed resistance level in the requested candles.",
        },
      ],
    }
    let resolveStream!: (
      result: typeof successfulTurn & { drawingResult: typeof drawingResult }
    ) => void
    streamMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveStream = resolve
      })
    )
    const resultEvent = vi.fn()
    window.addEventListener(
      MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
      resultEvent
    )
    renderAssistant()
    const user = userEvent.setup()
    const sentContext = {
      workspaceId: 7,
      assetId: 11,
      assetSymbol: "BTC",
      timeframe: "1h",
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
    }

    try {
      act(() =>
        dispatchMarketChartAskContext({ action: "open", context: sentContext })
      )
      const composer = await screen.findByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
      await user.type(composer, "Draw the 4h support")
      await user.click(
        screen.getByRole("button", {
          name: viDictionary.demoConversation.send,
        })
      )
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
      )

      act(() =>
        dispatchMarketChartAskContext({
          action: "update",
          context: { ...sentContext, timeframe: "1d" },
        })
      )
      await act(async () => resolveStream({ ...successfulTurn, drawingResult }))

      expect(await screen.findByText("Biểu đồ: BTC · 1h")).toBeVisible()
      expect(
        await screen.findByText("Đã lưu 1 nét trên biểu đồ BTC · 4h")
      ).toBeVisible()
      expect(
        await screen.findByText(
          "Chưa vẽ resistance: No confirmed resistance level in the requested candles."
        )
      ).toBeVisible()
      expect(resultEvent).toHaveBeenCalledTimes(1)
      expect(resultEvent.mock.calls[0]?.[0]).toMatchObject({
        type: MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
        detail: drawingResult,
      })
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(1)
    } finally {
      window.removeEventListener(
        MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
        resultEvent
      )
    }
  })

  it("keeps candidate B tied to its inspected drawing after another drawing is saved", async () => {
    getMarketConversations.mockResolvedValue({ content: [], last: true })
    const firstTurn = {
      ...acceptedTurn,
      userMessage: {
        ...acceptedTurn.userMessage,
        content: "Which of these lines is the support?",
      },
    }
    const secondTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 503,
        content: "B",
      },
    }
    const thirdDrawingResult = {
      targetChart: {
        workspaceId: 7,
        assetId: 11,
        assetSymbol: "BTC",
        timeframe: "1h",
      },
      analysisTimeframe: null,
      analysisFrom: null,
      analysisTo: null,
      savedDrawings: [
        {
          id: "ada85e75-444b-4c92-8e28-a5c906220aea",
          version: 1,
          data: {
            tool: "horizontal-line",
            points: [{ timestamp: 1796403600000, price: 91000 }],
            style: { color: "red", size: 1 },
          },
          createRequestId: null,
        },
      ],
      notDrawn: [],
    }
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: firstTurn })
      .mockResolvedValueOnce({ success: true, data: secondTurn })
    streamMarketConversationTurn
      .mockResolvedValueOnce({
        ...successfulTurn,
        userMessage: firstTurn.userMessage,
        chartInspectionResult,
      })
      .mockResolvedValueOnce({
        userMessage: secondTurn.userMessage,
        assistantMessage: {
          ...successfulTurn.assistantMessage,
          id: 504,
          content: "Candidate B is the support line.",
        },
        chartInspectionResult: {
          ...chartInspectionResult,
          candidates: [],
          selectedCandidateLabel: "B",
        },
      })

    renderAssistant("en")
    const user = userEvent.setup()
    const sentContext = {
      workspaceId: 7,
      assetId: 11,
      assetSymbol: "BTC",
      timeframe: "1h",
      sourceTabId: "source-chart",
      visibleFrom: "2026-11-30T08:00:00Z",
      visibleTo: "2026-11-30T14:00:00Z",
    }
    act(() =>
      dispatchMarketChartAskContext({ action: "open", context: sentContext })
    )
    const composer = await screen.findByRole("textbox", {
      name: enDictionary.demoConversation.persistedComposerLabel,
    })
    await user.type(composer, "Which of these lines is the support?")
    await user.click(
      screen.getByRole("button", { name: enDictionary.demoConversation.send })
    )

    const candidateB = await screen.findByRole("button", {
      name: "Choose candidate B, version 2",
    })
    expect(
      screen.getByRole("button", { name: "Choose candidate A, version 1" })
    ).toBeVisible()
    expect(candidateB).toBeVisible()

    act(() => {
      window.dispatchEvent(
        new CustomEvent(MARKET_CONVERSATION_DRAWING_RESULT_EVENT, {
          detail: thirdDrawingResult,
        })
      )
      dispatchMarketChartAskContext({
        action: "update",
        context: { ...sentContext, timeframe: "1d" },
      })
    })
    expect(candidateB).toBeEnabled()
    await user.type(composer, "Keep this draft")
    candidateB.focus()
    await user.keyboard("{Enter}")

    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    )
    expect(submitMarketConversationMessage.mock.calls[1]?.[1]).toMatchObject({
      message: "B",
      chartContext: { workspaceId: 7, assetId: 11, timeframe: "1h" },
    })
    expect(composer).toHaveValue("Keep this draft")
    expect(await screen.findByText("Candidate B selected")).toBeVisible()
    await waitFor(() => expect(candidateB).toBeDisabled())
  })

  it("shows only the three mobile header actions and focuses the one-line composer on New", async () => {
    mobileViewport = true
    renderAssistant("en")
    const labels = enDictionary.demoConversation
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: enDictionary.aiAssistant.launcher })
    )
    const dialog = screen.getByRole("dialog", { name: labels.title })
    const header = within(
      dialog.querySelector<HTMLElement>('[data-slot="popover-header"]')!
    )
    expect(header.getAllByRole("button")).toHaveLength(3)
    expect(
      header.getByRole("button", {
        name: labels.historyTitle + ": " + labels.title,
      })
    ).toBeEnabled()
    await user.click(
      header.getByRole("button", { name: labels.newConversation })
    )
    const composer = within(dialog).getByRole("textbox", {
      name: labels.persistedComposerLabel,
    })
    expect(composer).toHaveFocus()
    expect(composer).toHaveAttribute("rows", "1")
    await user.click(header.getByRole("button", { name: labels.close }))
    expect(screen.queryByRole("dialog")).toBeNull()
  })

  it("hides the empty watchlist suggestion and keeps other suggestions visible while typing", async () => {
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
    expect(
      screen.getByRole("button", { name: suggestions.market })
    ).toBeVisible()
    expect(
      screen.getByRole("button", { name: suggestions.calendar })
    ).toBeVisible()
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

    getMarketConversations.mockResolvedValueOnce({
      content: [conversation],
      last: true,
    })
    await user.click(screen.getByRole("button", { name: labels.historyRetry }))
    expect(await screen.findByText(conversation.title)).toBeVisible()
    expect(screen.queryByText(labels.historyEmpty)).toBeNull()
  })

  it("searches saved titles and reads the selected transcript without starting a turn", async () => {
    stubResizeObserver()
    const olderConversation = {
      ...conversation,
      id: 41,
      title: "Earlier market outlook",
    }
    getMarketConversations
      .mockResolvedValueOnce({
        content: [olderConversation, conversation],
        last: true,
      })
      .mockResolvedValueOnce({ content: [conversation], last: true })
    getMarketConversationMessages.mockResolvedValueOnce({
      content: [
        {
          id: 501,
          role: "USER",
          status: "COMPLETED",
          content: "What did the saved report say?",
          failureReason: null,
          createdDate: "2026-09-24T00:00:00Z",
        },
        {
          id: 502,
          role: "ASSISTANT",
          status: "COMPLETED",
          content: "The saved source was [CNBC](https://www.cnbc.com/article).",
          failureReason: null,
          createdDate: "2026-09-24T00:00:01Z",
        },
        {
          id: 503,
          role: "USER",
          status: "COMPLETED",
          content: "What happened next?",
          failureReason: null,
          createdDate: "2026-09-24T00:00:02Z",
        },
        {
          id: 504,
          role: "ASSISTANT",
          status: "FAILED",
          content: null,
          failureReason: "provider failure",
          createdDate: "2026-09-24T00:00:03Z",
        },
      ],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const user = userEvent.setup()
    const labels = viDictionary.demoConversation
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${labels.title}`,
      })
    )
    const search = screen.getByPlaceholderText(labels.historySearchPlaceholder)
    await user.type(search, "gold")
    await waitFor(() => expect(getMarketConversations).toHaveBeenCalledTimes(2))
    expect(getMarketConversations.mock.calls[1]?.[0]).toMatchObject({
      q: "gold",
      page: 0,
    })

    await user.keyboard("{ArrowDown}{Enter}")
    const sourceLink = await screen.findByRole("link", { name: "CNBC" })
    const failed = screen.getByText(labels.messageFailed)
    expect(sourceLink).toHaveAttribute("href", "https://www.cnbc.com/article")
    expect(screen.getByText("What did the saved report say?")).toBeVisible()
    expect(failed).toBeVisible()
    expect(
      screen
        .getByText("What did the saved report say?")
        .compareDocumentPosition(sourceLink) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      sourceLink.compareDocumentPosition(failed) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(getMarketConversationMessages).toHaveBeenCalledWith(conversation.id)
    expect(createMarketConversation).not.toHaveBeenCalled()
    expect(submitMarketConversationMessage).not.toHaveBeenCalled()
    expect(streamMarketConversationTurn).not.toHaveBeenCalled()
  })

  it("keeps an open failure distinct from an empty transcript and retries it", async () => {
    stubResizeObserver()
    const labels = viDictionary.demoConversation
    getMarketConversations.mockResolvedValueOnce({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages
      .mockRejectedValueOnce(new Error(labels.conversationError))
      .mockResolvedValueOnce({
        content: [],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

    renderAssistant()
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${labels.title}`,
      })
    )
    await user.click(await screen.findByText(conversation.title))

    expect(await screen.findByText(labels.conversationError)).toBeVisible()
    expect(screen.queryByText(labels.conversationEmpty)).toBeNull()
    await user.click(
      screen.getByRole("button", { name: labels.conversationRetry })
    )
    expect(await screen.findByText(labels.conversationEmpty)).toBeVisible()
  })

  it("loads list and transcript pages, retries older-message failures, and keeps chronology", async () => {
    stubResizeObserver()
    const firstConversation = {
      ...conversation,
      title: "Recent outlook",
    }
    const nextConversation = {
      ...conversation,
      id: 43,
      title: "Archived outlook",
    }
    getMarketConversations
      .mockResolvedValueOnce({ content: [firstConversation], last: false })
      .mockResolvedValueOnce({ content: [nextConversation], last: true })
    getMarketConversationMessages
      .mockResolvedValueOnce({
        content: [
          {
            id: 20,
            role: "USER",
            status: "COMPLETED",
            content: "Recent question",
            failureReason: null,
            createdDate: "2026-09-24T00:00:02Z",
          },
          {
            id: 21,
            role: "ASSISTANT",
            status: "COMPLETED",
            content: "Recent answer",
            failureReason: null,
            createdDate: "2026-09-24T00:00:03Z",
          },
        ],
        stoppedTurns: [],
        hasMore: true,
        nextBeforeMessageId: 20,
      })
      .mockRejectedValueOnce(new Error("Could not load older messages."))
      .mockResolvedValueOnce({
        content: [
          {
            id: 10,
            role: "USER",
            status: "COMPLETED",
            content: "Earlier question",
            failureReason: null,
            createdDate: "2026-09-24T00:00:00Z",
          },
          {
            id: 11,
            role: "ASSISTANT",
            status: "COMPLETED",
            content: "Earlier answer",
            failureReason: null,
            createdDate: "2026-09-24T00:00:01Z",
          },
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

    renderAssistant()
    const user = userEvent.setup()
    const labels = viDictionary.demoConversation
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${labels.title}`,
      })
    )
    expect(await screen.findByText(firstConversation.title)).toBeVisible()

    const historyList = screen.getByRole("listbox")
    Object.defineProperties(historyList, {
      scrollHeight: { configurable: true, value: 300 },
      clientHeight: { configurable: true, value: 100 },
      scrollTop: { configurable: true, writable: true, value: 200 },
    })
    fireEvent.scroll(historyList)
    expect(await screen.findByText(nextConversation.title)).toBeVisible()
    expect(getMarketConversations.mock.calls[1]?.[0]).toMatchObject({
      page: 1,
    })

    await user.click(screen.getByText(nextConversation.title))
    expect(await screen.findByText("Recent answer")).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: labels.loadOlderMessages })
    )
    expect(
      await screen.findByText("Could not load older messages.")
    ).toBeVisible()
    expect(screen.getByText("Recent answer")).toBeVisible()
    expect(screen.queryByText("Earlier answer")).toBeNull()

    await user.click(
      screen.getByRole("button", { name: labels.conversationRetry })
    )
    expect(await screen.findByText("Earlier answer")).toBeVisible()
    expect(
      screen
        .getByText("Earlier question")
        .compareDocumentPosition(screen.getByText("Earlier answer")) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      screen
        .getByText("Earlier answer")
        .compareDocumentPosition(screen.getByText("Recent question")) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(getMarketConversationMessages).toHaveBeenNthCalledWith(
      2,
      nextConversation.id,
      20
    )
  })

  it("does not show a late history response from the previous workspace", async () => {
    stubResizeObserver()
    let resolveOldWorkspace!: (page: {
      content: (typeof conversation)[]
      last: boolean
    }) => void
    getMarketConversations
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOldWorkspace = resolve
        })
      )
      .mockResolvedValueOnce({
        content: [{ ...conversation, title: "Workspace eight history" }],
        last: true,
      })

    const view = renderAssistant("vi", [], 7)
    const user = userEvent.setup()
    const labels = viDictionary.demoConversation
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${labels.title}`,
      })
    )
    expect(await screen.findByText(labels.historyLoading)).toBeVisible()

    view.rerender(assistantTree("vi", [], 8))
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${labels.title}`,
      })
    )
    expect(await screen.findByText("Workspace eight history")).toBeVisible()

    await act(async () => {
      resolveOldWorkspace({
        content: [{ ...conversation, title: "Workspace seven history" }],
        last: true,
      })
    })
    expect(screen.queryByText("Workspace seven history")).toBeNull()
    expect(screen.getByText("Workspace eight history")).toBeVisible()
  })

  it("ignores an older-page response after another conversation is selected", async () => {
    stubResizeObserver()
    const otherConversation = {
      ...conversation,
      id: 43,
      title: "Other saved conversation",
    }
    let resolveOldPage!: (page: {
      content: {
        id: number
        role: string
        status: string
        content: string
        failureReason: null
        createdDate: string
      }[]
      stoppedTurns: never[]
      hasMore: boolean
      nextBeforeMessageId: number | null
    }) => void
    getMarketConversations
      .mockResolvedValueOnce({
        content: [conversation, otherConversation],
        last: true,
      })
      .mockResolvedValueOnce({
        content: [conversation, otherConversation],
        last: true,
      })
    getMarketConversationMessages
      .mockResolvedValueOnce({
        content: [
          {
            id: 50,
            role: "USER",
            status: "COMPLETED",
            content: "Current first conversation",
            failureReason: null,
            createdDate: "2026-09-24T00:00:01Z",
          },
          {
            id: 51,
            role: "ASSISTANT",
            status: "COMPLETED",
            content: "Current first answer",
            failureReason: null,
            createdDate: "2026-09-24T00:00:02Z",
          },
        ],
        stoppedTurns: [],
        hasMore: true,
        nextBeforeMessageId: 50,
      })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOldPage = resolve
        })
      )
      .mockResolvedValueOnce({
        content: [
          {
            id: 60,
            role: "USER",
            status: "COMPLETED",
            content: "Other conversation question",
            failureReason: null,
            createdDate: "2026-09-24T00:00:01Z",
          },
          {
            id: 61,
            role: "ASSISTANT",
            status: "COMPLETED",
            content: "Other conversation answer",
            failureReason: null,
            createdDate: "2026-09-24T00:00:02Z",
          },
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

    renderAssistant()
    const user = userEvent.setup()
    const labels = viDictionary.demoConversation
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${labels.title}`,
      })
    )
    await user.click(await screen.findByText(conversation.title))
    expect(await screen.findByText("Current first answer")).toBeVisible()
    await user.click(
      screen.getByRole("button", { name: labels.loadOlderMessages })
    )
    await waitFor(() =>
      expect(getMarketConversationMessages).toHaveBeenCalledTimes(2)
    )

    await user.click(
      screen.getByRole("button", {
        name: `${labels.historyTitle}: ${conversation.title}`,
      })
    )
    await user.click(await screen.findByText(otherConversation.title))
    expect(await screen.findByText("Other conversation answer")).toBeVisible()
    await act(async () => {
      resolveOldPage({
        content: [
          {
            id: 49,
            role: "USER",
            status: "COMPLETED",
            content: "Stale older question",
            failureReason: null,
            createdDate: "2026-09-24T00:00:00Z",
          },
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })
    })

    expect(screen.queryByText("Stale older question")).toBeNull()
    expect(screen.getByText("Other conversation answer")).toBeVisible()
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
      stoppedTurns: [],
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
      { selector: "p" }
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
      name: viDictionary.demoConversation.taskProgress,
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
      (await screen.findByText("Market events checked")).closest(
        '[role="status"]'
      )
    ).toHaveAttribute("aria-label", "Market events checked: Hoàn tất")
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
      stoppedTurns: [],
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
        stoppedTurns: [],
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
        stoppedTurns: [],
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
      stoppedTurns: never[]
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

    const { rerender } = renderAssistant("vi", [], 7)
    const user = userEvent.setup()
    await user.click(
      screen.getByRole("button", { name: viDictionary.aiAssistant.launcher })
    )
    await openHistoryConversation(user, conversation.title)

    rerender(assistantTree("vi", [], 8))
    resolveOldMessages({
      content: [acceptedTurn.userMessage],
      stoppedTurns: [],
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

  it.each([false, true])(
    "renders the entire answer once with reduced motion %s",
    async (reduce) => {
      reducedMotion = reduce
      const animate = vi.fn(function (
        this: Element,
        _frames: Keyframe[],
        options: KeyframeAnimationOptions
      ) {
        return { block: this, delay: options.delay }
      })
      Object.defineProperty(HTMLElement.prototype, "animate", {
        configurable: true,
        value: animate,
      })
      try {
        submitMarketConversationMessage.mockResolvedValue({
          success: true,
          data: acceptedTurn,
        })
        const content = [
          "# CPI",
          "**Intro**",
          "| A | B |\n|---|---|\n| 1 | 2 |",
          "- First\n- Second",
          "> Quote",
          "    code",
          ...Array.from({ length: 9 }, (_, i) => "Paragraph " + i),
        ].join("\n\n")
        streamMarketConversationTurn.mockResolvedValue({
          ...successfulTurn,
          assistantMessage: { ...successfulTurn.assistantMessage, content },
        })
        const view = renderAssistant()
        const { composer, user } = await openAndSubmit(
          acceptedTurn.userMessage.content
        )
        const markdown = (
          await screen.findByText("Intro", { selector: "strong" })
        ).closest(".typeset")!
        expect(markdown.querySelector(".typeset-scroll > table")).toBeVisible()
        expect(markdown.lastElementChild).toHaveTextContent("Paragraph 8")
        const delays = () =>
          animate.mock.results.flatMap(({ value }) =>
            value.block.parentElement === markdown ? [value.delay] : []
          )
        const expected = reduce
          ? []
          : [
              0, 0, 0, 120, 120, 240, 240, 360, 360, 480, 480, 600, 600, 720,
              720,
            ]
        expect(delays()).toEqual(expected)
        const copy = within(
          markdown.closest('[data-slot="message-scroller-item"]') as HTMLElement
        ).getByRole("button", { name: viDictionary.demoConversation.copy })
        await user.click(copy)
        expect(await navigator.clipboard.readText()).toBe(content)
        await user.type(composer, "Next")
        expect(
          screen.getByRole("button", {
            name: viDictionary.demoConversation.send,
          })
        ).toBeEnabled()
        view.rerender(assistantTree("vi", [], 7))
        expect(delays()).toEqual(expected)
      } finally {
        Reflect.deleteProperty(HTMLElement.prototype, "animate")
      }
    }
  )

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
    const pendingRow = question.closest('[data-slot="message-scroller-item"]')
    expect(pendingRow).toHaveAttribute(
      "data-message-id",
      "pending-user-message"
    )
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
    expect(pendingRow).toBeInTheDocument()
    expect(pendingRow).toHaveAttribute(
      "data-message-id",
      String(acceptedTurn.userMessage.id)
    )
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
    expect(screen.getByText(publicMessage, { selector: "p" })).toBeVisible()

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

    await waitFor(() =>
      expect(runningUnderstanding).toHaveAccessibleName(completedLabel)
    )
    expect(screen.queryByText(runningLabel)).toBeNull()
    expect(runningUnderstanding).toHaveAttribute("aria-expanded", "true")
    const toolRow = await screen.findByRole("status", {
      name: /Checking market events/,
    })
    expect(toolRow).toHaveAttribute("data-status", "running")
    const trigger = screen.getByRole("button", {
      name: viDictionary.demoConversation.taskProgress,
    })
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(trigger.querySelector(".animate-spin")).toBeVisible()
    expect(screen.queryByText("Gold moved", { exact: false })).toBeNull()

    streamOptions.onProgress({
      stepId: "tool-1",
      sequenceNumber: 5,
      stepType: "TOOL",
      status: "COMPLETED",
      publicMessage: "Market events checked",
    })
    expect(
      (await screen.findByText(runningLabel)).closest("[data-status=running]")
    ).toBeTruthy()
    expect(toolRow).not.toHaveAttribute("data-status", "running")
    expect(trigger).toHaveAttribute("data-slot", "trace-collapsible-trigger")
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    expect(
      trigger.querySelector('[data-slot="trace-line"]')
    ).not.toHaveAttribute("data-status", "running")
    expect(trigger.querySelector(".animate-spin")).toBeNull()
    expect(trigger.querySelector(".lucide-circle-check")).toBeVisible()
    expect(screen.queryByText("Checking market events")).toBeNull()
    expect(screen.getByText("Market events checked")).toBeVisible()
    await user.click(trigger)
    expect(trigger).toHaveAttribute("aria-expanded", "false")
    expect(trigger.querySelector(".lucide-circle-check")).toBeVisible()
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
          name: viDictionary.demoConversation.taskProgress,
        })
      ).toHaveAttribute("aria-expanded", "false")
    })

    await waitFor(() => expect(screen.queryByText(runningLabel)).toBeNull())
    expect(trigger.querySelector(".animate-spin")).toBeVisible()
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
        screen.getByRole("button", {
          name: viDictionary.demoConversation.taskProgress,
        })
      ) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    const finalTask = screen.getByRole("button", {
      name: viDictionary.demoConversation.taskProgress,
    })
    expect(finalTask.querySelector(".animate-spin")).toBeNull()
    expect(finalTask.querySelector(".lucide-circle-check")).toBeNull()
    expect(finalTask).toHaveAttribute("aria-expanded", "false")
    expect(
      screen.getByRole("textbox", {
        name: viDictionary.demoConversation.persistedComposerLabel,
      })
    ).toBeEnabled()
  })

  it("keeps clarification in the conversation and waits for BE progress before showing a drawing", async () => {
    const clarificationQuestion = "Which chart should I use, BTC 1h or BTC 4h?"
    const firstTurn = {
      ...acceptedTurn,
      userMessage: {
        ...acceptedTurn.userMessage,
        content: "Draw support on the chart",
      },
    }
    const clarificationReplyTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 503,
        content: "BTC 4h",
      },
    }
    const drawingResult = {
      targetChart: {
        workspaceId: 7,
        assetId: 11,
        assetSymbol: "BTC",
        timeframe: "4h",
      },
      analysisTimeframe: "4h",
      analysisFrom: "2026-11-20T00:00:00Z",
      analysisTo: "2026-11-30T00:00:00Z",
      savedDrawings: [
        {
          id: "3a73cfd5-d888-4eae-8c92-32be12932ef8",
          version: 1,
          data: {
            tool: "horizontal-line",
            points: [{ timestamp: 1796403600000, price: 90000 }],
            style: { color: "blue", size: 1 },
          },
          createRequestId: null,
        },
      ],
      notDrawn: [],
    }
    let resolveClarification!: (result: typeof successfulTurn) => void
    let resolveDrawing!: (
      result: typeof successfulTurn & { drawingResult: typeof drawingResult }
    ) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: firstTurn })
      .mockResolvedValueOnce({ success: true, data: clarificationReplyTurn })
    streamMarketConversationTurn
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveClarification = resolve))
      )
      .mockImplementationOnce(
        () => new Promise((resolve) => (resolveDrawing = resolve))
      )

    const resultEvent = vi.fn()
    window.addEventListener(
      MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
      resultEvent
    )
    renderAssistant()

    try {
      const { composer, user } = await openAndSubmit(
        "Draw support on the chart"
      )
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
      )
      const taskProgressLabel = viDictionary.demoConversation.taskProgress
      expect(
        screen.queryByRole("button", { name: taskProgressLabel })
      ).toBeNull()
      expect(resultEvent).not.toHaveBeenCalled()

      await act(async () =>
        resolveClarification({
          ...successfulTurn,
          userMessage: firstTurn.userMessage,
          assistantMessage: {
            ...successfulTurn.assistantMessage,
            content: clarificationQuestion,
          },
        })
      )
      expect(
        await screen.findByText(clarificationQuestion, { selector: "p" })
      ).toBeVisible()
      expect(
        screen.queryByRole("button", { name: taskProgressLabel })
      ).toBeNull()
      expect(
        screen.queryByText("Đã lưu 1 nét trên biểu đồ BTC · 4h")
      ).toBeNull()
      expect(resultEvent).not.toHaveBeenCalled()

      await user.type(composer, "BTC 4h")
      await user.click(
        screen.getByRole("button", {
          name: viDictionary.demoConversation.send,
        })
      )
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
      )
      expect(
        submitMarketConversationMessage.mock.calls.map(([id, body]) => [
          id,
          body.message,
        ])
      ).toEqual([
        [42, "Draw support on the chart"],
        [42, "BTC 4h"],
      ])
      expect(createMarketConversation).toHaveBeenCalledOnce()
      expect(
        screen.queryByRole("button", { name: taskProgressLabel })
      ).toBeNull()
      expect(
        screen.queryByText("Đã lưu 1 nét trên biểu đồ BTC · 4h")
      ).toBeNull()
      expect(resultEvent).not.toHaveBeenCalled()

      const streamOptions = streamMarketConversationTurn.mock.calls[1]?.[0]
      await act(async () =>
        streamOptions.onProgress({
          stepId: "read-candles",
          sequenceNumber: 1,
          stepType: "TOOL",
          status: "IN_PROGRESS",
          publicMessage: "Reading BTC 4h candles",
        })
      )
      expect(
        await screen.findByRole("status", { name: /Reading BTC 4h candles/ })
      ).toBeVisible()

      await act(async () =>
        resolveDrawing({
          userMessage: clarificationReplyTurn.userMessage,
          assistantMessage: {
            ...successfulTurn.assistantMessage,
            id: 504,
            content: "Support was saved on BTC 4h.",
          },
          drawingResult,
        })
      )
      expect(
        await screen.findByText("Đã lưu 1 nét trên biểu đồ BTC · 4h")
      ).toBeVisible()
      expect(screen.getByText(clarificationQuestion)).toBeVisible()
      expect(
        streamMarketConversationTurn.mock.calls.map(([request]) => [
          request.conversationId,
          request.submissionId,
        ])
      ).toEqual([
        [42, 108],
        [42, 109],
      ])
      expect(resultEvent).toHaveBeenCalledOnce()
      expect(resultEvent.mock.calls[0]?.[0]).toMatchObject({
        type: MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
        detail: drawingResult,
      })
    } finally {
      window.removeEventListener(
        MARKET_CONVERSATION_DRAWING_RESULT_EVENT,
        resultEvent
      )
    }
  })

  it("copies the original Markdown and briefly confirms on the selected message", async () => {
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockResolvedValue(successfulTurn)
    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    const answer = await screen.findByText("higher")
    const message = answer.closest<HTMLElement>('[data-slot="message"]')!
    const labels = viDictionary.demoConversation
    const copy = within(message).getByRole("button", { name: labels.copy })

    await user.click(copy)
    expect(await navigator.clipboard.readText()).toBe(
      successfulTurn.assistantMessage.content
    )
    expect(copy).toHaveAccessibleName(labels.copySuccess)
    expect(copy.querySelector(".lucide-check")).toBeVisible()
    expect(screen.getByRole("button", { name: labels.copy })).not.toBe(copy)
    await waitFor(() => expect(copy).toHaveAccessibleName(labels.copy), {
      timeout: 3500,
    })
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
      name: viDictionary.demoConversation.taskProgress,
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
        failureReason: "message.market-conversation-response-failed",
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
    expect(
      screen.getAllByText(viDictionary.demoConversation.messageFailed)
    ).toHaveLength(1)
    expect(
      screen.queryByText(failedTurn.assistantMessage.failureReason)
    ).not.toBeInTheDocument()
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
    expect(screen.getByText(publicMessage, { selector: "p" })).not.toBeVisible()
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
      await screen.findByRole("button", { name: "Lookup steps" })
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

  it.each([
    ["vi", "Tin nhắn", "Gửi", "Dừng", "Bạn đã dừng lượt này"],
    ["en", "Message", "Send", "Stop", "You stopped this turn."],
  ] as const)(
    "keeps %s Send and Stop in the same inline mobile position",
    async (locale, composerLabel, sendLabel, stopLabel, stoppedLabel) => {
      mobileViewport = true
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
      stopMarketConversationTurn.mockResolvedValue({
        success: true,
        data: stoppedTurn,
      })

      renderAssistant(locale)
      const user = userEvent.setup()
      await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
      const composer = screen.getByRole("textbox", { name: composerLabel })
      const send = screen.getByRole("button", { name: sendLabel })
      const addon = send.parentElement
      expect(addon).toHaveAttribute("data-align", "inline-end")
      expect(addon?.previousElementSibling).toBe(composer)

      await user.type(composer, "What moved gold today?")
      await user.click(send)
      const stop = await screen.findByRole("button", { name: stopLabel })
      expect(stop.parentElement).toBe(addon)
      expect(stop.className).toBe(send.className)
      expect(stop.querySelector("svg")).not.toHaveAttribute("data-icon")
      expect(stop).toHaveAttribute("type", "button")
      expect(stop).toBeEnabled()
      expect(composer).toBeDisabled()
      expect(composer).toHaveValue("")

      await user.pointer({ keys: "[TouchA>]", target: stop })
      await user.pointer({ keys: "[/TouchA]", target: stop })
      expect(await screen.findByText(stoppedLabel)).toBeVisible()
      expect(stopMarketConversationTurn).toHaveBeenCalledWith(42)
      expect(composer).toBeEnabled()
      expect(
        screen.getByRole("button", { name: sendLabel }).parentElement
      ).toBe(addon)
    }
  )

  it.each([
    ["vi", "history-first", "stream"],
    ["en", "stream-first", "history"],
  ] as const)(
    "recovers a %s turn when %s fails and %s confirms the result",
    async (locale, failureOrder, terminalSource) => {
      const labels = (locale === "vi" ? viDictionary : enDictionary)
        .demoConversation
      const firstResult = {
        userMessage: {
          ...acceptedTurn.userMessage,
          createdDate: "2026-11-30T10:00:00Z",
        },
        assistantMessage: {
          ...successfulTurn.assistantMessage,
          createdDate: "2026-11-30T10:01:00Z",
        },
      }
      const localTurn = {
        ...acceptedTurn,
        submissionId: 109,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 601,
          content: "Question B",
          createdDate: "2026-11-30T10:05:00Z",
        },
      }
      const localResult = {
        userMessage: localTurn.userMessage,
        assistantMessage: {
          ...successfulTurn.assistantMessage,
          id: 602,
          content: "Saved answer B",
          createdDate: "2026-11-30T10:06:00Z",
        },
      }
      const otherTurn = {
        ...stoppedTurn,
        submissionId: 110,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 701,
          content: "Question C",
          createdDate: "2026-11-30T10:02:00Z",
        },
        assistantMessage: {
          ...stoppedTurn.assistantMessage,
          id: 702,
          createdDate: "2026-11-30T10:03:00Z",
        },
      }
      const history = {
        content: [
          firstResult.userMessage,
          firstResult.assistantMessage,
          otherTurn.userMessage,
          otherTurn.assistantMessage,
          localTurn.userMessage,
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      }
      let resolveFirst!: (result: typeof firstResult) => void
      let rejectLocal!: (error: Error) => void
      let resolveReconnected!: (result: typeof localResult) => void
      let resolveStop!: (result: {
        success: true
        data: typeof otherTurn
      }) => void
      let rejectHistory!: (error: Error) => void
      let settleLateHistory!: (value: typeof history) => void
      let rejectLateHistory!: (error: Error) => void
      submitMarketConversationMessage
        .mockResolvedValueOnce({ success: true, data: acceptedTurn })
        .mockResolvedValueOnce({ success: true, data: localTurn })
      streamMarketConversationTurn
        .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
        .mockReturnValueOnce(new Promise((_, reject) => (rejectLocal = reject)))
        .mockReturnValueOnce(
          new Promise((resolve) => (resolveReconnected = resolve))
        )
      stopMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => (resolveStop = resolve))
      )
      getMarketConversationMessages
        .mockReturnValueOnce(
          new Promise((_, reject) => (rejectHistory = reject))
        )
        .mockResolvedValueOnce(history)
        .mockReturnValueOnce(
          new Promise((resolve, reject) => {
            settleLateHistory = resolve
            rejectLateHistory = reject
          })
        )

      renderAssistant(locale)
      const { composer, user } = await openAndSubmit(
        "What moved gold today?",
        locale
      )
      await user.click(screen.getByRole("button", { name: labels.stop }))
      await act(async () => resolveFirst(firstResult))
      await waitFor(() => expect(composer).toBeEnabled())
      await user.type(composer, "Question B")
      await user.click(screen.getByRole("button", { name: labels.send }))
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
      )
      await act(async () =>
        streamMarketConversationTurn.mock.calls[1][0].onProgress({
          stepId: "tool-b",
          sequenceNumber: 4,
          stepType: "TOOL",
          status: "IN_PROGRESS",
          publicMessage: "Checking B",
        })
      )
      await act(async () => resolveStop({ success: true, data: otherTurn }))
      await waitFor(() =>
        expect(getMarketConversationMessages).toHaveBeenCalledTimes(1)
      )

      if (failureOrder === "history-first") {
        await act(async () => rejectHistory(new Error("History unavailable")))
        expect(
          await screen.findByRole("button", { name: labels.verifyTurnAgain })
        ).toBeEnabled()
        expect(
          screen.queryByRole("button", { name: labels.streamRetry })
        ).toBeNull()
        await act(async () => rejectLocal(new Error("Stream disconnected")))
      } else {
        await act(async () => rejectLocal(new Error("Stream disconnected")))
        expect(
          await screen.findByRole("button", { name: labels.streamRetry })
        ).toBeEnabled()
        await act(async () => rejectHistory(new Error("History unavailable")))
      }

      expect(composer).toBeDisabled()
      expect(
        screen.getByText(
          `${labels.turnVerificationUncertain} ${labels.streamInterrupted}`
        )
      ).toBeVisible()
      await user.click(
        await screen.findByRole("button", { name: labels.verifyTurnAgain })
      )
      await waitFor(() =>
        expect(getMarketConversationMessages).toHaveBeenCalledTimes(2)
      )
      expect(
        screen.getByRole("button", { name: labels.verifyTurnAgain })
      ).toBeEnabled()
      const reconnect = screen.getByRole("button", { name: labels.streamRetry })
      act(() => {
        fireEvent.click(reconnect)
        fireEvent.click(reconnect)
      })
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(3)
      expect(streamMarketConversationTurn.mock.calls[2][0]).toMatchObject({
        conversationId: 42,
        submissionId: 109,
        afterSequence: 4,
      })
      await user.click(
        screen.getByRole("button", { name: labels.verifyTurnAgain })
      )
      await waitFor(() =>
        expect(getMarketConversationMessages).toHaveBeenCalledTimes(3)
      )

      if (terminalSource === "stream") {
        await act(async () => resolveReconnected(localResult))
        expect(await screen.findByText("Saved answer B")).toBeVisible()
        await act(async () =>
          rejectLateHistory(new Error("History unavailable"))
        )
      } else {
        await act(async () =>
          settleLateHistory({
            ...history,
            content: [...history.content, localResult.assistantMessage],
          })
        )
        expect(await screen.findByText("Saved answer B")).toBeVisible()
        await act(async () =>
          resolveReconnected({
            ...localResult,
            assistantMessage: {
              ...localResult.assistantMessage,
              content: "Late answer B",
            },
          })
        )
        expect(screen.queryByText("Late answer B")).toBeNull()
      }
      expect(composer).toBeEnabled()
      expect(
        screen.queryByRole("button", { name: labels.streamRetry })
      ).toBeNull()
      expect(
        screen.queryByRole("button", { name: labels.verifyTurnAgain })
      ).toBeNull()
      expect(stopMarketConversationTurn).toHaveBeenCalledTimes(1)
    }
  )

  it.each([
    [true, true],
    [false, true],
    [true, false],
  ])(
    "preserves understanding open=%s and tools open=%s through Stop",
    async (understandingOpen, toolsOpen) => {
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
      const task = screen.getByRole("button", {
        name: viDictionary.demoConversation.taskProgress,
      })
      if (!understandingOpen) await user.click(understanding)
      if (!toolsOpen) await user.click(task)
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
      expect(understanding).toHaveAttribute(
        "aria-expanded",
        String(understandingOpen)
      )
      expect(task).toHaveAttribute("aria-expanded", String(toolsOpen))
      expect(understanding.querySelector(".animate-spin")).toBeNull()

      for (const [before, after] of [
        [question, understanding],
        [understanding, tool],
        [tool, marker],
      ]) {
        expect(
          before.compareDocumentPosition(after) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
      }
      expect(screen.queryByRole("button", { name: "Thử lại" })).toBeNull()
    }
  )

  it.each([
    [true, true, false],
    [false, true, false],
    [true, false, false],
    [true, false, true],
  ])(
    "keeps understanding open=%s and tools open=%s after closing during Stop (mobile=%s)",
    async (understandingOpen, toolsOpen, mobile) => {
      const viewport = Object.assign(new EventTarget(), {
        height: 700,
        offsetTop: 0,
        scale: 1,
      })
      if (mobile) {
        mobileViewport = true
        vi.stubGlobal("visualViewport", viewport)
      }
      const progress = [
        {
          stepId: "understanding",
          sequenceNumber: 1,
          stepType: "UNDERSTANDING" as const,
          status: "IN_PROGRESS" as const,
          publicMessage: "Checking the question",
        },
        {
          stepId: "tool-1",
          sequenceNumber: 2,
          stepType: "TOOL" as const,
          status: "IN_PROGRESS" as const,
          publicMessage: "Checking market events",
        },
      ]
      let resolveStop!: (result: {
        success: true
        data: Omit<typeof stoppedTurn, "progress"> & {
          progress: typeof progress
        }
      }) => void
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn.mockImplementation((options) => {
        progress.forEach((step) => options.onProgress(step))
        return new Promise(() => {})
      })
      stopMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => {
          resolveStop = resolve
        })
      )

      renderAssistant()
      const { user } = await openAndSubmit("What moved gold today?")
      if (mobile) {
        expect(
          screen.getByRole("dialog").style.getPropertyValue("--chat-height")
        ).toBe("700px")
      }
      const understanding = await screen.findByRole("button", {
        name: viDictionary.demoConversation.understandingRequest,
      })
      const task = screen.getByRole("button", {
        name: viDictionary.demoConversation.taskProgress,
      })
      if (!understandingOpen) await user.click(understanding)
      if (!toolsOpen) await user.click(task)
      const stop = screen.getByRole("button", { name: "Dừng" })
      if (mobile) {
        await user.pointer({ keys: "[TouchA>]", target: stop })
        await user.pointer({ keys: "[/TouchA]", target: stop })
      } else {
        await user.click(stop)
      }
      await user.click(
        screen.getByRole("button", {
          name: viDictionary.demoConversation.close,
        })
      )
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: "Ask Signapse" })
        ).toHaveFocus()
      )
      expect(
        screen.queryByRole("button", {
          name: viDictionary.demoConversation.taskProgress,
        })
      ).toBeNull()
      if (mobile) {
        viewport.height = 500
        viewport.offsetTop = 10
        viewport.dispatchEvent(new Event("resize"))
      }
      await act(async () =>
        resolveStop({ success: true, data: { ...stoppedTurn, progress } })
      )
      await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
      if (mobile) {
        const dialog = screen.getByRole("dialog")
        expect(dialog.style.getPropertyValue("--chat-height")).toBe("500px")
        expect(dialog.style.getPropertyValue("--chat-top")).toBe("10px")
      }

      expect(
        await screen.findByRole("button", {
          name: viDictionary.demoConversation.understandingStopped,
        })
      ).toHaveAttribute("aria-expanded", String(understandingOpen))
      expect(
        screen.getByRole("button", {
          name: viDictionary.demoConversation.taskProgress,
        })
      ).toHaveAttribute("aria-expanded", String(toolsOpen))
      expect(
        screen.getByText(viDictionary.demoConversation.turnStopped)
      ).toBeVisible()
    }
  )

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

  it("keeps newer streamed progress when an older running verification arrives", async () => {
    const firstStep = {
      stepId: "tool-1",
      sequenceNumber: 1,
      stepType: "TOOL" as const,
      status: "IN_PROGRESS" as const,
      publicMessage: "Checking the first source",
    }
    const runningSnapshot = {
      ...stoppedTurn,
      status: "RESERVED" as const,
      assistantMessage: undefined,
      progress: [firstStep],
    }
    let resolveSnapshot!: (result: typeof runningSnapshot) => void
    let interruptStream!: (error: Error) => void
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          interruptStream = reject
        })
      )
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
    getCurrentMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      })
    )

    renderAssistant()
    const { user, composer } = await openAndSubmit("What moved gold today?")
    const stream = streamMarketConversationTurn.mock.calls[0][0]
    await act(async () => stream.onProgress(firstStep))
    const task = await screen.findByRole("button", {
      name: viDictionary.demoConversation.taskProgress,
    })
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalled()
    )
    await act(async () => {
      stream.onProgress({
        ...firstStep,
        sequenceNumber: 2,
        status: "COMPLETED",
        publicMessage: "First source checked",
      })
      stream.onProgress({
        stepId: "tool-2",
        sequenceNumber: 3,
        stepType: "TOOL",
        status: "IN_PROGRESS",
        publicMessage: "Checking the second source",
      })
    })
    await user.click(task)
    expect(task).toHaveAttribute("aria-expanded", "false")
    await act(async () => resolveSnapshot(runningSnapshot))

    expect(task).toHaveAttribute("aria-expanded", "false")
    await user.click(task)
    expect(screen.getByText("First source checked")).toBeVisible()
    expect(screen.getByText("Checking the second source")).toBeVisible()
    expect(
      screen.getByRole("status", { name: /First source checked/ })
    ).toHaveAccessibleName(
      `First source checked: ${viDictionary.demoConversation.stepCompleted}`
    )
    expect(composer).toBeDisabled()
    await act(async () => interruptStream(new Error("Connection dropped")))
    await user.click(await screen.findByRole("button", { name: "Kết nối lại" }))
    expect(streamMarketConversationTurn.mock.calls[1][0].afterSequence).toBe(3)
  })

  it.each(["stopped", "completed"] as const)(
    "keeps reconnect available when the stream fails before a running verification, then shows %s",
    async (outcome) => {
      const runningSnapshot = {
        ...stoppedTurn,
        status: "RESERVED" as const,
        assistantMessage: undefined,
      }
      let resolveSnapshot!: (result: typeof runningSnapshot) => void
      let interruptStream!: (error: Error) => void
      let resolveReconnectedStream!: (
        result: typeof stoppedTurn | typeof successfulTurn
      ) => void
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn
        .mockReturnValueOnce(
          new Promise((_resolve, reject) => {
            interruptStream = reject
          })
        )
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveReconnectedStream = resolve
          })
        )
      stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
      getCurrentMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => {
          resolveSnapshot = resolve
        })
      )

      renderAssistant()
      const { user, composer } = await openAndSubmit("What moved gold today?")
      await act(async () =>
        streamMarketConversationTurn.mock.calls[0][0].onProgress({
          stepId: "tool-1",
          sequenceNumber: 3,
          stepType: "TOOL",
          status: "IN_PROGRESS",
          publicMessage: "Checking market context",
        })
      )
      await user.click(screen.getByRole("button", { name: "Dừng" }))
      await waitFor(() =>
        expect(getCurrentMarketConversationTurn).toHaveBeenCalledWith(42)
      )
      await act(async () => interruptStream(new Error("Connection dropped")))
      expect(
        await screen.findByRole("button", { name: "Kết nối lại" })
      ).toBeEnabled()
      await act(async () => resolveSnapshot(runningSnapshot))

      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
      expect(composer).toBeDisabled()
      expect(
        screen.queryByText(viDictionary.demoConversation.turnStopped)
      ).toBeNull()
      await user.click(screen.getByRole("button", { name: "Kết nối lại" }))
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
      expect(streamMarketConversationTurn.mock.calls[1][0]).toMatchObject({
        conversationId: 42,
        submissionId: 108,
        afterSequence: 3,
      })
      await act(async () =>
        resolveReconnectedStream(
          outcome === "stopped" ? stoppedTurn : successfulTurn
        )
      )

      const terminalText =
        outcome === "stopped"
          ? viDictionary.demoConversation.turnStopped
          : "higher"
      expect(await screen.findByText(terminalText)).toBeVisible()
      expect(composer).toBeEnabled()
      expect(screen.queryByRole("button", { name: "Dừng" })).toBeNull()
    }
  )

  it("does not replace a reconnected stream when a running verification arrives", async () => {
    const runningSnapshot = {
      ...stoppedTurn,
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveSnapshot!: (result: typeof runningSnapshot) => void
    let interruptStream!: (error: Error) => void
    let resolveReconnectedStream!: (result: typeof stoppedTurn) => void
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((_resolve, reject) => {
          interruptStream = reject
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveReconnectedStream = resolve
        })
      )
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
    getCurrentMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      })
    )

    renderAssistant()
    const { user, composer } = await openAndSubmit("What moved gold today?")
    await act(async () => interruptStream(new Error("Connection dropped")))
    await screen.findByRole("button", { name: "Kết nối lại" })
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalledWith(42)
    )
    await user.click(screen.getByRole("button", { name: "Kết nối lại" }))
    expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    await act(async () => resolveSnapshot(runningSnapshot))

    expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    await act(async () => resolveReconnectedStream(stoppedTurn))
    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(composer).toBeEnabled()
  })

  it.each(["stopped", "completed"] as const)(
    "does not restore a running verification after the same turn is %s on the stream",
    async (outcome) => {
      const runningSnapshot = {
        ...stoppedTurn,
        status: "RESERVED" as const,
        assistantMessage: undefined,
      }
      let resolveSnapshot!: (result: typeof runningSnapshot) => void
      let resolveStream!: (
        result: typeof stoppedTurn | typeof successfulTurn
      ) => void
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn
        .mockReturnValueOnce(
          new Promise((resolve) => {
            resolveStream = resolve
          })
        )
        .mockReturnValueOnce(new Promise(() => {}))
      stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
      getCurrentMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => {
          resolveSnapshot = resolve
        })
      )

      renderAssistant()
      const { user, composer } = await openAndSubmit("What moved gold today?")
      await user.click(screen.getByRole("button", { name: "Dừng" }))
      await waitFor(() =>
        expect(getCurrentMarketConversationTurn).toHaveBeenCalled()
      )
      await act(async () =>
        resolveStream(outcome === "stopped" ? stoppedTurn : successfulTurn)
      )
      const terminalText =
        outcome === "stopped"
          ? viDictionary.demoConversation.turnStopped
          : "higher"
      expect(await screen.findByText(terminalText)).toBeVisible()
      expect(composer).toBeEnabled()
      await act(async () => resolveSnapshot(runningSnapshot))

      expect(screen.getByText(terminalText)).toBeVisible()
      expect(composer).toBeEnabled()
      expect(screen.queryByRole("button", { name: "Dừng" })).toBeNull()
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(1)
    }
  )

  it("follows another tab's running turn after the original turn ends", async () => {
    const otherTurn = {
      ...stoppedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Other question",
      },
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveSnapshot!: (result: typeof otherTurn) => void
    let resolveStream!: (result: typeof successfulTurn) => void
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveStream = resolve
        })
      )
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
    getCurrentMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      })
    )

    renderAssistant()
    const { user, composer } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalled()
    )
    await act(async () => resolveStream(successfulTurn))
    expect(composer).toBeEnabled()
    await act(async () => resolveSnapshot(otherTurn))

    expect(
      await screen.findByText("Other question", { selector: "p" })
    ).toBeVisible()
    expect(composer).toBeDisabled()
    expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()
    expect(streamMarketConversationTurn.mock.calls[1][0]).toMatchObject({
      conversationId: 42,
      submissionId: 109,
    })
  })

  it.each([
    ["stop response", "vi", "snapshot"],
    ["stream result", "en", "snapshot"],
    ["stream result", "en", "replay"],
    ["stream result", "vi", "no steps"],
  ] as const)(
    "restores the backend's appearance order after a cross-tab turn stops via %s (%s, %s)",
    async (terminalSource, locale, progressSource) => {
      const labels = (locale === "vi" ? viDictionary : enDictionary)
        .demoConversation
      const first = {
        stepId: "first-tool",
        sequenceNumber: 5,
        stepType: "TOOL" as const,
        status: "COMPLETED" as const,
        publicMessage: "First lookup",
        createdDate: "2026-12-01T02:00:00Z",
        lastModifiedDate: "2026-12-01T02:00:01Z",
      }
      const second = {
        ...first,
        stepId: "second-tool",
        sequenceNumber: 4,
        publicMessage: "Second lookup",
      }
      const otherRunningTurn = {
        ...stoppedTurn,
        submissionId: 109,
        status: "RESERVED" as const,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 601,
          content: "Other tab question",
        },
        assistantMessage: undefined,
        progress: progressSource === "snapshot" ? [second, first] : [],
      }
      const otherStoppedTurn = {
        ...otherRunningTurn,
        status: "FAILED" as const,
        assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
      }
      const historyWhileRunning = {
        content: [
          acceptedTurn.userMessage,
          successfulTurn.assistantMessage,
          otherRunningTurn.userMessage,
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      }
      const stoppedHistory = {
        ...historyWhileRunning,
        content: [
          ...historyWhileRunning.content,
          otherStoppedTurn.assistantMessage,
        ],
        stoppedTurns: [
          {
            submissionId: 109,
            userMessageId: 601,
            assistantMessageId: 602,
            progress: [first, second],
          },
        ],
      }
      let resolveFirst!: (result: typeof successfulTurn) => void
      let resolveOther!: (result: {
        userMessage: typeof otherRunningTurn.userMessage
        assistantMessage: typeof otherStoppedTurn.assistantMessage
      }) => void
      let resolveVerification!: (result: typeof otherRunningTurn) => void
      let rejectEarlierRetry!: (error: Error) => void
      let resolveLaterRetry!: (result: typeof stoppedHistory) => void
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn
        .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
        .mockReturnValueOnce(new Promise((resolve) => (resolveOther = resolve)))
      stopMarketConversationTurn
        .mockRejectedValueOnce(new Error("Stop response lost"))
        .mockResolvedValueOnce({ success: true, data: otherStoppedTurn })
      getCurrentMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => (resolveVerification = resolve))
      )
      getMarketConversationMessages.mockResolvedValueOnce(historyWhileRunning)
      if (terminalSource === "stop response") {
        getMarketConversationMessages
          .mockRejectedValueOnce(new Error("History unavailable"))
          .mockReturnValueOnce(
            new Promise((_, reject) => (rejectEarlierRetry = reject))
          )
          .mockReturnValueOnce(
            new Promise((resolve) => (resolveLaterRetry = resolve))
          )
      } else {
        getMarketConversationMessages
          .mockResolvedValueOnce({
            content: [
              {
                ...acceptedTurn.userMessage,
                id: 701,
                content: "Newer question",
              },
              { ...successfulTurn.assistantMessage, id: 702 },
            ],
            stoppedTurns: [],
            hasMore: true,
            nextBeforeMessageId: 701,
          })
          .mockResolvedValueOnce(stoppedHistory)
      }

      renderAssistant(locale)
      const { user, composer } = await openAndSubmit(
        "What moved gold today?",
        locale
      )
      await user.click(screen.getByRole("button", { name: labels.stop }))
      await waitFor(() =>
        expect(getCurrentMarketConversationTurn).toHaveBeenCalled()
      )
      await act(async () => resolveFirst(successfulTurn))
      await act(async () => resolveVerification(otherRunningTurn))
      await screen.findByText("Other tab question")
      await waitFor(() =>
        expect(getMarketConversationMessages).toHaveBeenCalledTimes(1)
      )
      if (progressSource === "replay") {
        await act(async () => {
          const stream = streamMarketConversationTurn.mock.calls[1][0]
          stream.onProgress(second)
          stream.onProgress(first)
        })
      }

      if (progressSource === "no steps") {
        await act(async () =>
          resolveOther({
            userMessage: otherRunningTurn.userMessage,
            assistantMessage: otherStoppedTurn.assistantMessage,
          })
        )
        expect(await screen.findByText(labels.turnStopped)).toBeVisible()
        expect(composer).toBeEnabled()
        expect(
          screen.queryByRole("button", { name: labels.taskProgress })
        ).toBeNull()
        expect(screen.queryByText(labels.stoppedOrderUnverified)).toBeNull()
        expect(getMarketConversationMessages).toHaveBeenCalledTimes(1)
        return
      }

      const tasks = screen.getByRole("button", {
        name: labels.taskProgress,
      })
      const runningSecond = await screen.findByText("Second lookup")
      const runningFirst = screen.getByText("First lookup")
      expect(
        runningSecond.compareDocumentPosition(runningFirst) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
      await user.click(tasks)
      expect(tasks).toHaveAttribute("aria-expanded", "false")
      if (terminalSource === "stop response") {
        await user.click(screen.getByRole("button", { name: labels.stop }))
      } else {
        await act(async () =>
          resolveOther({
            userMessage: otherRunningTurn.userMessage,
            assistantMessage: otherStoppedTurn.assistantMessage,
          })
        )
      }

      expect(await screen.findByText(labels.turnStopped)).toBeVisible()
      expect(composer).toBeEnabled()
      expect(tasks).toHaveAttribute("aria-expanded", "false")
      if (terminalSource === "stop response") {
        expect(
          await screen.findByText(labels.stoppedOrderUnverified)
        ).toBeVisible()
        await user.click(
          screen.getByRole("button", { name: labels.verifyTurnAgain })
        )
        await user.click(
          screen.getByRole("button", { name: labels.verifyTurnAgain })
        )
        await act(async () => resolveLaterRetry(stoppedHistory))
        await waitFor(() =>
          expect(screen.queryByText(labels.stoppedOrderUnverified)).toBeNull()
        )
        await act(async () => rejectEarlierRetry(new Error("Late failure")))
        expect(screen.queryByText(labels.stoppedOrderUnverified)).toBeNull()
      } else {
        await waitFor(() =>
          expect(getMarketConversationMessages).toHaveBeenCalledWith(42, 701)
        )
      }
      await user.click(tasks)
      const firstRow = screen.getByText("First lookup")
      const secondRow = screen.getByText("Second lookup")
      await waitFor(() =>
        expect(
          firstRow.compareDocumentPosition(secondRow) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy()
      )
      expect(
        secondRow.compareDocumentPosition(
          screen.getByText(labels.turnStopped)
        ) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    }
  )

  it("keeps the appearance order of streamed steps when a terminal snapshot uses later sequence order", async () => {
    const firstStep = {
      stepId: "tool-1",
      sequenceNumber: 1,
      stepType: "TOOL" as const,
      status: "IN_PROGRESS" as const,
      publicMessage: "First source",
    }
    const secondStep = {
      stepId: "tool-2",
      sequenceNumber: 2,
      stepType: "TOOL" as const,
      status: "IN_PROGRESS" as const,
      publicMessage: "Second source",
    }
    const terminalSnapshot = {
      ...stoppedTurn,
      progress: [
        { ...secondStep, sequenceNumber: 3, status: "COMPLETED" as const },
        { ...firstStep, sequenceNumber: 4, status: "FAILED" as const },
      ],
    }
    let resolveStop!: (result: {
      success: true
      data: typeof terminalSnapshot
    }) => void
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveStop = resolve
      })
    )

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    const stream = streamMarketConversationTurn.mock.calls[0][0]
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => {
      stream.onProgress(firstStep)
      stream.onProgress(secondStep)
    })
    const first = await screen.findByText("First source")
    const second = screen.getByText("Second source")
    expect(
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    await act(async () =>
      resolveStop({ success: true, data: terminalSnapshot })
    )

    const marker = await screen.findByText(
      viDictionary.demoConversation.turnStopped
    )
    expect(
      first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      second.compareDocumentPosition(marker) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      screen.getByRole("status", { name: /First source/ })
    ).toHaveAccessibleName(
      `First source: ${viDictionary.demoConversation.stepFailed}`
    )
    expect(
      screen.getByRole("status", { name: /Second source/ })
    ).toHaveAccessibleName(
      `Second source: ${viDictionary.demoConversation.stepCompleted}`
    )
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
      chartInspectionResult,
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
      await screen.findByRole("button", {
        name: "Chọn ứng viên B, phiên bản 2",
      })
    ).toBeEnabled()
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

  it("shows a confirmed Stop for another tab after the local stream has completed", async () => {
    const otherTabTurn = {
      ...stoppedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Question from another tab",
      },
      assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
    }
    let resolveStream!: (result: typeof successfulTurn) => void
    let resolveStop!: (result: {
      success: true
      data: typeof otherTabTurn
    }) => void
    const stream = new Promise<typeof successfulTurn>((resolve) => {
      resolveStream = resolve
    })
    const stop = new Promise<{ success: true; data: typeof otherTabTurn }>(
      (resolve) => {
        resolveStop = resolve
      }
    )
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn.mockReturnValue(stream)
    stopMarketConversationTurn.mockReturnValue(stop)
    getMarketConversationMessages.mockResolvedValue({
      content: [
        acceptedTurn.userMessage,
        successfulTurn.assistantMessage,
        otherTabTurn.userMessage,
        otherTabTurn.assistantMessage,
      ],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveStream(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await act(async () => resolveStop({ success: true, data: otherTabTurn }))

    expect(screen.getByText("higher")).toBeVisible()
    expect(await screen.findByText("Question from another tab")).toBeVisible()
    expect(
      screen.getByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
  })

  it("accepts a new submission after Stop while the old stream is still pending", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Next question",
      },
    }
    let resolveOldStream!: (result: typeof successfulTurn) => void
    let resolveNextSubmit!: (result: {
      success: true
      data: typeof nextTurn
    }) => void
    const oldStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveOldStream = resolve
    })
    const nextSubmit = new Promise<{ success: true; data: typeof nextTurn }>(
      (resolve) => {
        resolveNextSubmit = resolve
      }
    )
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockReturnValueOnce(nextSubmit)
    streamMarketConversationTurn
      .mockReturnValueOnce(oldStream)
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: stoppedTurn,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Next question")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    )

    await act(async () => resolveOldStream(successfulTurn))
    expect(composer).toBeDisabled()
    expect(screen.queryByText("higher")).toBeNull()
    await act(async () => resolveNextSubmit({ success: true, data: nextTurn }))
    expect(await screen.findByRole("button", { name: "Dừng" })).toBeEnabled()
    expect(composer).toBeDisabled()
  })

  it("keeps a newer local turn active while showing another tab's confirmed Stop", async () => {
    const otherTabTurn = {
      ...stoppedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Other tab question",
      },
      assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
    }
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 110,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 701,
        content: "New local question",
      },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 702,
        content: "New local answer",
      },
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let resolveNext!: (result: typeof nextResult) => void
    let resolveStop!: (result: {
      success: true
      data: typeof otherTabTurn
    }) => void
    const firstStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveFirst = resolve
    })
    const nextStream = new Promise<typeof nextResult>((resolve) => {
      resolveNext = resolve
    })
    const stop = new Promise<{ success: true; data: typeof otherTabTurn }>(
      (resolve) => {
        resolveStop = resolve
      }
    )
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(firstStream)
      .mockReturnValueOnce(nextStream)
    stopMarketConversationTurn.mockReturnValue(stop)
    getMarketConversationMessages.mockResolvedValue({
      content: [
        acceptedTurn.userMessage,
        successfulTurn.assistantMessage,
        otherTabTurn.userMessage,
        otherTabTurn.assistantMessage,
        nextTurn.userMessage,
      ],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "New local question")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await act(async () => resolveStop({ success: true, data: otherTabTurn }))
    await waitFor(() =>
      expect(getMarketConversationMessages).toHaveBeenCalledWith(42)
    )

    expect(await screen.findByText("Other tab question")).toBeVisible()
    expect(
      screen.getByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(screen.getByText("New local question")).toBeVisible()
    expect(composer).toBeDisabled()
    expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()
    await act(async () => resolveNext(nextResult))
    expect(await screen.findByText("New local answer")).toBeVisible()
    expect(composer).toBeEnabled()
  })

  it.each(["before", "after"] as const)(
    "reconciles a completed local turn when history arrives %s the next submission",
    async (historyTiming) => {
      const localTurn = {
        ...acceptedTurn,
        submissionId: 109,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 601,
          content: "Question B",
        },
      }
      const localAnswer = {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Saved answer B",
      }
      const otherTabTurn = {
        ...stoppedTurn,
        submissionId: 110,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 701,
          content: "Question C",
        },
        assistantMessage: { ...stoppedTurn.assistantMessage, id: 702 },
      }
      const nextTurn = {
        ...acceptedTurn,
        submissionId: 111,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 801,
          content: "Question D",
        },
      }
      const nextResult = {
        userMessage: nextTurn.userMessage,
        assistantMessage: {
          ...successfulTurn.assistantMessage,
          id: 802,
          content: "Answer D",
        },
      }
      const history = {
        content: [
          acceptedTurn.userMessage,
          successfulTurn.assistantMessage,
          localTurn.userMessage,
          localAnswer,
          otherTabTurn.userMessage,
          otherTabTurn.assistantMessage,
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      }
      let resolveFirst!: (result: typeof successfulTurn) => void
      let resolveStop!: (result: {
        success: true
        data: typeof otherTabTurn
      }) => void
      let resolveLocal!: (result: {
        userMessage: typeof localTurn.userMessage
        assistantMessage: typeof localAnswer
      }) => void
      let resolveNext!: (result: typeof nextResult) => void
      let resolveHistory!: (result: typeof history) => void
      const firstStream = new Promise<typeof successfulTurn>((resolve) => {
        resolveFirst = resolve
      })
      const localStream = new Promise<{
        userMessage: typeof localTurn.userMessage
        assistantMessage: typeof localAnswer
      }>((resolve) => {
        resolveLocal = resolve
      })
      const nextStream = new Promise<typeof nextResult>((resolve) => {
        resolveNext = resolve
      })
      const stop = new Promise<{ success: true; data: typeof otherTabTurn }>(
        (resolve) => {
          resolveStop = resolve
        }
      )
      submitMarketConversationMessage
        .mockResolvedValueOnce({ success: true, data: acceptedTurn })
        .mockResolvedValueOnce({ success: true, data: localTurn })
        .mockResolvedValueOnce({ success: true, data: nextTurn })
      streamMarketConversationTurn
        .mockReturnValueOnce(firstStream)
        .mockReturnValueOnce(localStream)
        .mockReturnValueOnce(nextStream)
      stopMarketConversationTurn.mockReturnValue(stop)
      getMarketConversationMessages.mockReturnValue(
        new Promise((resolve) => {
          resolveHistory = resolve
        })
      )

      renderAssistant()
      const { composer, user } = await openAndSubmit("What moved gold today?")
      await user.click(screen.getByRole("button", { name: "Dừng" }))
      await act(async () => resolveFirst(successfulTurn))
      await waitFor(() => expect(composer).toBeEnabled())
      await user.type(composer, "Question B")
      await user.click(screen.getByRole("button", { name: "Gửi" }))
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
      )
      await act(async () => resolveStop({ success: true, data: otherTabTurn }))
      await waitFor(() =>
        expect(getMarketConversationMessages).toHaveBeenCalledWith(42)
      )
      if (historyTiming === "before") {
        await act(async () => resolveHistory(history))
      } else {
        await act(async () =>
          resolveLocal({
            userMessage: localTurn.userMessage,
            assistantMessage: localAnswer,
          })
        )
      }
      expect(await screen.findByText("Saved answer B")).toBeVisible()
      expect(screen.getByText("Question C")).toBeVisible()
      expect(
        screen.getByText(viDictionary.demoConversation.turnStopped)
      ).toBeVisible()
      expect(composer).toBeEnabled()
      await user.type(composer, "Question D")
      await user.click(screen.getByRole("button", { name: "Gửi" }))
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(3)
      )
      if (historyTiming === "before") {
        await act(async () =>
          resolveLocal({
            userMessage: localTurn.userMessage,
            assistantMessage: {
              ...localAnswer,
              content: "Late stream answer B",
            },
          })
        )
      } else {
        await act(async () => resolveHistory(history))
      }
      expect(composer).toBeDisabled()
      expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()
      expect(screen.queryByText("Late stream answer B")).toBeNull()
      await act(async () => resolveNext(nextResult))
      expect(await screen.findByText("Answer D")).toBeVisible()
      expect(composer).toBeEnabled()
    }
  )

  it.each([
    ["vi", "completed"],
    ["vi", "running"],
    ["vi", "stream-completes-first"],
    ["en", "completed"],
    ["en", "running"],
    ["en", "stream-completes-first"],
  ] as const)(
    "safely rechecks a %s %s local turn when delayed Stop history fails",
    async (locale, localStatus) => {
      const labels = (locale === "vi" ? viDictionary : enDictionary)
        .demoConversation
      const firstTurn = {
        ...acceptedTurn,
        userMessage: {
          ...acceptedTurn.userMessage,
          createdDate: "2026-11-30T10:00:00Z",
        },
      }
      const firstResult = {
        userMessage: firstTurn.userMessage,
        assistantMessage: {
          ...successfulTurn.assistantMessage,
          createdDate: "2026-11-30T10:01:00Z",
        },
      }
      const localTurn = {
        ...acceptedTurn,
        submissionId: 109,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 601,
          content: "Question B",
          createdDate:
            localStatus !== "running"
              ? "2026-11-30T10:02:00Z"
              : "2026-11-30T10:05:00Z",
        },
      }
      const localAnswer = {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Saved answer B",
        createdDate: "2026-11-30T10:03:00Z",
      }
      const otherTurn = {
        ...stoppedTurn,
        submissionId: 110,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 701,
          content: "Question C",
          createdDate:
            localStatus !== "running"
              ? "2026-11-30T10:04:00Z"
              : "2026-11-30T10:02:00Z",
        },
        assistantMessage: {
          ...stoppedTurn.assistantMessage,
          id: 702,
          createdDate:
            localStatus !== "running"
              ? "2026-11-30T10:05:00Z"
              : "2026-11-30T10:03:00Z",
        },
      }
      let resolveFirst!: (result: typeof firstResult) => void
      let resolveLocal!: (result: {
        userMessage: typeof localTurn.userMessage
        assistantMessage: typeof localAnswer
      }) => void
      let resolveStop!: (result: {
        success: true
        data: typeof otherTurn
      }) => void
      let rejectHistory!: (error: Error) => void
      submitMarketConversationMessage
        .mockResolvedValueOnce({ success: true, data: firstTurn })
        .mockResolvedValueOnce({ success: true, data: localTurn })
      streamMarketConversationTurn
        .mockReturnValueOnce(new Promise((resolve) => (resolveFirst = resolve)))
        .mockReturnValueOnce(new Promise((resolve) => (resolveLocal = resolve)))
      stopMarketConversationTurn.mockReturnValue(
        new Promise((resolve) => (resolveStop = resolve))
      )
      if (localStatus === "stream-completes-first") {
        getMarketConversationMessages.mockReturnValueOnce(
          new Promise((_, reject) => (rejectHistory = reject))
        )
      } else {
        getMarketConversationMessages.mockRejectedValueOnce(
          new Error("History unavailable")
        )
      }
      getMarketConversationMessages.mockResolvedValueOnce({
        content:
          localStatus !== "running"
            ? [
                firstTurn.userMessage,
                firstResult.assistantMessage,
                localTurn.userMessage,
                localAnswer,
                otherTurn.userMessage,
                otherTurn.assistantMessage,
              ]
            : [
                firstTurn.userMessage,
                firstResult.assistantMessage,
                otherTurn.userMessage,
                otherTurn.assistantMessage,
                localTurn.userMessage,
              ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

      renderAssistant(locale)
      const { composer, user } = await openAndSubmit(
        "What moved gold today?",
        locale
      )
      await user.click(screen.getByRole("button", { name: labels.stop }))
      await act(async () => resolveFirst(firstResult))
      await waitFor(() => expect(composer).toBeEnabled())
      await user.type(composer, "Question B")
      await user.click(screen.getByRole("button", { name: labels.send }))
      await waitFor(() =>
        expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
      )
      await act(async () => resolveStop({ success: true, data: otherTurn }))

      if (localStatus === "stream-completes-first") {
        await act(async () =>
          resolveLocal({
            userMessage: localTurn.userMessage,
            assistantMessage: localAnswer,
          })
        )
        expect(await screen.findByText("Saved answer B")).toBeVisible()
        await act(async () => rejectHistory(new Error("History unavailable")))
        expect(composer).toBeEnabled()
        expect(
          screen.queryByRole("button", { name: labels.verifyTurnAgain })
        ).toBeNull()
        return
      }

      const recheck = await screen.findByRole("button", {
        name: labels.verifyTurnAgain,
      })
      expect(composer).toBeDisabled()
      await user.click(recheck)
      await waitFor(() =>
        expect(getMarketConversationMessages).toHaveBeenCalledTimes(2)
      )
      expect(stopMarketConversationTurn).toHaveBeenCalledTimes(1)
      if (localStatus === "completed") {
        expect(await screen.findByText("Saved answer B")).toBeVisible()
        expect(composer).toBeEnabled()
        await act(async () =>
          resolveLocal({
            userMessage: localTurn.userMessage,
            assistantMessage: { ...localAnswer, content: "Late answer B" },
          })
        )
        expect(screen.queryByText("Late answer B")).toBeNull()
        expect(composer).toBeEnabled()
      } else {
        expect(composer).toBeDisabled()
        expect(
          screen.getByRole("button", { name: labels.verifyTurnAgain })
        ).toBeVisible()
        await act(async () =>
          resolveLocal({
            userMessage: localTurn.userMessage,
            assistantMessage: {
              ...localAnswer,
              createdDate: "2026-11-30T10:06:00Z",
            },
          })
        )
        expect(await screen.findByText("Saved answer B")).toBeVisible()
        expect(composer).toBeEnabled()
      }
    }
  )

  it("does not restore a stale running snapshot after a newer local turn finishes", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Next question",
      },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Next answer",
      },
    }
    const staleSnapshot = {
      ...stoppedTurn,
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let resolveNext!: (result: typeof nextResult) => void
    let resolveSnapshot!: (result: typeof staleSnapshot) => void
    const firstStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveFirst = resolve
    })
    const nextStream = new Promise<typeof nextResult>((resolve) => {
      resolveNext = resolve
    })
    const snapshot = new Promise<typeof staleSnapshot>((resolve) => {
      resolveSnapshot = resolve
    })
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(firstStream)
      .mockReturnValueOnce(nextStream)
    stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
    getCurrentMarketConversationTurn.mockReturnValue(snapshot)

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalledWith(42)
    )
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Next question")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await act(async () => resolveNext(nextResult))
    await waitFor(() => expect(composer).toBeEnabled())
    await act(async () => resolveSnapshot(staleSnapshot))

    expect(screen.getByText("Next answer")).toBeVisible()
    expect(composer).toBeEnabled()
    expect(screen.queryByRole("button", { name: "Dừng" })).toBeNull()
    expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
  })

  it("follows a newly verified turn after a later local turn finishes", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Question B",
      },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Answer B",
      },
    }
    const otherTurn = {
      ...stoppedTurn,
      submissionId: 110,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 701,
        content: "Question C",
      },
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let resolveNext!: (result: typeof nextResult) => void
    let rejectStop!: (error: Error) => void
    let resolveOther!: (result: typeof successfulTurn) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveNext = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveOther = resolve
        })
      )
    stopMarketConversationTurn.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectStop = reject
      })
    )
    getCurrentMarketConversationTurn.mockResolvedValue(otherTurn)
    getMarketConversationMessages.mockResolvedValue({
      content: [],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Question B")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await act(async () => resolveNext(nextResult))
    await waitFor(() => expect(composer).toBeEnabled())
    await act(async () => rejectStop(new Error("Network error")))

    expect(
      await screen.findByText("Question C", { selector: "p" })
    ).toBeVisible()
    expect(composer).toBeDisabled()
    expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()
    expect(streamMarketConversationTurn.mock.calls[2][0]).toMatchObject({
      conversationId: 42,
      submissionId: 110,
    })
    await act(async () =>
      resolveOther({
        userMessage: otherTurn.userMessage,
        assistantMessage: {
          ...successfulTurn.assistantMessage,
          id: 702,
          content: "Answer C",
        },
      })
    )
    expect(await screen.findByText("Answer C")).toBeVisible()
    expect(composer).toBeEnabled()
  })

  it("does not restore a later turn that finished while its running snapshot was in flight", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Question B",
      },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Answer B",
      },
    }
    const staleSnapshot = {
      ...stoppedTurn,
      ...nextTurn,
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let resolveNext!: (result: typeof nextResult) => void
    let rejectStop!: (error: Error) => void
    let resolveSnapshot!: (result: typeof staleSnapshot) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveNext = resolve
        })
      )
    stopMarketConversationTurn.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectStop = reject
      })
    )
    getCurrentMarketConversationTurn.mockReturnValue(
      new Promise((resolve) => {
        resolveSnapshot = resolve
      })
    )

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Question B")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await act(async () => rejectStop(new Error("Network error")))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalledWith(42)
    )
    await act(async () => resolveNext(nextResult))
    await waitFor(() => expect(composer).toBeEnabled())
    await act(async () => resolveSnapshot(staleSnapshot))

    expect(screen.getByText("Answer B")).toBeVisible()
    expect(composer).toBeEnabled()
    expect(screen.queryByRole("button", { name: "Dừng" })).toBeNull()
    expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
  })

  it("tracks a newly verified turn when the previous local stream has not reported its result yet", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Question B",
      },
    }
    const nextAnswer = {
      ...successfulTurn.assistantMessage,
      id: 602,
      content: "Answer B",
    }
    const otherTurn = {
      ...stoppedTurn,
      submissionId: 110,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 701,
        content: "Question C",
      },
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let rejectStop!: (error: Error) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve
        })
      )
      .mockReturnValue(new Promise(() => {}))
    stopMarketConversationTurn.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectStop = reject
      })
    )
    getCurrentMarketConversationTurn.mockResolvedValue(otherTurn)
    getMarketConversationMessages.mockResolvedValue({
      content: [nextTurn.userMessage, nextAnswer, otherTurn.userMessage],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Question B")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await act(async () => rejectStop(new Error("Network error")))

    expect(await screen.findByText("Answer B")).toBeVisible()
    expect(screen.getByText("Question C", { selector: "p" })).toBeVisible()
    expect(composer).toBeDisabled()
    expect(streamMarketConversationTurn.mock.calls[2][0]).toMatchObject({
      submissionId: 110,
    })
    expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()
  })

  it("rechecks an unknown running snapshot when a local submission races its read", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Question B",
      },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Answer B",
      },
    }
    const otherTurn = {
      ...stoppedTurn,
      submissionId: 110,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 701,
        content: "Question C",
      },
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let resolveNext!: (result: typeof nextResult) => void
    let resolveSnapshot!: (result: typeof otherTurn) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve
        })
      )
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveNext = resolve
        })
      )
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn.mockRejectedValue(new Error("Network error"))
    getCurrentMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSnapshot = resolve
        })
      )
      .mockResolvedValueOnce(otherTurn)
    getMarketConversationMessages.mockResolvedValue({
      content: [],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalledTimes(1)
    )
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Question B")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await act(async () => resolveNext(nextResult))
    await waitFor(() => expect(composer).toBeEnabled())
    await act(async () => resolveSnapshot(otherTurn))

    expect(
      await screen.findByText("Question C", { selector: "p" })
    ).toBeVisible()
    expect(getCurrentMarketConversationTurn).toHaveBeenCalledTimes(2)
    expect(composer).toBeDisabled()
    expect(streamMarketConversationTurn.mock.calls[2][0]).toMatchObject({
      submissionId: 110,
    })
  })

  it("rechecks after a pending submission is rejected while another tab is running", async () => {
    const otherTurn = {
      ...stoppedTurn,
      submissionId: 110,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 701,
        content: "Question C",
      },
      status: "RESERVED" as const,
      assistantMessage: undefined,
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let rejectStop!: (error: Error) => void
    let resolveNextSubmit!: (result: { success: false; error: string }) => void
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveNextSubmit = resolve
        })
      )
    streamMarketConversationTurn
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveFirst = resolve
        })
      )
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn.mockReturnValue(
      new Promise((_resolve, reject) => {
        rejectStop = reject
      })
    )
    getCurrentMarketConversationTurn.mockResolvedValue(otherTurn)
    getMarketConversationMessages.mockResolvedValue({
      content: [],
      stoppedTurns: [],
      hasMore: false,
      nextBeforeMessageId: null,
    })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Question B")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(submitMarketConversationMessage).toHaveBeenCalledTimes(2)
    )
    await act(async () => rejectStop(new Error("Network error")))
    await waitFor(() =>
      expect(getCurrentMarketConversationTurn).toHaveBeenCalledTimes(1)
    )
    await act(async () =>
      resolveNextSubmit({ success: false, error: "Already running" })
    )

    expect(
      await screen.findByText("Question C", { selector: "p" })
    ).toBeVisible()
    expect(composer).toBeDisabled()
    expect(streamMarketConversationTurn.mock.calls[1][0]).toMatchObject({
      submissionId: 110,
    })
    expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()
  })

  it.each(["vi", "en"] as const)(
    "localizes the stopped turn marker and tracking preview in %s",
    async (locale) => {
      const labels = (locale === "vi" ? viDictionary : enDictionary)
        .demoConversation
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn.mockReturnValue(new Promise(() => {}))
      stopMarketConversationTurn.mockResolvedValue({
        success: true,
        data: stoppedTurn,
      })

      renderAssistant(locale)
      const user = userEvent.setup()
      await user.click(screen.getByRole("button", { name: "Ask Signapse" }))
      await user.type(
        screen.getByRole("textbox", { name: labels.persistedComposerLabel }),
        "What moved gold today?"
      )
      await user.click(screen.getByRole("button", { name: labels.send }))
      await user.click(await screen.findByRole("button", { name: labels.stop }))
      expect(await screen.findByText(labels.turnStopped)).toBeVisible()
      await user.hover(
        screen.getByRole("button", { name: `${labels.jumpToTurn} 1` })
      )
      await waitFor(() =>
        expect(screen.getAllByText(labels.turnStopped)).toHaveLength(2)
      )
      expect(
        screen.queryByText("message.market-conversation-turn-stopped")
      ).toBeNull()
    }
  )

  it("keeps a newer local turn active when an older Stop response arrives", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Next question",
      },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "The next answer",
      },
    }
    let resolveFirstStream!: (result: typeof successfulTurn) => void
    let resolveNextStream!: (result: typeof nextResult) => void
    type CompletedSnapshot = Omit<
      typeof stoppedTurn,
      "status" | "assistantMessage"
    > & {
      status: "COMPLETED"
      assistantMessage: typeof successfulTurn.assistantMessage
    }
    let resolveStop!: (result: {
      success: true
      data: CompletedSnapshot
    }) => void
    const firstStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveFirstStream = resolve
    })
    const nextStream = new Promise<typeof nextResult>((resolve) => {
      resolveNextStream = resolve
    })
    const stopResponse = new Promise<{
      success: true
      data: CompletedSnapshot
    }>((resolve) => {
      resolveStop = resolve
    })
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(firstStream)
      .mockReturnValueOnce(nextStream)
    stopMarketConversationTurn.mockReturnValueOnce(stopResponse)

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirstStream(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Next question")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )

    await act(async () => {
      resolveStop({
        success: true,
        data: {
          ...stoppedTurn,
          status: "COMPLETED",
          assistantMessage: successfulTurn.assistantMessage,
        },
      })
      await stopResponse
    })
    expect(composer).toBeDisabled()
    expect(screen.getByRole("button", { name: "Dừng" })).toBeEnabled()

    await act(async () => resolveNextStream(nextResult))
    expect(await screen.findByText("The next answer")).toBeVisible()
    expect(composer).toBeEnabled()
  })

  it("applies an older Stop request when it actually stopped the newer local turn", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Next question",
      },
    }
    const nextSnapshot = {
      ...stoppedTurn,
      submissionId: nextTurn.submissionId,
      userMessage: nextTurn.userMessage,
      assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
    }
    const nextResult = {
      userMessage: nextTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Late answer",
      },
    }
    let resolveFirst!: (result: typeof successfulTurn) => void
    let resolveNext!: (result: typeof nextResult) => void
    let resolveStop!: (result: {
      success: true
      data: typeof nextSnapshot
    }) => void
    const firstStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveFirst = resolve
    })
    const nextStream = new Promise<typeof nextResult>((resolve) => {
      resolveNext = resolve
    })
    const stopResponse = new Promise<{
      success: true
      data: typeof nextSnapshot
    }>((resolve) => {
      resolveStop = resolve
    })
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(firstStream)
      .mockReturnValueOnce(nextStream)
    stopMarketConversationTurn.mockReturnValueOnce(stopResponse)

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirst(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Next question")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await act(async () => resolveStop({ success: true, data: nextSnapshot }))
    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
    expect(composer).toBeEnabled()
    await act(async () => resolveNext(nextResult))
    expect(screen.queryByText("Late answer")).toBeNull()
    expect(screen.getByText("higher")).toBeVisible()
  })

  it("allows Stop on a newer turn while an older Stop request is pending", async () => {
    const nextTurn = {
      ...acceptedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Next question",
      },
    }
    let resolveFirstStream!: (result: typeof successfulTurn) => void
    const firstStream = new Promise<typeof successfulTurn>((resolve) => {
      resolveFirstStream = resolve
    })
    submitMarketConversationMessage
      .mockResolvedValueOnce({ success: true, data: acceptedTurn })
      .mockResolvedValueOnce({ success: true, data: nextTurn })
    streamMarketConversationTurn
      .mockReturnValueOnce(firstStream)
      .mockReturnValueOnce(new Promise(() => {}))
    stopMarketConversationTurn
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValueOnce({
        success: true,
        data: {
          ...stoppedTurn,
          submissionId: nextTurn.submissionId,
          userMessage: nextTurn.userMessage,
          assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
        },
      })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await act(async () => resolveFirstStream(successfulTurn))
    await waitFor(() => expect(composer).toBeEnabled())
    await user.type(composer, "Next question")
    await user.click(screen.getByRole("button", { name: "Gửi" }))
    await waitFor(() =>
      expect(streamMarketConversationTurn).toHaveBeenCalledTimes(2)
    )
    await user.click(screen.getByRole("button", { name: "Dừng" }))

    expect(stopMarketConversationTurn).toHaveBeenCalledTimes(2)
    expect(
      await screen.findByText(viDictionary.demoConversation.turnStopped)
    ).toBeVisible()
  })

  it.each([
    ["failed", "message.market-conversation-turn-interrupted"],
    ["stopped", "message.market-conversation-turn-stopped"],
  ])(
    "reconciles a prior %s turn from an older tab",
    async (outcome, reason) => {
      const currentTurn = {
        ...stoppedTurn,
        submissionId: 109,
        userMessage: {
          ...acceptedTurn.userMessage,
          id: 601,
          content: "Other tab question",
        },
        assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
      }
      const previousAssistant = {
        ...stoppedTurn.assistantMessage,
        failureReason: reason,
      }
      submitMarketConversationMessage.mockResolvedValue({
        success: true,
        data: acceptedTurn,
      })
      streamMarketConversationTurn.mockImplementation((options) => {
        options.onProgress({
          stepId: "understanding",
          sequenceNumber: 1,
          stepType: "UNDERSTANDING",
          status: "IN_PROGRESS",
          publicMessage: "Checking the previous question",
        })
        return new Promise(() => {})
      })
      stopMarketConversationTurn.mockResolvedValue({
        success: true,
        data: currentTurn,
      })
      getMarketConversationMessages.mockResolvedValue({
        content: [
          acceptedTurn.userMessage,
          previousAssistant,
          currentTurn.userMessage,
          currentTurn.assistantMessage,
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

      renderAssistant()
      const { user } = await openAndSubmit("What moved gold today?")
      await user.click(screen.getByRole("button", { name: "Dừng" }))

      if (outcome === "failed") {
        expect(
          await screen.findByRole("button", { name: "Thử lại" })
        ).toBeVisible()
      } else {
        await waitFor(() =>
          expect(
            screen.getAllByText(viDictionary.demoConversation.turnStopped)
          ).toHaveLength(2)
        )
        expect(
          screen.getByRole("button", {
            name: viDictionary.demoConversation.understandingStopped,
          })
        ).toBeVisible()
      }
    }
  )

  it("can recheck an older outcome after a history refresh fails without interrupting the current turn", async () => {
    const currentTurn = {
      ...stoppedTurn,
      submissionId: 109,
      status: "RESERVED" as const,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Other tab question",
      },
      assistantMessage: undefined,
    }
    const currentResult = {
      userMessage: currentTurn.userMessage,
      assistantMessage: {
        ...successfulTurn.assistantMessage,
        id: 602,
        content: "Current answer",
      },
    }
    let resolveCurrent!: (result: typeof currentResult) => void
    const currentStream = new Promise<typeof currentResult>((resolve) => {
      resolveCurrent = resolve
    })
    submitMarketConversationMessage.mockResolvedValue({
      success: true,
      data: acceptedTurn,
    })
    streamMarketConversationTurn
      .mockReturnValueOnce(new Promise(() => {}))
      .mockReturnValueOnce(currentStream)
    stopMarketConversationTurn.mockResolvedValue({
      success: true,
      data: currentTurn,
    })
    getMarketConversationMessages
      .mockRejectedValueOnce(new Error("History unavailable"))
      .mockResolvedValueOnce({
        content: [
          acceptedTurn.userMessage,
          { ...stoppedTurn.assistantMessage, failureReason: "Failed" },
          currentTurn.userMessage,
        ],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

    renderAssistant()
    const { composer, user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    await user.click(
      await screen.findByRole("button", { name: "Kiểm tra lại lượt" })
    )
    expect(await screen.findByRole("button", { name: "Thử lại" })).toBeVisible()
    expect(composer).toBeDisabled()

    await act(async () => resolveCurrent(currentResult))
    expect(await screen.findByText("Current answer")).toBeVisible()
  })

  it("finds the older terminal outcome across paginated history", async () => {
    const currentTurn = {
      ...stoppedTurn,
      submissionId: 109,
      userMessage: {
        ...acceptedTurn.userMessage,
        id: 601,
        content: "Other tab question",
      },
      assistantMessage: { ...stoppedTurn.assistantMessage, id: 602 },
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
    getMarketConversationMessages
      .mockResolvedValueOnce({
        content: [
          { ...stoppedTurn.assistantMessage, failureReason: "Failed" },
          currentTurn.userMessage,
          currentTurn.assistantMessage,
        ],
        stoppedTurns: [],
        hasMore: true,
        nextBeforeMessageId: 502,
      })
      .mockResolvedValueOnce({
        content: [acceptedTurn.userMessage],
        stoppedTurns: [],
        hasMore: false,
        nextBeforeMessageId: null,
      })

    renderAssistant()
    const { user } = await openAndSubmit("What moved gold today?")
    await user.click(screen.getByRole("button", { name: "Dừng" }))
    expect(await screen.findByRole("button", { name: "Thử lại" })).toBeVisible()
    expect(getMarketConversationMessages).toHaveBeenCalledWith(42, 502)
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
      stoppedTurns: [],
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
      stoppedTurns: [
        {
          submissionId: 108,
          userMessageId: 501,
          assistantMessageId: 502,
          progress: [],
        },
      ],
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
    expect(
      screen.queryByRole("button", {
        name: viDictionary.demoConversation.taskProgress,
      })
    ).toBeNull()
  })

  it("restores A's stopped steps in producer order after B, even across history pages", async () => {
    const oldQuestion = {
      ...acceptedTurn.userMessage,
      id: 520,
      createdDate: "2026-11-30T22:50:00Z",
    }
    const oldMarker = {
      ...stoppedTurn.assistantMessage,
      id: 510,
      createdDate: "2026-11-30T22:50:20Z",
    }
    const laterQuestion = {
      ...acceptedTurn.userMessage,
      id: 601,
      content: "Question B",
      createdDate: "2026-11-30T22:51:00Z",
    }
    const laterAnswer = {
      ...successfulTurn.assistantMessage,
      id: 602,
      content: "Answer B",
      createdDate: "2026-11-30T22:52:00Z",
    }
    getMarketConversations.mockResolvedValue({
      content: [conversation],
      last: true,
    })
    getMarketConversationMessages
      .mockResolvedValueOnce({
        content: [oldMarker, laterQuestion, laterAnswer],
        stoppedTurns: [
          {
            submissionId: 108,
            userMessageId: 520,
            assistantMessageId: 510,
            progress: [
              {
                stepId: "understanding",
                sequenceNumber: 1,
                stepType: "UNDERSTANDING",
                status: "COMPLETED",
                publicMessage: "I will check the market context.",
                createdDate: "2026-11-30T22:50:15Z",
                lastModifiedDate: null,
              },
              {
                stepId: "first",
                sequenceNumber: 5,
                stepType: "TOOL",
                status: "FAILED",
                publicMessage: "Checking prices",
                createdDate: "2026-11-30T22:50:16Z",
                lastModifiedDate: "2026-11-30T22:50:19Z",
              },
              {
                stepId: "second",
                sequenceNumber: 4,
                stepType: "TOOL",
                status: "COMPLETED",
                publicMessage: "Checked events",
                createdDate: "2026-11-30T22:50:17Z",
                lastModifiedDate: "2026-11-30T22:50:18Z",
              },
            ],
          },
        ],
        hasMore: true,
        nextBeforeMessageId: 510,
      })
      .mockResolvedValueOnce({
        content: [oldQuestion],
        stoppedTurns: [],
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
    expect(await screen.findByText("Answer B")).toBeVisible()
    await user.click(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.loadOlderMessages,
      })
    )

    const question = await screen.findByText("What moved gold today?", {
      selector: "p",
    })
    const summary = screen.getByRole("button", {
      name: viDictionary.demoConversation.requestUnderstood,
    })
    const first = screen.getByRole("status", {
      name: "Checking prices: Thất bại",
    })
    const second = screen.getByRole("status", {
      name: "Checked events: Hoàn tất",
    })
    const marker = screen.getByText(viDictionary.demoConversation.turnStopped)
    const questionB = screen.getByText("Question B", { selector: "p" })
    expect(summary).toHaveAttribute("aria-expanded", "true")
    expect(
      screen.getByRole("button", {
        name: viDictionary.demoConversation.taskProgress,
      })
    ).toHaveAttribute("aria-expanded", "true")
    expect(
      screen.getAllByRole("status", { name: /Checking prices/ })
    ).toHaveLength(1)
    for (const [before, after] of [
      [question, summary],
      [summary, first],
      [first, second],
      [second, marker],
      [marker, questionB],
    ]) {
      expect(
        before.compareDocumentPosition(after) & Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy()
    }
    expect(getMarketConversationMessages).toHaveBeenCalledWith(42, 510)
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
