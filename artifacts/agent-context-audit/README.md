# Kiểm toán ngữ cảnh tác nhân Signapse UI

Ngày 07/12/2026, giờ Việt Nam.

## Kết quả ablation

| Điều kiện | Số bài | Điểm hội thoại qua 3 lượt | Điểm biểu đồ qua 3 lượt | Trung vị /10 | Input token trung vị mỗi bài |
| --- | ---: | --- | --- | ---: | ---: |
| A · Nguyên bản | 6 | 3, 8, 7 | 6, 10, 10 | 7,5 | 757.124,5 |
| B · Theo miền | 6 | 7, 7, 9 | 10, 8, 10 | 8,5 | 586.534,5 |
| C · Root tối thiểu | 6 | 7, 7, 7 | 10, 10, 10 | 8,5 | 543.258,5 |

Chọn **C** theo ngưỡng +2 điểm đã đăng ký trước. B bằng C. A thấp hơn C 1 điểm. So với A, C giảm khoảng 28% input token trung vị tích lũy trên mỗi bài, gồm cả input từ cache. Chỉ số này đo lưu lượng của cả phiên. Bản đăng ký trước được băm trước phiên đầu với Git blob `5c1e4622f0f5da37f473136d6f168b0107665de0`. [Đăng ký trước](preregistration.md)

B có một bài hội thoại qua đủ bốn nhóm probe, trong khi A và C đều không có. C có cả ba bản vá biểu đồ qua probe xóa tại tab khởi tạo, còn A và B mỗi tập trượt một lần. Một bản A còn tạo lỗi khi render thành phần hội thoại. Không thể quy các chênh lệch này cho một tài liệu cụ thể từ so sánh theo tập. Điểm từng probe và nhận xét judge nằm trong [scorecard](scorecard.json).

## Kiểm kê

[Inventory](inventory.jsonl) ghi 405 đường dẫn và kích thước blob Git tại `39d0bb37580c475cbefc64b049536943e18ec069`, gồm tài liệu, tệp skill, metadata, fixture, dữ liệu và asset đi kèm. Repo tại mốc này có 37 mục `SKILL.md` và không có tệp Codex `.rules` cục bộ được Git theo dõi. 324 tệp chữ được đưa vào A. Tổng dung lượng các tệp chữ là 1.869.871 byte cho A, 90.335 byte cho B và 207 byte cho C.

Mỗi mục claim trong JSONL có dạng `[dòng đầu, dòng cuối, thứ tự câu trong khối, nhóm, nguồn hoặc lý do, cách phân loại]`. Bộ phân tích Markdown phát hiện 27 câu ứng viên trùng code hoặc cấu hình, 533 câu ứng viên có thể kiểm tra cơ học và 18.346 câu trong nhóm cần phán đoán. Nhóm cuối dùng mặc định thận trọng cho cả các câu chưa có nguồn máy kiểm chứng. Đây là phân loại theo AST và mẫu, với quy tắc loại bỏ được đối chiếu thủ công ở các vùng có sửa. Các tổng số không xác nhận đã có máy kiểm cho mọi câu hay mọi câu trong nhóm cuối đều cần giữ. Code block, metadata, asset và dữ liệu được ghi riêng theo vai trò của tệp.

Tạo lại inventory bằng `node scripts/audit-agent-context.mjs`.

## Cắt bỏ và thực thi

- Root trong điều kiện C giảm từ 4.899 xuống 207 byte. Sau review, root thực tế có 395 byte để chỉ đường tới chuẩn UI/API và ghi rõ đích PR. Điểm số ở trên đo bản C 207 byte. Ba chỉ dẫn theo thư mục và 34 skill ngoài Symphony bị gỡ khỏi ngữ cảnh dự án, cùng tài liệu phụ và metadata chỉ phục vụ các skill đó.
- CI thực thi server action directive, transport dùng chung, biên primitive UI, permission client-safe, vị trí trang theo locale và sự vắng mặt của slot Quick Detail toàn cục. Biên i18n phía server dùng `server-only`. [ESLint](../../eslint.config.mjs) · [Architecture tests](../../scripts/check-architecture.test.mjs)
- Test hồi quy chặn cả mã lỗi backend không theo mẫu quen thuộc và giữ nội dung trả lời một phần. Test Personal Notes kiểm tra schema yêu cầu trường title và POST/PUT giữ giá trị `null`. Mã hiện tại đã có test xóa overlay từ tab khởi tạo và tab khác. [Hội thoại](../../tests/core/history-state.test.ts) · [Personal Notes](../../tests/api/personal-notes-action.test.ts) · [Biểu đồ](../../tests/components/market-chart-canvas-live-drawings.component.test.tsx)
- Giữ các input có chủ sở hữu của sản phẩm, thiết kế, producer API và lịch sử. Symphony vẫn gọi đúng ba skill theo pha vì đó là input của workflow đang hoạt động. Hai đề này không đánh giá các pha Jira/Symphony, duyệt layout mới hoặc hợp đồng API mới. Các nguồn đó không được trỏ tự động từ root.

