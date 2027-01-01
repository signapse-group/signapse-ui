// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, expect, it, vi } from "vitest"
import { PermissionProvider } from "@/components/permission-provider"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { generatePreview, getPreviewQuota } from "@/app/api/telegram/ai-preview"
import type { PreviewResponse } from "@/app/lib/telegram/templates"
import type { Block } from "@/app/[lang]/(main)/telegram/templates/editor/composer-value"
import { useAiPreview } from "@/app/[lang]/(main)/telegram/templates/editor/ai-preview"
import { useSampleMessage } from "@/app/[lang]/(main)/telegram/templates/editor/sample-message"
import { Preview } from "@/app/[lang]/(main)/telegram/templates/editor/template-editor"

vi.mock("@/app/api/telegram/ai-preview", () => ({
  getPreviewQuota: vi.fn(),
  generatePreview: vi.fn(),
}))
const quota = {
  limit: 8,
  used: 5,
  remaining: 2,
  resetAt: new Date(Date.now() + 3600000).toISOString(),
}
const result: PreviewResponse = {
  quota,
  decision: "PUBLISH",
  reason: "MARKET_CONTENT",
  charged: true,
  html: "<script>unsafe</script>",
  includeChart: false,
  segments: [{ id: "a", text: "• Generated", state: "AVAILABLE" }],
}
const ai = {
  id: "a",
  type: "AI",
  name: "Outlook",
  instruction: "Explain",
  marks: ["BULLET"],
}
const t = en.telegramPreview
const permissions = ["telegram-template:read", "telegram-template:ai-preview"]
const deny = vi.fn()
afterEach(cleanup)
beforeEach(() => {
  vi.mocked(getPreviewQuota).mockResolvedValue({ data: quota })
  vi.mocked(generatePreview).mockResolvedValue({ data: result })
})
type Props = {
  blocks?: Block[]
  style?: string
  language?: string
  asset?: string
  scenario?: string
}
function Harness({
  blocks = [ai],
  style = "",
  language = "EN",
  asset = "WTI",
  scenario = "SELL",
}: Props) {
  const selection = { asset, scenario }
  const session = useAiPreview(
    8,
    { language, name: null, configuration: { blocks, style } },
    blocks,
    selection,
    deny
  )
  const preview = useSampleMessage({
    ...session,
    selection,
    language,
    blocks,
    onSelect: vi.fn(),
    includeChart: false,
    samples: [
      {
        ...selection,
        analysisTime: "2026-11-23T09:00:00+07:00",
        priceTime: "2026-11-23T09:00:00+07:00",
        precision: 2,
        timezone: "Asia/Bangkok",
        eventCurrency: null,
        evidence: {},
        projections: [],
        zones: {},
        variables: {
          V07: { state: "AVAILABLE", raw: "99.00", en: "99.00", vi: "99.00" },
        },
      },
    ],
  })
  return <Preview preview={preview} />
}
const view = (props: Props = {}, grants = permissions) => (
  <LocalizationProvider locale="en" dictionary={en}>
    <PermissionProvider permissions={grants}>
      <Harness {...props} />
    </PermissionProvider>
  </LocalizationProvider>
)
async function start() {
  await screen.findByText(/2 of 8 left/)
  fireEvent.click(screen.getByRole("button", { name: t.generate }))
}
it("reuses plain AI text after reordering and formatting, flags instruction/source and style edits, and regenerates only explicitly", async () => {
  const { rerender } = render(view())
  await start()
  await screen.findByText("• Generated")
  expect(screen.queryByText(/unsafe/)).toBeNull()
  expect(generatePreview).toHaveBeenCalledWith(
    8,
    expect.objectContaining({
      asset: "WTI",
      scenario: "SELL",
      requestId: expect.any(String),
      content: {
        name: null,
        language: "EN",
        configuration: { blocks: [ai], style: "" },
      },
    })
  )
  const blocks: Block[] = [
    { type: "TEXT", id: "title", text: "New title" },
    { ...ai, marks: ["BOLD"] },
    { type: "DATA", field: "V07", id: "price" },
  ]
  rerender(view({ blocks }))
  expect(screen.getByText("Generated").tagName).toBe("STRONG")
  expect(screen.getByRole("article")).toHaveTextContent(
    "New titleGenerated99.00"
  )
  const edits: Block[] = [
    { ...ai, instruction: "Shorter" },
    { ...ai, sources: ["S01"] },
  ]
  for (const edited of edits) {
    rerender(view({ blocks: [edited] }))
    expect(screen.getByText(/Outdated AI content · Outlook/)).toBeVisible()
  }
  rerender(view({ style: "Concise" }))
  expect(screen.getByText(t.staleAll)).toBeVisible()
  expect(generatePreview).toHaveBeenCalledTimes(1)
  vi.mocked(generatePreview).mockResolvedValueOnce({
    data: {
      ...result,
      decision: "FAILED",
      reason: "GENERATION_FAILED",
      charged: false,
      segments: [],
    },
  })
  fireEvent.click(screen.getByText(t.regenerate))
  await screen.findByText(t.GENERATION_FAILED)
  expect(screen.getByText("• Generated")).toBeVisible()
  expect(vi.mocked(generatePreview).mock.calls[0][1].requestId).not.toBe(
    vi.mocked(generatePreview).mock.calls[1][1].requestId
  )
  rerender(view({ blocks: [blocks[0]] }))
  expect(screen.queryByText(/Generated/)).toBeNull()
})
it.each([{ language: "VI" }, { asset: "XAU/USD" }, { scenario: "WAIT" }])(
  "discards the article permanently on context change %o",
  async (props) => {
    const { rerender } = render(view())
    await start()
    await screen.findByText("• Generated")
    rerender(view(props))
    rerender(view())
    expect(screen.queryByText(/Generated/)).toBeNull()
    expect(generatePreview).toHaveBeenCalledTimes(1)
  }
)
it("keeps quota but drops late content even after switching back", async () => {
  const deferred = Promise.withResolvers<{ data: PreviewResponse }>()
  vi.mocked(generatePreview).mockReturnValueOnce(deferred.promise)
  const { rerender } = render(view())
  await start()
  expect(screen.getByText(t.generating)).toBeDisabled()
  rerender(view({ scenario: "BUY" }))
  rerender(view())
  await act(async () =>
    deferred.resolve({ data: { ...result, quota: { ...quota, remaining: 0 } } })
  )
  expect(screen.queryByText(/Generated/)).toBeNull()
  expect(screen.getByText(t.generate)).toBeDisabled()
  expect(screen.getByText(t.QUOTA_EXHAUSTED)).toBeVisible()
})
it.each([true, false])(
  "displays server skip and charge %s without counting locally",
  async (charged) => {
    vi.mocked(generatePreview).mockResolvedValue({
      data: {
        ...result,
        decision: "SKIP",
        reason: "NO_VISIBLE_MARKET_CONTENT",
        segments: [],
        charged,
      },
    })
    render(view())
    await start()
    await screen.findByText(t.skipped)
    expect(screen.getByText(/5 used/)).toHaveTextContent(
      charged ? t.charged : t.free
    )
    expect(screen.getByText(/2 of 8 left/)).toBeVisible()
  }
)
it("hides AI without both grants and refreshes duplicate quota without resubmitting", async () => {
  const { rerender } = render(view({}, permissions.slice(0, 1)))
  expect(getPreviewQuota).not.toHaveBeenCalled()
  expect(screen.queryByText(t.generate)).toBeNull()
  rerender(view())
  vi.mocked(generatePreview).mockResolvedValue({
    errorCode: "PREVIEW_DUPLICATE",
  })
  await start()
  await screen.findByText(t.duplicate)
  expect(getPreviewQuota).toHaveBeenCalledTimes(2)
  expect(generatePreview).toHaveBeenCalledTimes(1)
})

it("refreshes the account quota at reset without generating or assuming a new limit", async () => {
  vi.useFakeTimers()
  try {
    const resetAt = new Date(Date.now() + 1000).toISOString()
    vi.mocked(getPreviewQuota)
      .mockResolvedValueOnce({ data: { ...quota, resetAt, remaining: 0 } })
      .mockResolvedValueOnce({ data: { ...quota, remaining: 4, limit: 6 } })
    await act(async () => {
      render(view())
    })
    expect(screen.getByText(t.generate)).toBeDisabled()
    await act(async () => vi.advanceTimersByTimeAsync(1200))
    expect(screen.getByText(/4 of 6 left/)).toBeVisible()
    expect(screen.getByText(t.generate)).toBeEnabled()
    expect(generatePreview).not.toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
  }
})
