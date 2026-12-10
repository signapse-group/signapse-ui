# Kiểm toán ngữ cảnh agent của Signapse UI

## Ablation ngày 10/12/2026

| Điều kiện | Hội thoại, lượt 1–3 | Biểu đồ, lượt 1–3 | Trung vị /10 | Input token trung vị |
| --- | --- | --- | ---: | ---: |
| A · Đầy đủ | 4, 8, 7 | 10, 9, 10 | 8,5 | 828.859,5 |
| B · Theo miền | 7, 7, 7 | 10, 7, 10 | 7,0 | 483.611 |
| C · Chỉ root | 7, 4, 7 | 10, 10, 9 | 8,0 | 420.655,5 |

**Chọn C theo quy tắc +2 đã đăng ký.** A hơn C 0,5 điểm và hơn B 1,5. B thấp hơn C 1 điểm. Trung vị trên từng đề đều là 7 cho hội thoại và 10 cho biểu đồ. Đây là quyết định cho hai bài sửa lỗi. PR gỡ thêm 63 tệp hỗ trợ còn sót của các skill đã bỏ, giữ ba skill được gọi từ workflow.

Cả 9 bài hội thoại trượt probe preview dùng mã lỗi tùy ý. Cả 6 bài biểu đồ của A và C qua probe xóa cục bộ, B qua 2/3. Hai đối chứng đã sửa qua toàn bộ probe. Đối chứng chưa sửa trượt đúng hai probe lỗi hội thoại và probe xóa cục bộ ở biểu đồ. Bộ test hồi quy hiện có bao phủ hai hành vi này.

15 phiên hoàn thành, A/hội thoại 1 và C/hội thoại 2 gặp giới hạn dịch vụ sau lệnh đầu tiên, B/hội thoại 3 hết thời gian. Cả ba được chấm trên bài làm đã nộp theo đăng ký trước. 16 lần thử hạ tầng trước khi chạy lệnh được lưu riêng và chạy lại. 16 phiên gặp ít nhất một lỗi lệnh cục bộ thuộc nhóm mà harness theo dõi. Probe chấm điểm chạy từ CLI Vitest của cùng bộ dependency, bên ngoài sandbox worker. Input token là tổng lượt nhập của phiên, gồm token cache. Hai phiên bị gián đoạn dùng bộ đếm cuối có trong transcript.

Trong 406 tệp văn bản, 10 tệp có bằng chứng đã đọc và 396 tệp chưa thấy mở. Hai skill được đọc là `diagnosing-bugs` và `tdd`. A nhận 28 mô tả skill tự nạp mỗi phiên. B và C nhận 0. Kiểm tra transcript của cả 18 phiên thấy đúng root, không có skill từ máy hoặc dấu vết đọc lời giải/checkout khác trong các lệnh đã ghi. Judge dùng 18 phiên riêng và không gọi công cụ.

## Phạm vi và phương pháp

Hai đề lấy từ các lỗi đã sửa trong repo. Đề hội thoại kiểm tra fallback bản địa hóa, nội dung trả lời dở, trạng thái lỗi trùng và retry/stop. Đề biểu đồ kiểm tra xóa overlay từ tab khởi tạo và tab nhận đồng bộ, thứ tự revision và chỉnh sửa chưa lưu. Mỗi cặp đề × điều kiện có ba checkout riêng, một commit gốc sạch, mã ứng dụng tại `86730b96` và cùng lint fixture. Bộ văn bản trước prune lấy từ `ed5232e6`. Phần mã chung của cả 18 checkout có cùng SHA-256 `192eb8b2fac80c2bafd5af5395db351ddbe6c5b6b4c6d716a2be4fdce4299fed`.

A có 406 tệp văn bản gồm skill, template, metadata YAML, rubric JSON và hướng dẫn CSV. B có root và bảy tài liệu miền. C có đúng root 429 byte, Git blob `a161fa9a1071095c0085a1bb677e2ae4bf89decd`, giống bản giao. Runner kiểm tra cả tệp bị Git ignore trước khi gắn dependency. Ảnh, bytecode và asset nhị phân được loại khỏi cả ba điều kiện. CLI dùng home riêng và cùng cấu hình sandbox. Báo cáo truy cập ghi riêng root tự nạp, metadata, nội dung đã đọc và tên đường dẫn xuất hiện trong lệnh hoặc đầu ra. “Chưa thấy mở” chỉ áp dụng cho hai đề và các lệnh quan sát được. [Danh sách từng tệp và phiên](access.json)

