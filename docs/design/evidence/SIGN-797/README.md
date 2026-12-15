# SIGN-797 — Menu đổi tiêu đề ghi chú

## Candidate và nguồn

- Candidate UI revision: [`ace4d6d2179ee66b72e595277dc1ebbeb0da0a37`](https://github.com/signapse-group/signapse-ui/commit/ace4d6d2179ee66b72e595277dc1ebbeb0da0a37).
- Thiết kế SIGN-40: [menu desktop — attachment 10429](https://signapse-group.atlassian.net/secure/attachment/10429/t9OZUI.png), [ghi chú mobile — attachment 10430](https://signapse-group.atlassian.net/secure/attachment/10430/ev1pX.png), và [Responsive Contract](https://github.com/signapse-group/signapse-planing/blob/main/ui-design/references/DESIGN.md#responsive-contract).
- OpenAPI dev được đọc trước tích hợp lúc **2026-12-15 16:52:21 UTC**, producer revision `94c6710115e47633477b267544d2a8981c558c39`. `PUT /me/notes/{id}/title` nhận `{ "title": string | null }`, trim và giới hạn 255 ký tự sau trim; nội dung phải hợp lệ. `PUT /me/notes/{id}` tiếp tục nhận multipart body mà không có title. Contract guard live cho hai operation chạy lúc **17:16:30 UTC** và đạt.

## Fixture và giới hạn

Render bằng `/opt/apps/symphony/runtime/render-fe-fixture`, Chromium Headless, dark theme, tiếng Anh, device scale 1 và zoom 100%. Fixture dùng component `PersonalNotesQuickSheet` cùng UI primitives, CSS/Tailwind và fonts được build từ candidate. Dữ liệu là một ghi chú tổng hợp có title `null` và hai đoạn body; Clerk và các API action được stub ngoại tuyến. Ảnh dashboard cũ từ SIGN-789 chỉ làm nền ngữ cảnh.

Do renderer nhận HTML tĩnh và không cung cấp browser input, harness đặt dropdown candidate ở trạng thái mở rồi gọi callback Rename của chính component để dựng dialog. Trigger, popup, menu item, dialog, form field và layout đều là component candidate. `PlateEditor` được thay bằng đoạn body tĩnh vì bundle đầy đủ kéo phụ thuộc Node không chạy được trong Chromium fixture; phần editor không phải vùng thay đổi của SIGN-797. Fixture không dùng credential, không gọi API và không xác nhận persistence hoặc hành vi của browser thật.

## Đối chiếu và QA handoff

- **Wide — 1520×1024:** title null hiện thành “Untitled note”; menu neo cạnh hàng có Rename/Delete; dialog nằm giữa viewport, có hướng dẫn, trường Title, Cancel và Save. Không thấy tràn ngang.
- **Mobile — 390×844:** danh sách ghi chú vẫn nằm trên nội dung; nút hành động có vùng chạm 44×44; menu neo cạnh hàng. Dialog vừa chiều rộng, Save và Cancel xếp dọc, không thấy tràn ngang.
- Fallback title là text trong nút chọn ghi chú; tên nút hành động cũng chứa fallback title để công nghệ hỗ trợ nhận diện. Component checks xác nhận confirm/cancel, focus, lỗi giữ draft và quyền cập nhật.
- QA Preview cần kiểm tra thêm 360px, zoom trình duyệt 200%, keyboard/touch và screen reader; xác nhận 403/409/503 giữ nguyên title/body đã lưu; thử rename/clear rồi lưu body, tải lại và đọc lại note. Fixture không thay thế các kiểm tra này.

## Render

### Wide — 1520×1024 — menu

![Menu ghi chú, wide](menu-wide-candidate-1520x1024.png)

### Mobile — 390×844 — menu

![Menu ghi chú, mobile](menu-mobile-candidate-390x844.png)

### Wide — 1520×1024 — dialog đổi tên

![Dialog đổi tên, wide](rename-wide-1520x1024.png)

### Mobile — 390×844 — dialog đổi tên

![Dialog đổi tên, mobile](rename-mobile-390x844.png)
