# SIGN-789: So sánh Notes editor

## Candidate và nguồn

Các render dưới đây dùng runtime candidate [`a9bb7b3f65c375b7694923992177a8f9c510ebe9`](https://github.com/signapse-group/signapse-ui/commit/a9bb7b3f65c375b7694923992177a8f9c510ebe9) trong [PR #278](https://github.com/signapse-group/signapse-ui/pull/278). Nguồn thiết kế SIGN-40: [desktop, attachment 10428](https://signapse-group.atlassian.net/secure/attachment/10428/eh5uV.png) và [mobile, attachment 10430](https://signapse-group.atlassian.net/secure/attachment/10430/ev1pX.png). Responsive Contract: [DESIGN.md](https://github.com/signapse-group/signapse-planing/blob/main/ui-design/references/DESIGN.md#responsive-contract).

## Cách render

- Dùng `/opt/apps/symphony/runtime/render-fe-fixture` với HTML tự chứa, Chromium, dark theme, tiếng Anh, device scale 1 và zoom 100%.
- Bundle có `PersonalNotesQuickSheet`, `PlateEditor`, ảnh note, UI wrappers và Tailwind từ source candidate. Chỉ Clerk/API actions được thay bằng fixture cục bộ với hai note tổng hợp; không truy cập API dev hay dùng credential.
- State sạch: mở note “Account research”; Save bị vô hiệu hóa.
- State lỗi ảnh: dán một PNG tổng hợp 640×360, rồi fixture trả lỗi upload với `imageIndex: 0`. Không ghi dữ liệu hoặc gọi producer API.
- Viewports: Wide 1520×1024 và Mobile 390×844.

## Đối chiếu

- Wide giữ danh sách bên trái editor, vùng soạn thảo chính và Save ở góc dưới bên phải.
- Mobile xếp danh sách trên editor; toolbar gói lại thành hai hàng, giữ các thao tác văn bản/định dạng chính, equation/media trong Insert và Save phía dưới bên phải. Không thấy tràn ngang trang trong hai capture.
- Khi upload lỗi, đúng ảnh mới được đánh dấu và có Retry save/Remove image. Trên mobile, thông báo và nút thao tác xếp riêng để nội dung không bị ép thành cột hẹp.
- Capture là fixture ngoại tuyến, không chứng minh lưu/readback, CORS, quyền Clerk hoặc behavior trên Preview/dev. QA kiểm tra 360px, zoom thực 200%, keyboard/focus, ảnh 5 MiB và hai ảnh 3 MiB bằng phiên Clerk thật.

## Render

### Wide — 1520×1024 — sạch

![Notes editor, wide clean state](notes-clean-wide-1520x1024.png)

### Mobile — 390×844 — sạch

![Notes editor, mobile clean state](notes-clean-mobile-390x844.png)

### Wide — 1520×1024 — upload ảnh lỗi

![Notes editor, wide image upload failure](notes-upload-failure-wide-1520x1024.png)

### Mobile — 390×844 — upload ảnh lỗi

![Notes editor, mobile image upload failure](notes-upload-failure-mobile-390x844.png)
