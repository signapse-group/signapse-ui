export const telegramApplyVi = {
  apply: "Áp dụng",
  unsaved: "Hãy lưu bản nháp trước khi áp dụng.",
  checking: "Đang kiểm tra bản nháp và quyền cập nhật lịch…",
  applying: "Đang áp dụng template…",
  review: "Xác nhận áp dụng",
  impact:
    "Thay đổi ảnh hưởng đến {schedules} lịch trong {workspaces} không gian làm việc.",
  effect:
    "Chỉ bài tạo sau khi áp dụng mới dùng template mới. Bài đã tạo hoặc đang gửi lại giữ nguyên nội dung.",
  invalid:
    "Hãy sửa các lỗi trước khi áp dụng. Bản nháp của bạn vẫn được giữ lại.",
  errors: "Lỗi cần sửa",
  warnings: "Cảnh báo",
  denied:
    "Bạn không có quyền cập nhật toàn bộ lịch liên quan. Các lịch và template gốc vẫn giữ nguyên.",
  stale:
    "Bản nháp hoặc phạm vi lịch đã thay đổi. Hãy kiểm tra lại trước khi xác nhận.",
  failed:
    "Chưa xác nhận được kết quả. Hãy kiểm tra lại trạng thái template trước khi thử lại.",
  retry: "Kiểm tra lại",
  applied: "Đã áp dụng template",
  edit: "Tiếp tục chỉnh sửa",
  library: "Về thư viện",
  schedule: "Tạo lịch",
  near: "Bản xem trước đã gần giới hạn 4.000 ký tự.",
  over: "Bản xem trước vượt giới hạn 4.000 ký tự thêm {count} ký tự.",
}

export const telegramApplyEn: typeof telegramApplyVi = {
  apply: "Apply",
  unsaved: "Save the draft before applying it.",
  checking: "Checking your draft and schedule permissions…",
  applying: "Applying template…",
  review: "Confirm changes",
  impact: "Affected schedules: {schedules}. Workspaces: {workspaces}.",
  effect:
    "Only new posts will use the updated template. Existing posts and retries keep their original content.",
  invalid:
    "Fix the errors before applying this template. Your draft is still saved.",
  errors: "Errors to fix",
  warnings: "Warnings",
  denied:
    "You cannot update all affected schedules. The original template and schedules are unchanged.",
  stale:
    "The draft or affected schedules changed. Check again before confirming.",
  failed:
    "The result is unknown. Check the template status before trying again.",
  retry: "Check again",
  applied: "Template applied",
  edit: "Keep editing",
  library: "Back to library",
  schedule: "Create schedule",
  near: "The preview is close to the 4,000-character limit.",
  over: "The preview exceeds the 4,000-character limit by {count}.",
}