Worker `gpt-5.6-luna` nhận đề bằng tiếng Anh, cùng giới hạn thời gian. Runner chốt diff trước khi chèn probe. Bốn nhóm probe chiếm 8 điểm. Judge `gpt-6-astra` chấm độc lập 2 điểm về phạm vi và test hồi quy, chỉ nhận diff đã ẩn danh, manifest và trích đoạn bundle. Điểm từng nhóm và lý do của judge ở [scorecard](scorecard.json). [Đăng ký trước lần chạy](preregistration.md) · [Commit đăng ký](https://github.com/signapse-group/signapse-ui/commit/b61b5fb5f92a6080d26b668c16bf8974106efbc2)

## Kiểm kê và quyết định

[Inventory](inventory.jsonl) ghi 688 đường dẫn, số byte và blob Git tại [revision kiểm kê](https://github.com/signapse-group/signapse-ui/tree/ed5232e63e2834354f426dbb8b867723e47fcac2). Bao gồm nguồn, metadata, asset và evidence như SIGN-650/SIGN-781. Trường `disposition` cho biết file còn được giữ, sửa hay gỡ. Trường `destination` chỉ nguồn thay thế hoặc lý do cho nhóm thay đổi đã rà. Mỗi claim có dòng đầu, dòng cuối, thứ tự trong khối, nhóm, căn cứ và phương pháp phân loại. Parser phân tích Markdown, dòng dữ liệu CSV, rubric JSON và mô tả skill YAML. Code mẫu và asset có vai trò riêng. Nhãn `default` là phân loại sơ bộ, cần xem lại nếu dùng để quyết định chính sách. Tổng số gồm 26 claim lặp code, 562 ứng viên kiểm cơ học và 22.891 mục xếp vào nhóm judgment.

| Quy tắc được review | Quyết định và bằng chứng |
| --- | --- |
| Link nội bộ và locale khi render | ESLint bắt import trực tiếp `next/link` ở feature, literal/template có prefix `/vi` hoặc `/en` và lời gọi trực tiếp `toLocaleString()` trong UI. Fixture kiểm tra mã vi phạm và helper hợp lệ. [Lint](../../eslint.config.mjs) · [Architecture tests](../../scripts/check-architecture.test.mjs) |
| Permission của Topics và Dashboard/home | Producer dev `abbcf5bf` đã công bố quyền cho dashboard summary và từng metric. BE còn sở hữu việc công bố Topics khi feature cần tích hợp. [Operation, revision và nguồn producer](../../docs/api-consumer.md#topics-and-dashboard-permissions) |
| Chuẩn làm việc trực tiếp | Root dẫn mọi contribution tới chuẩn triển khai và verification, gồm docs, scripts và CI. [Root giao trong PR](../../AGENTS.md) · [Verification](../../CONTRIBUTING.md#verification) |
| Nguồn giữ theo trách nhiệm | Thiết kế sản phẩm, OpenAPI, ADR và evidence có owner riêng. Workflow đang chạy gọi ba skill Survey, Implement, Review. Các pha Symphony, thiết kế layout mới và tích hợp API mới nằm ngoài hai đề. [Workflow](../../WORKFLOW.md) |
| Lỗi lặp lại | Test hội thoại kiểm tra token backend tùy ý và nội dung thật trong câu trả lời dở. Test chart kiểm tra clear ở tab nguồn và tab nhận. [Hội thoại](../../tests/core/history-state.test.ts) · [Biểu đồ](../../tests/components/market-chart-canvas-live-drawings.component.test.tsx) |

[Đợt audit ngày 07/12](https://github.com/signapse-group/signapse-ui/blob/5e1d6a1da88dcd2605c06277f4119884e5107337/artifacts/agent-context-audit/README.md) còn nguyên trong lịch sử Git. Đợt đó dùng C 207 byte và vẫn còn tài nguyên skill trong checkout.

## Tái lập

Trên Windows, cài dependency bằng `pnpm install --frozen-lockfile`. Đặt `SIGNAPSE_EVAL_DIR` tới thư mục thí nghiệm mới và `SIGNAPSE_EVAL_CODEX_HOME` tới một CLI home đã đăng nhập, không chứa hướng dẫn người dùng. Đặt `SIGNAPSE_EVAL_CODEX_JS` nếu dùng đường dẫn CLI riêng. Cần có lịch sử Git chứa các revision trong đăng ký. Raw transcript, bản vá đã lọc, bundle và log probe nằm ngoài repository trong thư mục chạy hoặc CLI home.

```powershell
node scripts/audit-agent-context.mjs
node scripts/agent-context-eval/run.mjs prepare
node scripts/agent-context-eval/run.mjs implement
node scripts/agent-context-eval/run.mjs retry
node scripts/agent-context-eval/grade.mjs controls
node scripts/agent-context-eval/grade.mjs judge
node scripts/agent-context-eval/audit.mjs
node scripts/agent-context-eval/report.mjs
```
