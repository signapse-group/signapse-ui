# SIGN-789: So sánh Notes editor

## Candidate và nguồn

Render lấy UI từ code candidate [`a07464966f42f5362ac8fcd8fdc660c76b34c8ec` — merge of current `origin/dev`](https://github.com/signapse-group/signapse-ui/commit/a07464966f42f5362ac8fcd8fdc660c76b34c8ec), trước commit chỉ bổ sung evidence này. PR đích `dev`: [PR #278](https://github.com/signapse-group/signapse-ui/pull/278). Nguồn thiết kế SIGN-40: [desktop, attachment 10428](https://signapse-group.atlassian.net/secure/attachment/10428/eh5uV.png) và [mobile, attachment 10430](https://signapse-group.atlassian.net/secure/attachment/10430/ev1pX.png). Áp dụng [Responsive Contract](https://github.com/signapse-group/signapse-planing/blob/main/ui-design/references/DESIGN.md#responsive-contract).

Các ảnh render vẫn dùng được cho follow-up hiện tại: thay đổi 409 chỉ giữ nháp và khóa editor; `demo` trở về gutter dùng chung của `origin/dev`, còn Notes tiếp tục đặt gutter riêng qua `editorClassName`. Vì vậy vị trí nội dung Notes trong render không đổi; Blog không còn bị ảnh hưởng.

## Cách render

- Dùng `/opt/apps/symphony/runtime/render-fe-fixture` trong Chromium Headless với dark theme, tiếng Anh, device scale 1 và zoom 100%.
- HTML tự chứa bundle trực tiếp `PersonalNotesQuickSheet`, `PlateEditor`, editor kit, image element, UI wrappers, CSS/Tailwind và Geist/Geist Mono. Clerk và các action Notes được thay bằng fixture ngoại tuyến; nền dashboard mờ chỉ cung cấp ngữ cảnh.
- State sạch mở ghi chú tổng hợp “Gold market notes” và một ghi chú khác; Save bị vô hiệu hóa.
- State lỗi dán một PNG tổng hợp 640×360. Update fixture trả về lỗi upload `imageIndex: 0`, hiển thị recovery action trên ảnh đó. Không gọi API, dùng credential hoặc ghi dữ liệu.
- OpenAPI dev `https://dev-api.signapse.cloud/v3/api-docs` được fetch lúc 2026-12-15 14:29 UTC, revision `2c5abb2c62931dc75617436124c9960e38a8509c`. `PUT /me/notes/{id}` là multipart, yêu cầu `personal-note:update`; request không có title; lỗi 502 có thể trả `imageIndex` theo thứ tự part `images` mới.
- BE PR #329 và Jira handoff comment 12567 ghi nhận revision đã deploy trước đó: `5c28d2d2280ddeda35e41276551b4106f2d6f196`.
- Lần fetch OpenAPI dev hiện tại trước handoff lúc 2026-12-15 15:54 UTC xác định producer `x-build-revision` là `68b93785836e2afdefafbc24299f42cbd898f616`. Contract live của `PUT /me/notes/{id}` vẫn khớp: JSON `request` không có title, `images` lặp lại, giới hạn 5 MiB cho JSON/ảnh, 25 triệu điểm ảnh mỗi ảnh, 409 cho version chưa hỗ trợ và `imageIndex` trong 502.

## Đối chiếu

- Wide 1520×1024 giữ danh sách bên trái editor, hai hàng toolbar và Save ở góc dưới bên phải.
- Mobile 390×844 xếp danh sách phía trên editor; toolbar gói thành hai hàng, nội dung cuộn trong editor và Save vẫn ở góc dưới bên phải. Không thấy tràn ngang trang trong các capture.
- Lỗi upload đánh dấu đúng ảnh mới, nêu lỗi và cung cấp Retry save/Remove image. Trên mobile, thông báo và các thao tác xuống dòng trong bề mặt lỗi.
- Fixture xác nhận bố cục component trong trạng thái tổng hợp; không xác nhận CORS, Clerk, quyền, upload 5 MiB hoặc persistence. QA kiểm tra 360px, zoom thật 200%, keyboard/focus, overflow, upload một ảnh 5 MiB và hai ảnh 3 MiB, rồi đọc lại bản lưu trên dev bằng phiên Clerk thật.

## Render

### Wide — 1520×1024 — sạch

![Notes editor, wide clean state](notes-clean-wide-1520x1024.png)

### Mobile — 390×844 — sạch

![Notes editor, mobile clean state](notes-clean-mobile-390x844.png)

### Wide — 1520×1024 — lỗi upload ảnh

![Notes editor, wide image upload failure](notes-upload-failure-wide-1520x1024.png)

### Mobile — 390×844 — lỗi upload ảnh

![Notes editor, mobile image upload failure](notes-upload-failure-mobile-390x844.png)
