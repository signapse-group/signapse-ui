// @vitest-environment jsdom
import { createRef } from "react"
import { act, cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, expect, it, vi } from "vitest"
import { LocalizationProvider } from "@/app/lib/i18n/provider"
import { en } from "@/app/lib/i18n/dictionaries/en"
import { vi as vn } from "@/app/lib/i18n/dictionaries/vi"
import {
  WatchAlerts,
  type WatchHandle,
} from "@/app/[lang]/(main)/market-charts/watch-alerts"
import {
  selectedRectangle,
  watchScope,
  watchTask,
  btcTask,
} from "../fixtures/watch-alerts"

const t = en.marketCharts.watchAlerts
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})
function setup(locale: "vi" | "en" = "en", assetId = 1) {
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal("fetch", request)
  const ref = createRef<WatchHandle>()
  const reload = vi.fn(async () => {})
  render(
    <LocalizationProvider
      locale={locale}
      dictionary={locale === "vi" ? vn : en}
    >
      <WatchAlerts
        scope={{ ...watchScope, assetId }}
        symbol={assetId === 2 ? "BTC/USDT" : "XAU/USD"}
        ref={ref}
        getSelection={() =>
          assetId === 2
            ? { ...selectedRectangle, drawingId: btcTask.drawingId! }
            : selectedRectangle
        }
        reload={reload}
      />
    </LocalizationProvider>
  )
  const user = userEvent.setup()
  return {
    request,
    ref,
    reload,
    click: async (name: string) =>
      user.click(await screen.findByRole("button", { name })),
    user,
  }
}
it("previews the exact saved version and activates only after explicit confirmation", async () => {
  const { request, click } = setup()
  request
    .mockResolvedValueOnce(Response.json([]))
    .mockImplementationOnce(async (_, init) => {
      const cmd = JSON.parse(String(init?.body))
      return Response.json({
        ...watchTask,
        id: cmd.requestId,
        status: "PREVIEW",
        deadline: cmd.deadline,
      })
    })
    .mockResolvedValueOnce(Response.json(watchTask))
    .mockResolvedValueOnce(Response.json([watchTask]))
  await click(t.title)
  await screen.findByText(t.empty)
  await click(t.preview)
  await screen.findByText(/100 – 102 · Preview/)
  expect(screen.getByText(/Bid enters the range/)).toBeTruthy()
  expect(request).toHaveBeenCalledTimes(2)
  await click(t.create)
  await screen.findByText(/100 – 102 · Active/)
  const post = request.mock.calls.map(([url, options]) => ({
    url,
    body: options?.body ? JSON.parse(String(options.body)) : null,
  }))
  expect(post[1].body).toMatchObject({
    ...watchScope,
    ...selectedRectangle,
    language: "en",
    destination: "fixture-private",
  })
  expect(post[2].body).toEqual({
    ...post[1].body,
    confirmed: true,
    requestId: expect.any(String),
  })
  expect(post[1].body.requestId).not.toBe(post[2].body.requestId)
  expect(post.map((p) => p.url)).toEqual([
    "/api/watch-alerts?workspaceId=1&assetId=1",
    "/api/watch-alerts/preview",
    "/api/watch-alerts/create",
    "/api/watch-alerts?workspaceId=1&assetId=1",
  ])
})
it.each(["en", "vi"] as const)(
  "previews Binance Spot LAST in %s without sending source overrides",
  async (locale) => {
    const { request, click } = setup(locale, 2)
    const strings = (locale === "en" ? en : vn).marketCharts.watchAlerts
    request
      .mockResolvedValueOnce(Response.json([btcTask]))
      .mockImplementationOnce(async (_, init) => {
        const cmd = JSON.parse(String(init?.body))
        return Response.json({
          ...btcTask,
          id: cmd.requestId,
          status: "PREVIEW",
          deadline: cmd.deadline,
          language: locale,
          priceHistory: {
            cutoff: "2026-12-19T09:00:01Z",
            trades: 3,
            last: "99",
            lastAt: "2026-12-19T09:00:00Z",
            enteredAt: "2026-12-19T09:00:00Z",
            price: "101.01",
            tradeId: "7052595622",
          },
        })
      })
    await click(strings.title)
    await screen.findByText(/BTC\/USDT · BINANCE_SPOT\/BTCUSDT\/LAST/)
    await click(strings.preview)
    await screen.findByText(strings.create)
    expect(screen.getByText(new RegExp(strings.last))).toBeTruthy()
    expect(screen.getByText(strings.simulated)).toBeVisible()
    expect(screen.getByText(/101\.01 · #7052595622/)).toBeVisible()
    expect(screen.queryByText(/\bBid\b/i)).toBeNull()
    expect(request.mock.calls[0][0]).toBe(
      "/api/watch-alerts?workspaceId=1&assetId=2"
    )
    expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toEqual({
      workspaceId: 1,
      assetId: 2,
      drawingId: btcTask.drawingId,
      version: 1,
      setRevision: 1,
      requestId: expect.any(String),
      language: locale,
      destination: "fixture-private",
      deadline: expect.any(String),
    })
  }
)
it("shows a separate UNKNOWN delivery in Vietnamese, requires manual confirmation and does not rearm", async () => {
  const { request, click } = setup("vi")
  const labels = vn.marketCharts.watchAlerts
  const completed = {
    ...watchTask,
    status: "COMPLETED",
    attempts: 1,
    delivery: "UNKNOWN",
    deliveries: [
      {
        occurred: "2026-12-18T09:00:00.100Z",
        status: "UNKNOWN",
        reason: "NO_ACK",
        attempts: 1,
        resend: false,
      },
    ],
    occurred: "2026-12-18T09:00:00.100Z",
  }
  request
    .mockResolvedValueOnce(Response.json([completed]))
    .mockResolvedValueOnce(Response.json({ ...completed, delivery: "PENDING" }))
    .mockResolvedValueOnce(
      Response.json([{ ...completed, delivery: "PENDING" }])
    )
  await click(labels.title)
  await screen.findByText(/Đã hoàn tất/)
  await userEvent.click(screen.getByText(labels.recentDelivery))
  expect(screen.getByText(labels.decisionReason.NO_ACK)).toBeVisible()
  expect(screen.queryByText(labels.resume)).toBeNull()
  await click(labels.resend)
  await screen.findByText(labels.duplicate)
  expect(request).toHaveBeenCalledTimes(1)
  await click(labels.confirm)
  await screen.findByText(/Gửi tin · Đang chờ/)
  expect(request.mock.calls[1][0]).toBe("/api/watch-alerts/resend")
})
it("preserves draft hours, ignores stale reads and clears private details on permission loss", async () => {
  const { request, click, user } = setup()
  request
    .mockResolvedValueOnce(
      Response.json([{ ...watchTask, revision: 3, gap: "HISTORY_CHANGED" }])
    )
    .mockResolvedValueOnce(Response.json([watchTask]))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
  await click(t.title)
  await screen.findByText(/HISTORY_CHANGED/)
  const hours = screen.getByLabelText(t.hours)
  await user.clear(hours)
  await user.type(hours, "4")
  await click(t.refresh)
  await waitFor(() => expect(screen.queryByText(t.sync)).toBeNull())
  expect(screen.getByDisplayValue("4")).toBeTruthy()
  expect(screen.getByText(/HISTORY_CHANGED/)).toBeTruthy()
  act(() => {
    window.dispatchEvent(new Event("online"))
  })
  await screen.findByText(t.denied)
  expect(screen.queryByText(/100 – 102/)).toBeNull()
})
it("requires a choice per linked task and rejects stale clear-all without removing overlays", async () => {
  const { request, ref, reload, user, click } = setup()
  request
    .mockResolvedValueOnce(
      Response.json({ tasks: [watchTask], canRetain: false, unlinked: 1 })
    )
    .mockResolvedValueOnce(new Response(null, { status: 409 }))
  act(() => ref.current!.remove({ ...watchScope, setRevision: 1 }))
  await screen.findByText(t.retainDenied)
  expect(screen.queryByRole("option", { name: t.retain })).toBeNull()
  expect(
    screen.getByRole("button", { name: t.remove }).hasAttribute("disabled")
  ).toBe(true)
  await user.selectOptions(screen.getByRole("combobox"), "PAUSE")
  await click(t.remove)
  await screen.findByText(t.conflict)
  expect(reload).not.toHaveBeenCalled()
  expect(JSON.parse(String(request.mock.calls[1][1]?.body))).toMatchObject({
    ...watchScope,
    setRevision: 1,
    choices: [{ id: watchTask.id, control: 1, decision: "PAUSE" }],
    unlinkedOnly: false,
  })
})

it("stops only the selected confirmed monitor and retains the stop time", async () => {
  const { request, click } = setup()
  const analysis = {
    stage: "COMMITTED", gate: "VERIFIED_AT_REVIEW", level: null, atr: null,
    version: 2, digest: null, summary: null, entry: "AVAILABLE",
  }
  const active = { ...watchTask, status: "COMPLETED", analysis }
  const stopped = {
    ...active, status: "CANCELLED", control: 2, gap: "USER_STOP",
    analysis: { ...analysis, stage: "CANCELLED", gate: "USER_STOP", entry: "UNKNOWN", stoppedAt: "2026-12-19T09:00:15Z" },
  }
  request.mockResolvedValueOnce(Response.json([active]))
    .mockResolvedValueOnce(Response.json(stopped))
    .mockResolvedValueOnce(Response.json([stopped]))
  await click(t.title)
  await click(t.stopMonitoring)
  await screen.findByText(t.stopMonitoringWarning)
  await click(t.confirm)
  await screen.findByText(t.monitoringStopped, { exact: false })
  expect(screen.queryByText(t.stopMonitoring)).toBeNull()
  expect(request.mock.calls[1][0]).toBe("/api/watch-alerts/cancel")
})

it("uses current controls across mute, pause, resume and explicit cancellation", async () => {
  const { request, click } = setup()
  const actions = ["mute", "pause", "resume", "unmute", "cancel"] as const
  let snapshot = watchTask
  request.mockImplementation(async (url, options) => {
    if (!options?.body) return Response.json([snapshot])
    const action = String(url).split("/").at(-1)
    snapshot = {
      ...snapshot,
      control: snapshot.control + 1,
      revision: snapshot.revision + 1,
      muted: action === "mute" || (action !== "unmute" && snapshot.muted),
      status:
        action === "pause"
          ? "PAUSED"
          : action === "cancel"
            ? "CANCELLED"
            : "ACTIVE",
    }
    return Response.json(snapshot)
  })
  await click(t.title)
  for (const [i, action] of actions.entries()) {
    await click(t[action])
    if (action === "cancel") {
      await screen.findByText(t.cancelWarning)
      await click(t.confirm)
    }
    if (action === "pause") {
      await screen.findByText(t.mutedOnly)
      expect(screen.queryByText(t.muted)).toBeNull()
    }
    if (action === "mute" || action === "resume") {
      await screen.findByText(t.muted)
    }
    const mutation = request.mock.calls[2 * i + 1]
    expect(mutation[0]).toBe("/api/watch-alerts/" + action)
    expect(JSON.parse(String(mutation[1]?.body))).toEqual({
      ...watchScope,
      id: watchTask.id,
      control: i + 1,
      requestId: expect.any(String),
    })
  }
  await screen.findByText(/100 – 102 · Cancelled/)
  expect(screen.queryByText(t.resume)).toBeNull()
})

it("previews a changed range alongside the original and carries the deadline into rebind", async () => {
  const { request, click } = setup()
  const original = { ...watchTask, lower: "95", upper: "99", changed: true }
  request
    .mockResolvedValueOnce(Response.json([original]))
    .mockResolvedValueOnce(Response.json({ ...watchTask, status: "PREVIEW" }))
    .mockResolvedValueOnce(Response.json(watchTask))
    .mockResolvedValueOnce(Response.json([watchTask]))
  await click(t.title)
  await click(t.change)
  await screen.findByText(t.rebase)
  expect(screen.getByText(/95 – 99 · Active/)).toBeTruthy()
  expect(screen.getByText(/100 – 102 · Preview/)).toBeTruthy()
  await click(t.rebind)
  await screen.findByText(/100 – 102 · Active/)
  expect(request.mock.calls[2][0]).toBe("/api/watch-alerts/rebind")
  expect(JSON.parse(String(request.mock.calls[2][1]?.body))).toMatchObject({
    ...selectedRectangle,
    id: watchTask.id,
    deadline: original.deadline,
    confirmed: true,
  })
})
it("pins the reviewed skill digest and never requests an automatic send on preview", async () => {
  const { request, click, user } = setup("en", 2)
  const digest = "b".repeat(64)
  const analysis = {
    stage: "PREVIEW",
    closed: {
      seed: "2026-12-18T05:30:00Z",
      end: "2026-12-19T13:45:00Z",
      close: "47228.32",
      atr14: "146.3851255919967778362719502670726",
      ema20: "47152.86819760679064858534675269503",
    },
    gate: "G07_UNVERIFIED",
    level: null,
    atr: null,
    summary: null,
    version: 0,
    digest,
    entry: null,
  }
  request
    .mockResolvedValueOnce(Response.json([]))
    .mockImplementationOnce(async (_, init) => {
      const command = JSON.parse(String(init?.body))
      expect(command.monitor).toEqual({ buffer: "0.30", tolerance: "0.25" })
      return Response.json({
        ...btcTask,
        id: command.requestId,
        status: "PREVIEW",
        analysis: {
          ...analysis,
          history: {
            start: "2026-12-19T12:45:00Z",
            cutoff: "2026-12-19T13:45:00Z",
            bars: 4,
            outcome: "COMPLETED",
            level: "47010",
            atr: "162.5595323294090073534194849050297",
          },
        },
      })
    })
    .mockResolvedValueOnce(
      Response.json({
        ...btcTask,
        analysis: { ...analysis, stage: "BREAKOUT" },
      })
    )
    .mockResolvedValueOnce(
      Response.json([
        { ...btcTask, analysis: { ...analysis, stage: "BREAKOUT" } },
      ])
    )
  await click(t.title)
  await user.click(await screen.findByRole("checkbox", { name: t.monitor }))
  await click(t.preview)
  expect(await screen.findByText(t.gateBlocked)).toBeVisible()
  expect(screen.getByText(t.simulated)).toBeVisible()
  expect(screen.getByText(t.replayMatch)).toBeVisible()
  expect(request).toHaveBeenCalledTimes(2)
  await click(t.create)
  expect(await screen.findByText(/Waiting for breakout/)).toBeVisible()
  await user.click(screen.getByText(/47228.32/))
  expect(screen.getByText(/146.3851255919967778362719502670726/)).toBeVisible()
  expect(screen.getByText(/47152.86819760679064858534675269503/)).toBeVisible()
  expect(
    JSON.parse(String(request.mock.calls[2][1]?.body)).monitor.digest
  ).toBe(digest)
})
