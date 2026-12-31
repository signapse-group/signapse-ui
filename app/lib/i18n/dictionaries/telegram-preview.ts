export const telegramPreviewVi = {
  asset: "Tài sản mẫu",
  sample: "Dữ liệu mẫu",
  scenario: "Tình huống mẫu",
  scenarios: {
    FULL: "Đầy đủ dữ liệu",
    BUY: "Nhận định mua (BUY)",
    SELL: "Nhận định bán (SELL)",
    WAIT: "Nhận định chờ (WAIT)",
    NO_EVENT: "Không có sự kiện kinh tế phù hợp",
    NO_SIGNAL: "Không có tín hiệu Scalping",
    MISSING_TECHNICAL: "Thiếu dữ liệu kỹ thuật",
  },
  loading: "Đang tải dữ liệu mẫu…",
  error: "Không tải được dữ liệu mẫu.",
  denied: "Bạn không có quyền xem trước template này.",
  skipped:
    "Lần đăng này sẽ được bỏ qua vì bài không còn dữ liệu thị trường hoặc nội dung AI hợp lệ để hiển thị. Lịch vẫn chạy ở khung giờ tiếp theo.",
  failed:
    "Không tạo được bài cho tình huống này. Hệ thống sẽ không gửi ảnh hoặc văn bản.",
}

export const telegramPreviewEn: typeof telegramPreviewVi = {
  asset: "Sample asset",
  sample: "Sample data",
  scenario: "Sample scenario",
  scenarios: {
    FULL: "Full data",
    BUY: "Buy stance (BUY)",
    SELL: "Sell stance (SELL)",
    WAIT: "Wait stance (WAIT)",
    NO_EVENT: "No matching economic event",
    NO_SIGNAL: "No scalping signal",
    MISSING_TECHNICAL: "Missing technical data",
  },
  loading: "Loading sample data…",
  error: "Could not load sample data.",
  denied: "You do not have permission to preview this template.",
  skipped:
    "This post would be skipped because no market data or valid AI content remains visible. The schedule would run again at its next time slot.",
  failed:
    "The post could not be generated for this scenario. No image or text would be sent.",
}
