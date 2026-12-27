import type { AppLocale } from "@/app/lib/i18n/config"
import {
  price,
  type AlertEvent,
  type HistoryState,
  type HistoryTarget,
} from "./model"

export function missedEvents(
  events: readonly AlertEvent[],
  workspace: string,
  received: ReadonlySet<string>
) {
  return events.filter(
    (e) =>
      e.workspace === workspace &&
      e.status === "triggered" &&
      !received.has(e.id)
  )
}

export function historyFixture(
  scenario: string,
  lang: AppLocale,
  workspace: string
) {
  const vi = lang === "vi"
  const label = (english: string, vietnamese: string) =>
    vi ? vietnamese : english
  const p = (n: number) => price(n, lang)
  const personal = label("Personal chat", "Trò chuyện riêng")
  const timeout = label("Network timeout", "Hết thời gian chờ mạng")
  const repeating = label(
    "Repeating · No cooldown",
    "Lặp lại · Không có thời gian nghỉ"
  )
  const intervals = [5, 15, 30]
  const attempts = [0, 5, 20, 50].map((elapsedSeconds) => ({
    elapsedSeconds,
    error: timeout,
  }))
  const sent = {
    status: "sent",
    destination: personal,
    attempts: [{ elapsedSeconds: 0 }],
  } as const
  const base: AlertEvent = {
    id: "sent",
    workspace,
    alertId: "breakout",
    asset: "BTC/USDT",
    name: label("Breakout confirmation", "Xác nhận phá ngưỡng"),
    source: "Binance Spot",
    time: "15:40:10 UTC",
    rule: label("Crosses above", "Cắt lên") + " · " + p(97000),
    before: 96990,
    value: 97025,
    basis: label("Triggering tick", "Giá lúc kích hoạt"),
    configuration: repeating,
    evidence: [],
    status: "triggered",
    inApp: "delivered",
    telegram: sent,
  }
  const cancelled: AlertEvent = {
    ...base,
    id: "cancelled",
    time: "15:40:00 UTC",
    before: 96980,
    value: 97010,
    configuration:
      label("Earlier version", "Phiên bản trước") + " · " + repeating,
    telegram: {
      status: "cancelled",
      destination: personal,
      intervals,
      attempts: attempts.slice(0, 2),
      newerTime: base.time,
      reason: label(
        "Newer event delivered for this alert",
        "Đã gửi sự kiện mới hơn của cảnh báo này"
      ),
    },
  }
  const original: AlertEvent = {
    ...base,
    id: "original",
    time: "16:01 UTC",
    before: 96320,
    value: 98100,
    telegram: { status: "off" },
  }
  const suppressed: AlertEvent = {
    ...base,
    id: "suppressed",
    status: "suppressed",
    time: "14:36 UTC",
    configuration: label("Repeating · 5m cooldown", "Lặp lại · Nghỉ 5 phút"),
    reason: label("Cooldown · 4m remaining", "Thời gian nghỉ · Còn 4 phút"),
    inApp: "off",
    telegram: { status: "off" },
  }
  function candle(
    id: string,
    time: string,
    threshold: number,
    value: number
  ): AlertEvent {
    return {
      ...base,
      id,
      alertId: id,
      time,
      name: label("BTC breakout", "BTC vượt ngưỡng"),
      rule:
        label(
          "5m candle closes AND (Greater than ",
          "Đóng nến 5m VÀ (Lớn hơn "
        ) +
        p(threshold) +
        ")",
      basis: label("5m candle close", "Giá đóng nến 5m"),
      before: threshold,
      value,
      evidence: [
        {
          title: label("Matched · 5m close ", "Khớp · Đóng nến 5m ") + p(value),
        },
        { title: label("Matched · Price ", "Khớp · Giá ") + p(value) },
      ],
      telegram: { status: "off" },
    }
  }
  const older: AlertEvent[] = [
    base,
    cancelled,
    suppressed,
    {
      ...base,
      id: "earlier",
      time: "14:35 UTC",
      before: 96940,
      value: 97005,
      configuration: suppressed.configuration,
    },
    {
      ...base,
      id: "resistance",
      alertId: "first",
      name: label("First resistance", "Kháng cự đầu tiên"),
      rule: label("Reaches from below", "Chạm từ dưới") + " · " + p(96000),
      time: "14:00 UTC",
      before: 95780,
      value: 96140,
      telegram: {
        status: "retrying",
        destination: personal,
        intervals,
        attempts: attempts.slice(0, 2),
        nextWaitSeconds: 15,
      },
    },
    {
      ...base,
      id: "cross",
      alertId: "cross",
      name: label("Support break", "Phá hỗ trợ"),
      time: "12:00 UTC",
      rule: label("Crosses below", "Cắt xuống") + " · " + p(100),
      before: 101,
      value: 99,
      evidence: [
        {
          title:
            label(
              "Matched · Previous non-equal tick ",
              "Khớp · Giá trước khác ngưỡng "
            ) +
            p(101) +
            " → " +
            p(99),
        },
      ],
      telegram: {
        status: "failed",
        destination: personal,
        intervals,
        attempts,
        reason: label("Retry limit reached", "Hết lượt thử lại"),
      },
    },
    candle("close", "10:05 UTC", 100, 101),
    {
      ...base,
      id: "eth",
      alertId: "eth",
      asset: "ETH/USDT",
      time: "09:05 UTC",
      name: "ETH",
      rule: label("Greater than ", "Lớn hơn ") + p(3000),
      before: 2999,
      value: 3100,
    },
    {
      ...base,
      id: "spy",
      alertId: "spy",
      asset: workspace === "Crypto Desk" ? "SOL/USDT" : "SPY",
      source: workspace === "Crypto Desk" ? base.source : "NYSE Arca",
      time: "09:00 UTC",
      name: label("Daily high", "Đỉnh trong ngày"),
      rule: label("Greater than ", "Lớn hơn ") + p(150),
      before: 149,
      value: 151,
    },
  ]
  const target: HistoryTarget | undefined = (
    {
      "history-event-time": {
        eventId: "candle",
        highlight: false,
        asset: "chart",
      },
      "history-retries": {
        eventId: cancelled.id,
        highlight: false,
        asset: "chart",
      },
      "history-edited": { eventId: original.id },
      "history-deleted": { eventId: original.id },
      "history-unavailable": { eventId: "removed" },
      "history-suppressed": { eventId: suppressed.id, status: "suppressed" },
    } as Record<string, HistoryTarget>
  )[scenario]

  const state: HistoryState =
    scenario === "history-loading"
      ? "loading"
      : scenario === "history-error"
        ? "error"
        : "ready"
  const missed = scenario.startsWith("missed")
  const batch = [original, base, cancelled, suppressed, ...older.slice(-2)]
  const received = new Set<string>()
  if (scenario === "missed-other-device") received.add(original.id)
  if (scenario === "missed-return")
    for (const event of missedEvents(batch, workspace, received))
      received.add(event.id)
  const notices = missed
    ? missedEvents(
        scenario === "missed-empty" ? [suppressed] : batch,
        workspace,
        received
      )
    : scenario === "toast-group"
      ? batch
      : scenario.includes("toast")
        ? [original]
        : []
  const events =
    scenario === "history-empty"
      ? []
      : scenario === "history-event-time"
        ? [candle("candle", "16:05 UTC", 97000, 97100), ...older]
        : missed ||
            (scenario.includes("toast") && scenario !== "toast-unavailable") ||
            target?.eventId === original.id
          ? [original, ...older]
          : older
  return {
    events,
    notices,
    missed,
    target,
    state,
    route: { enabled: true, destination: personal },
  }
}
