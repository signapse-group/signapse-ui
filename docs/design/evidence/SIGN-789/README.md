# SIGN-789: So sánh Notes editor

## Candidate và nguồn

Render được tạo từ code candidate `ce9158fa` của PR [#278](https://github.com/signapse-group/signapse-ui/pull/278). Các sửa đổi tiếp theo đổi đường gửi API, giữ dấu ảnh lỗi qua chỉnh sửa và khôi phục focus khi retry lỗi; không đổi bố cục hay trạng thái sạch trong hai capture. Nguồn thiết kế SIGN-40: [desktop, attachment 10428](https://signapse-group.atlassian.net/secure/attachment/10428/eh5uV.png) và [mobile, attachment 10430](https://signapse-group.atlassian.net/secure/attachment/10430/ev1pX.png).

## Cách render

- Local Next.js ở P0 fixture mode; dữ liệu tổng hợp, không gọi API dev và không lưu ghi chú thật.
- Locale tiếng Việt, theme tối, Chromium, device scale 1, zoom 100%.
- State: mở Notes, chọn ghi chú fixture “Morning brief”, editor sạch nên Save bị vô hiệu hóa.
- Viewport: Wide 1520×1024 với sidebar mở; Mobile 390×844.

## Kết quả đối chiếu

- Wide: list ở cạnh editor, nội dung chiếm vùng chính và Save nằm góc dưới bên phải như khung thiết kế.
- Mobile: list ở trên editor, Save nằm góc dưới bên phải. Không có overflow ngang ngoài viewport: document/sheet/editor lần lượt rộng 390/389/389 CSS px ở viewport 390px; tại 1520px, document/sheet/editor rộng 1520/1151/863px.
- So với cả hai PNG nguồn, quan hệ list/editor, vùng nội dung và vị trí Save giữ đúng trên desktop/mobile. Capture chỉ biểu diễn state sạch, không có media hoặc lỗi upload.
- Toolbar mobile hiện wrap thành bốn hàng, trong khi PNG nguồn thể hiện hai hàng. Đây là khác biệt quan sát được trong editor hiện tại; giao QA xác nhận mật độ toolbar/khả năng thao tác trên browser.
- Fixture chỉ có văn bản, nên ảnh/media đã lưu và panel lỗi ảnh không xuất hiện trong render. Component/API tests kiểm tra mapping `imageIndex`, giữ đúng ảnh qua thay đổi văn bản, retry/gỡ và focus sau retry lỗi; QA kiểm tra trực quan panel lỗi cùng upload/readback trên dev.
- Chưa kiểm tra viewport 360px, zoom thực 200%, keyboard/focus trên browser hoặc lưu trên dev. QA xác minh các mục này trong phiên Clerk thật.

## Render

### Wide — 1520×1024

![Notes editor, wide viewport](notes-wide-dark.png)

### Mobile — 390×844

![Notes editor, mobile viewport](notes-mobile-dark.png)