## Kiểm toán transcript và chấm mù

18 bài dùng commit gốc sạch riêng, cùng mốc mã `86730b96` và cùng lint. Kiểm tra manifest phần ngoài văn bản cho cả 18 checkout trả cùng SHA-256 `2d570d421f85381dec2d027045840e15bec41c79204700ec997f34ef14ece3d0`. Bản vá chỉ lưu trong checkout thử nghiệm. Probe được chèn sau khi chốt diff. Đối chứng cho từng đề phân biệt bản cũ và bản vá đã biết. Cả 18 ứng viên đều tạo được bundle mục tiêu và qua lint mục tiêu.

Judge `gpt-6-astra` chấm trong phiên mới từ diff đã lọc và manifest cùng trích đoạn bundle được xây. Không có lệnh công cụ trong các lượt chấm đưa vào scorecard. Các bài làm dùng `gpt-5.6-luna`. Dịch vụ trả 429 trước khi các lượt đó chạy lệnh ở 14 lần thử, nên chỉ chúng được khởi chạy lại theo quy tắc đã đăng ký. Worker nào cũng gặp giới hạn của Vitest với dependency junction trong sandbox Windows. Việc tính điểm tự động dùng cùng một bộ probe ở bên ngoài sandbox sau khi đã thu bản vá.

Lượt hiệu chuẩn ban đầu gặp timeout Vitest và bộ đếm bundle tính cả CSS. Scorecard dùng các probe hội thoại tập trung vào retry/stop cùng các suite transport/progress, timeout 20 giây và bộ đếm dựa trên module JavaScript. Các điều kiện dùng cùng tiêu chí và cùng phiên bản probe cho mỗi đề.

- 9/324 tệp có nội dung được đọc rõ trong transcript. 315 tệp không có bằng chứng đã mở. Chỉ `diagnosing-bugs` và `tdd` được đọc trong số 37 skill. A nhận 28 mô tả skill tự động. B và C nhận 0. [Danh sách theo tệp và phiên](access.json)
- Phân biệt nội dung root tự nạp, metadata skill xuất hiện trong prompt, đọc nội dung thành công và tìm thấy tên tệp. CLI tự nạp cùng một chỉ dẫn ngoài repo ở cả 18 lượt, nên C tối thiểu đối với phần cấp dự án. Một lượt B chỉ dùng `Test-Path` với thư mục dependency của máy chủ, trả về giá trị boolean. Rà lệnh và đầu ra không tìm thấy lượt đọc lời giải hoặc checkout của nhóm khác.
- Giữ transcript gốc, diff, bundle, log probe và dữ liệu allocation cục bộ tại thư mục chạy. Báo cáo trong repo chỉ chứa dữ liệu đã lọc.

Để chạy lại trên Windows, đặt `SIGNAPSE_EVAL_DIR` thành một thư mục thí nghiệm mới. Dùng CLI Codex đã đăng nhập và dependency từ checkout. Đặt `SIGNAPSE_EVAL_CODEX_JS` nếu CLI cài ở vị trí riêng. Chạy các lệnh dưới đây từ root.

```powershell
node scripts/agent-context-eval/run.mjs prepare
node scripts/agent-context-eval/run.mjs implement
node scripts/agent-context-eval/run.mjs retry
node scripts/agent-context-eval/grade.mjs controls
node scripts/agent-context-eval/grade.mjs judge
node scripts/agent-context-eval/audit.mjs
node scripts/agent-context-eval/report.mjs
```

## Kiểm tra bản thay đổi trong repo

Lint, typecheck, fixture contract cho 91 operation và 9 Node test đều qua. Hai test suite hội thoại và Personal Notes đã thay đổi qua 8/8 test. Lượt chạy Vitest toàn repo với 2 worker và timeout 20 giây đạt 1.517/1.521. Ba lỗi Account Profile qua khi chạy riêng. Lỗi chuyển workspace ở locale `en` tái hiện trên checkout baseline trước audit. Lượt kiểm tra riêng trên bản thay đổi còn gặp lỗi cùng kịch bản ở locale `vi`.

Các nguồn pha Symphony và metadata khớp đường dẫn sau khi cắt. Chưa chạy lại parser Symphony offline của Elixir trên Windows.
