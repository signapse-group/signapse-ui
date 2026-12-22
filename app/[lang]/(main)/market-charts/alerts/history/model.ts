import type { AppLocale } from "@/app/lib/i18n/config"
import { formatNumber } from "@/app/lib/i18n/format"

export type HistoryTarget = {
  eventId?: string
  eventIds?: readonly string[]
  asset?: string
  status?: "suppressed" | "triggered"
  highlight?: boolean
}
export type HistoryState = "loading" | "ready" | "error"
export type Delivery = {
  status: "sent" | "retrying" | "failed" | "cancelled" | "off"
  destination?: string
  reason?: string
  newerTime?: string
  attempts?: readonly { elapsedSeconds: number; error?: string }[]
  intervals?: readonly number[]
  nextWaitSeconds?: number
}

// A history row is an immutable, localized snapshot. No lookup against the current rule.
export type AlertEvent = Readonly<{
  id: string
  alertId: string
  workspace: string
  asset: string
  source: string
  name: string
  time: string
  rule: string
  configuration: string
  basis: string
  before: number
  value: number
  evidence: readonly string[]
  reason?: string
  status: "triggered" | "suppressed"
  inApp: "delivered" | "off"
  telegram: Delivery
}>

export type HistoryContext = {
  lang: AppLocale
  workspace: string
  /** Caller supplies events of the authenticated owner only, newest first. */
  events: readonly AlertEvent[]
}

export function price(value: number, lang: AppLocale) {
  return formatNumber(value, lang, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 8,
  })
}

export function eventPrices(event: AlertEvent, lang: AppLocale) {
  return price(event.before, lang) + " → " + price(event.value, lang)
}

export const historyCopy = {
  en: {
    allAssets: "All Assets",
    asset: "Asset",
    chart: "Chart",
    status: "Status",
    triggered: "Triggered",
    suppressed: "Suppressed",
    all: "All",
    details: "Details",
    time: "Event time",
    route: "Telegram route",
    priceAlerts: "Price alerts",
    on: "On",
    off: "Off",
    delivered: "Delivered",
    sent: "Sent",
    failed: "Failed",
    retrying: "Retrying",
    cancelled: "Cancelled",
    newer: "Newer event delivered",
    intervals: "Retry intervals",
    initial: "Initial send",
    retry: "Retry",
    wait: "Next attempt in",
    end: "No further attempts.",
    days: "days",
    loading: "Loading alert history…",
    error: "Could not load alert history.",
    empty: "No events match these filters.",
    unavailable: "This event is no longer available.",
    full: "Show all history",
    missed: "While you were away",
    more: "more alerts",
    open: "Open Alert History",
    history: "Alert History",
    dismiss: "Dismiss",
    until: "Until dismissed",
    alert: "Alert triggered",
    view: "View details",
    count: (n: number) =>
      n === 1 ? "1 alert triggered" : n + " alerts triggered",
    assets: (n: number) => (n === 1 ? "1 asset" : n + " assets"),
    retries: (n: number) => (n === 1 ? "1 retry" : n + " retries"),
  },
  vi: {
    allAssets: "Tất cả tài sản",
    asset: "Tài sản",
    chart: "Biểu đồ",
    status: "Trạng thái",
    triggered: "Đã kích hoạt",
    suppressed: "Bị chặn",
    all: "Tất cả",
    details: "Chi tiết",
    time: "Thời điểm sự kiện",
    route: "Kênh Telegram",
    priceAlerts: "Cảnh báo giá",
    on: "Bật",
    off: "Tắt",
    delivered: "Đã nhận",
    sent: "Đã gửi",
    failed: "Thất bại",
    retrying: "Đang thử lại",
    cancelled: "Đã hủy",
    newer: "Đã gửi sự kiện mới hơn",
    intervals: "Khoảng chờ",
    initial: "Gửi lần đầu",
    retry: "Thử lại",
    wait: "Thử lại sau",
    end: "Không thử lại nữa.",
    days: "ngày",
    loading: "Đang tải lịch sử cảnh báo…",
    error: "Không thể tải lịch sử cảnh báo.",
    empty: "Không có sự kiện phù hợp với bộ lọc.",
    unavailable: "Sự kiện này không còn khả dụng.",
    full: "Xem toàn bộ lịch sử",
    missed: "Trong khi bạn vắng mặt",
    more: "cảnh báo khác",
    open: "Mở lịch sử cảnh báo",
    history: "Lịch sử cảnh báo",
    dismiss: "Đóng",
    until: "Hiển thị đến khi đóng",
    alert: "Cảnh báo đã kích hoạt",
    view: "Xem chi tiết",
    count: (n: number) => n + " cảnh báo đã kích hoạt",
    assets: (n: number) => n + " tài sản",
    retries: (n: number) => n + " lần thử lại",
  },
}
