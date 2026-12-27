import type { AppLocale } from "@/app/lib/i18n/config"
import { priceText } from "../conditions/model"

export type HistoryTarget = {
  eventId?: string
  eventIds?: readonly string[]
  asset?: string
  status?: "suppressed" | "triggered"
  highlight?: boolean
}
export type HistoryState = "loading" | "ready" | "error"
export type Delivery = {
  status: "sent" | "retrying" | "failed" | "cancelled" | "off" | "pending"
  destination?: string
  reason?: string
  newerTime?: string
  attempts?: readonly {
    elapsedSeconds: number
    error?: string
    timestamp?: string
    duration?: string
  }[]
  queued?: string
  intervals?: readonly number[]
  nextWaitSeconds?: number
}

// A history row is an immutable, localized snapshot. No lookup against the current rule.
export type AlertEvent = Readonly<{
  id: string
  alertId: string
  workspace: string
  asset: string
  source?: string
  name: string
  time: string
  rule: string
  configuration: string
  basis: string
  before?: number
  processedAt?: string
  value?: number
  headline?: string
  expression?: string
  evidence: readonly {
    title: string
    result?: string
    detail?: string
  }[]
  reason?: string
  status: "triggered" | "suppressed"
  inApp: "delivered" | "off" | "pending" | "suppressed"
  telegram: Delivery
}>

export type HistoryContext = {
  lang: AppLocale
  workspace: string
  /** Caller supplies events of the authenticated owner only, newest first. */
  events: readonly AlertEvent[]
}

export function price(value: number, lang: AppLocale) {
  return priceText(value, lang)
}

export function eventPrices(event: AlertEvent, lang: AppLocale) {
  if (event.value === undefined) return event.headline
  return (
    (event.before === undefined ? "" : price(event.before, lang) + " → ") +
    price(event.value, lang)
  )
}

export const historyCopy = {
  en: {
    occurred: "Occurred at",
    detected: "Detected at",
    scheduled: "Scheduled",
    firstActual: "First result",
    actual: "Actual",
    forecast: "Forecast",
    previousResult: "Previous",
    starts: "Starts at",
    ends: "Ends at",
    triggeredAt: "Triggered at",
    suppressedAt: "Suppressed at",
    noNotification: "No notifications sent",
    marketEvent: "Market Event",
    calendar: "Economic Calendar",
    transition: "State changed from false to true",
    NO_COVERAGE: "No data coverage",
    INCOMPLETE: "Incomplete data",
    STALE: "Stale data",
    HIGH: "High",
    MEDIUM: "Medium",
    LOW: "Low",
    noMatch: "No matching entries",
    deliveryError: "Could not load Telegram delivery history.",
    queue: "Time to first send",
    duration: "Response time",
    UNCONFIRMED: "Delivery unconfirmed",
    RATE_LIMITED: "Rate limited",
    ACCESS_LOST: "Send permission lost",
    REJECTED: "Message rejected",
    UNAVAILABLE: "Destination unavailable",
    DESTINATION_CHANGED: "Destination changed",
    ROUTE_OFF: "Route turned off",
    ALERT_DELETED: "Alert deleted",
    OPTED_OUT: "Telegram disabled for this alert",
    CONDITION_CHANGED: "Conditions changed",
    NEWER_SENT: "Newer event delivered for this alert",
    ACCESS_CHANGED: "Access changed",
    QUOTE_UNAVAILABLE: "Quote unavailable",
    EXPECTED_END: "Waiting for interval end",
    CLOSE_UNAVAILABLE: "Missing close",
    INVALID_PRICE: "Invalid price",
    pending: "Pending",
    permission: "You no longer have access to these alerts.",
    next: "Next page",
    previous: "Previous page",
    matched: "Matched",
    FALSE: "Not matched",
    TRUE: "Matched",
    UNKNOWN: "Missing data",
    tick: "Triggering tick",
    candle: "Candle close",
    decision: "Evaluated",
    remaining: "remaining",
    loadingNotifications: "Could not sync alerts. Retrying…",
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
    occurred: "Xảy ra lúc",
    detected: "Phát hiện lúc",
    scheduled: "Dự kiến",
    firstActual: "Nhận kết quả lần đầu",
    actual: "Thực tế",
    forecast: "Dự báo",
    previousResult: "Kỳ trước",
    starts: "Bắt đầu lúc",
    ends: "Kết thúc lúc",
    triggeredAt: "Kích hoạt lúc",
    suppressedAt: "Bị chặn lúc",
    noNotification: "Không gửi thông báo",
    marketEvent: "Sự kiện thị trường",
    calendar: "Lịch kinh tế",
    transition: "Trạng thái chuyển từ sai sang đúng",
    NO_COVERAGE: "Không có dữ liệu trong khoảng này",
    INCOMPLETE: "Dữ liệu chưa đầy đủ",
    STALE: "Dữ liệu đã cũ",
    HIGH: "Cao",
    MEDIUM: "Trung bình",
    LOW: "Thấp",
    noMatch: "Không có sự kiện phù hợp",
    deliveryError: "Không tải được lịch sử gửi Telegram.",
    queue: "Chờ gửi lần đầu",
    duration: "Thời gian phản hồi",
    UNCONFIRMED: "Chưa xác nhận gửi thành công",
    RATE_LIMITED: "Vượt giới hạn tốc độ",
    ACCESS_LOST: "Đã mất quyền gửi",
    REJECTED: "Tin nhắn bị từ chối",
    UNAVAILABLE: "Đích gửi không khả dụng",
    DESTINATION_CHANGED: "Đã đổi đích gửi",
    ROUTE_OFF: "Đã tắt tuyến gửi",
    ALERT_DELETED: "Đã xóa cảnh báo",
    OPTED_OUT: "Đã tắt Telegram cho cảnh báo",
    CONDITION_CHANGED: "Đã đổi điều kiện",
    NEWER_SENT: "Đã gửi sự kiện mới hơn của cảnh báo này",
    ACCESS_CHANGED: "Quyền truy cập đã thay đổi",
    QUOTE_UNAVAILABLE: "Thiếu giá",
    EXPECTED_END: "Chờ hết khoảng thời gian",
    CLOSE_UNAVAILABLE: "Thiếu giá đóng nến",
    INVALID_PRICE: "Giá không hợp lệ",
    pending: "Đang chờ",
    permission: "Bạn không còn quyền xem các cảnh báo này.",
    next: "Trang sau",
    previous: "Trang trước",
    matched: "Thỏa điều kiện",
    FALSE: "Không thỏa",
    TRUE: "Thỏa điều kiện",
    UNKNOWN: "Thiếu dữ liệu",
    tick: "Tick kích hoạt",
    candle: "Đóng nến",
    decision: "Đã đánh giá",
    remaining: "còn lại",
    loadingNotifications: "Không đồng bộ được cảnh báo. Đang thử lại…",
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
