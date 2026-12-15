# SIGN-815 — Điều tra focus khi đóng Event từ HOT annotation

## Kết luận

Nút tiêu đề đã mở Event **không còn cùng DOM node khi panel đang mở**. Nút nằm trong phần detail của marker; khi `annotationDetailSuspended` bật, phần detail bị bỏ khỏi cây render. Sau khi đóng Event, một nút mới có thể được tìm lại bằng cùng khóa logic `${group.id}:${annotation.id}`.

Ở revision khảo sát `fedec96655c21cf6284cf9bf76c8297eadab2782`, Workbench thử trả focus trong effect sau khi `quickDetailEntity` về `null`: nếu group vẫn được chọn, effect đợi `requestAnimationFrame`, tìm nút hiển thị có khóa đã lưu, gọi `focus()` và kiểm tra `document.activeElement`. Nó thử tối đa 30 frame khi chưa focus được. Nếu group không còn khớp, code xóa return target và dừng trước khi thử focus. Nếu focus thành công ngay lần đầu nhưng một focus manager khác chuyển focus sau đó, effect đã xóa return target và không theo dõi tiếp.

Chưa đủ căn cứ kết luận nguyên nhân của các lần lỗi trong [Bug SIGN-556](https://signapse-group.atlassian.net/browse/SIGN-556). Bằng chứng Bug chỉ ghi trạng thái sau khi đóng; không ghi DOM identity, group/return target, thời điểm gọi `focus()`, hay chuỗi `focusin`/`activeElement`. Vì vậy đã xác nhận **trigger bị thay thế**, nhưng chưa phân biệt được không có lần focus thành công với focus thành công rồi bị chuyển đi.

Đối chiếu revision cũng phát hiện khác biệt cần lưu ý: Bug chạy trên UI `7167a669af6fe2c45148dac64f503fe3c39ef5b0`; ở revision đó, mở panel đặt selected group về `null`, drawer gọi `onBeforeClose` để chọn lại group đã lưu, và effect cũng thử chọn lại group nếu thấy lệch. Revision khảo sát `fedec966…` không còn hook `onBeforeClose`; nhánh lệch group xóa return target. Đây là một đường có thể làm mất focus ở mã hiện hành nếu selection lệch, nhưng không giải thích lần lỗi ở `7167…` khi chưa có trace selection. Không kết luận Bug đã sửa hoặc QA đã đạt.

## Phạm vi và nguồn

- Contract: [SIGN-123 AC-5, TC-09 và TC-12](https://signapse-group.atlassian.net/browse/SIGN-123); case version được duyệt theo SHA-256 `6c659ac8f499b51dda276c7f97e2d387492ef769ee7acb3ad76a129417b55d9c` ([SIGN-482 comments 10993 và 10995](https://signapse-group.atlassian.net/browse/SIGN-482)).
- Bug evidence: [SIGN-556](https://signapse-group.atlassian.net/browse/SIGN-556), UI revision `7167a669af6fe2c45148dac64f503fe3c39ef5b0`; API revision ghi trong Bug là `58be8fc4a182db35907beed67e472e8d2985ea47`.
- Revision khảo sát: `fedec96655c21cf6284cf9bf76c8297eadab2782` (`origin/dev` và `HEAD` khi kiểm tra). Mốc code được nêu trong Subtask `39bbcba5` đã phân giải thành `39bbcba521efce591354864df73f01450ba829e4` để so sánh.
- Luồng trong scope: HOT annotation title → shared Event quick detail trên Market Charts. Không sửa mã sản phẩm, thiết kế, API hay dữ liệu dùng chung; không chạy QA Retest.
- Không đưa tên Event/Article, title thật, actor/account, run UUID, cookie, token hay payload riêng vào báo cáo. Khóa trigger của từng record được lược thành dạng `<groupId>:<annotationId>`; chỉ giữ cấu trúc khóa cần thiết để đối chiếu.
- Không có thay đổi visual/layout nên không đưa ra nhận định thị giác. Pen Desktop MCP được ủy quyền không khả dụng trên server; không chạy Pen.

## Vòng đời trigger và focus

Ở revision khảo sát:

1. Title là native `<button>` khi người dùng có `event:read`; `data-quick-detail-trigger` mang `${group.id}:${annotation.id}`. Click và Enter trên button đi vào cùng `onClick` ([Workbench @ `fedec`](https://github.com/signapse-group/signapse-ui/blob/fedec96655c21cf6284cf9bf76c8297eadab2782/app/%5Blang%5D/%28main%29/market-charts/market-chart-workbench.tsx#L3416)).
2. Workbench lưu `{ groupId, triggerKey }` rồi đặt `quickDetailEntity`. `annotationDetailSuspended={!!quickDetailEntity}` đóng Popover/Drawer của marker và bỏ render phần detail chứa title button ([Workbench @ `fedec`](https://github.com/signapse-group/signapse-ui/blob/fedec96655c21cf6284cf9bf76c8297eadab2782/app/%5Blang%5D/%28main%29/market-charts/market-chart-workbench.tsx#L5591), [Canvas @ `fedec`](https://github.com/signapse-group/signapse-ui/blob/fedec96655c21cf6284cf9bf76c8297eadab2782/app/%5Blang%5D/%28main%29/market-charts/market-chart-canvas.tsx#L3233)). Test canvas xác nhận detail biến mất khi bật suspend và hiện lại khi tắt; test đó không so sánh `isSameNode` hay `activeElement`.
3. `LocalEntityQuickDetailDrawer` nhận `onClose` nhưng Market Charts không truyền `returnFocusRef`; `finalFocus` do drawer cung cấp là `false` ([drawer close/focus contract @ `fedec`](https://github.com/signapse-group/signapse-ui/blob/fedec96655c21cf6284cf9bf76c8297eadab2782/app/%5Blang%5D/%28main%29/local-entity-quick-detail-drawer.tsx#L388)). Vì vậy đường trả focus trong Market Charts là effect của Workbench.
4. Đóng panel gọi `setQuickDetailEntity(null)`. Sau render, effect kiểm tra selected group. Nếu khớp, frame kế tiếp tìm một trigger có cùng key, đang visible, gọi `focus()`, rồi đọc `document.activeElement`. Nếu group lệch, effect xóa return target và dừng; nếu không tìm được/focus được trigger thì thử tối đa 30 frame ([restore effect @ `fedec`](https://github.com/signapse-group/signapse-ui/blob/fedec96655c21cf6284cf9bf76c8297eadab2782/app/%5Blang%5D/%28main%29/market-charts/market-chart-workbench.tsx#L4494)).
5. Khi `document.activeElement` bằng trigger ngay sau `focus()`, ref bị xóa. Code không kiểm tra frame sau hoặc quan sát focus manager chuyển focus sau thời điểm đó.

So với UI revision trong Bug, trigger native và khóa logic vẫn cùng dạng, nhưng cách giữ group khác: revision `7167…` bỏ chọn group khi mở và khôi phục group trong `onBeforeClose`; revision `fedec…` giữ selected group khi mở, không truyền hook trước khi đóng, và bỏ target nếu group lệch ([restore effect @ `7167`](https://github.com/signapse-group/signapse-ui/blob/7167a669af6fe2c45148dac64f503fe3c39ef5b0/app/%5Blang%5D/%28main%29/market-charts/market-chart-workbench.tsx#L3349), [open/close handlers @ `7167`](https://github.com/signapse-group/signapse-ui/blob/7167a669af6fe2c45148dac64f503fe3c39ef5b0/app/%5Blang%5D/%28main%29/market-charts/market-chart-workbench.tsx#L4207)). Các đoạn focus này không đủ để suy ra trạng thái đã xảy ra trong run Bug.

Ở seam này, code trong mốc ban đầu `39bbcba521efce591354864df73f01450ba829e4` khớp với `fedec…`: mở Event lưu target nhưng không xóa selected group; nhánh group không khớp xóa target; không có `onBeforeClose` riêng. Bình luận Survey trên Subtask [comment 12480](https://signapse-group.atlassian.net/browse/SIGN-815?focusedCommentId=12480) nói logic focus không đổi giữa `7167…` và `fedec…`; diff trực tiếp ở trên sửa lại nhận định đó. Comment cũ được giữ nguyên làm lịch sử.

## Đối chiếu Bug và điều kiện kiểm tra

| Case / điều kiện                                                                                                   | Cách lặp lại theo case                                                 | Kết quả mong đợi                                                                             | Kết quả ghi trong Bug                                                                                                    | Bằng chứng hiện có và giới hạn                                                                                                                         |
| ------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| TC-09 — một marker, profile có `event:read` nhưng không có `news-article:read`; mở title bằng Enter rồi đóng Event | Dùng cùng HOT annotation; xác nhận Event quick detail mở; đóng panel   | Focus về đúng title trigger ban đầu; không có Article action khi profile thiếu quyền Article | Bug ghi không có active trigger và text của `activeElement` rỗng. Article API trả 403, không có canonical Article action | Chưa có trace cho DOM identity, selected group, return target hoặc thứ tự focus. Unit test hiện hành không chạy chu trình Workbench này.               |
| TC-12 — một marker, mở bằng pointer rồi đóng Event                                                                 | Dùng cùng HOT annotation; click title; đóng panel                      | Focus về đúng title trigger đã mở Event                                                      | Bug ghi không có active annotation trigger sau khi đóng                                                                  | Không có title/key readback hoặc focus timeline để biết focus chưa từng tới trigger hay bị chuyển đi sau đó.                                           |
| GROUP_B1/B2 — mở từ keyboard rồi đóng                                                                              | Chọn member title trong nhóm, mở và đóng Event                         | Focus về member title ban đầu; giữ chart context và fullscreen                               | Bug ghi focus về member trigger và fullscreen được giữ                                                                   | Không ghi title/key cụ thể hoặc readback trước/sau của asset, timeframe, range; không có chuỗi focus. Đây không phải đối chứng tương đương marker đơn. |
| Quyền Article trong Event                                                                                          | Dùng hai fixture `canReadNewsArticles=false/true` trong nội dung Event | Thiếu quyền: không hiện View article; có quyền: canonical News page action theo locale       | TC-09 là profile thiếu quyền và ghi không có Article action                                                              | Unit test riêng kiểm tra Article action theo quyền; không ghép hai profile với mở/đóng HOT marker hoặc kiểm focus.                                     |

AC-5 còn yêu cầu giữ asset, timeframe, range và fullscreen. Mã đóng trong Workbench chỉ đặt `quickDetailEntity` về `null`, không gọi setter đổi chart selection; đây là đọc mã, không phải readback runtime. Bug chỉ xác nhận fullscreen ở nhánh nhóm, nên chưa thể xác minh đầy đủ chart context cho cả marker đơn và nhóm.

## Kiểm tra cục bộ cô lập

Điều kiện: revision `fedec96655c21cf6284cf9bf76c8297eadab2782`, fixture cục bộ của Vitest, không dùng tài khoản hoặc API feature live. Hai lệnh được chạy lại trong workspace:

```sh
pnpm exec vitest run --reporter=verbose \
  tests/components/market-chart-canvas-live-drawings.component.test.tsx \
  tests/components/local-entity-quick-detail-drawer.component.test.tsx
# 2 files, 39 tests passed

pnpm exec vitest run --reporter=verbose \
  tests/components/event-quick-detail-content.component.test.tsx
# 1 file, 9 tests passed
```

Kết quả mong đợi của các fixture: marker detail có thể suspend/reopen; drawer Event/Article hiển thị đúng trạng thái; quyền Article quyết định có hiện canonical Article action. Kết quả thực tế: các test đều pass. Phạm vi của chúng **không** bao gồm Workbench thật từ marker title → click/Enter → drawer close → activeElement theo thời gian; canvas test không kiểm tra DOM node identity. Chúng không phân biệt được group mismatch, trigger xuất hiện muộn hay focus bị chuyển sau lần `focus()` đầu.

## Phạm vi ảnh hưởng và bước tiếp theo

Mã được khảo sát thuộc luồng Market Charts HOT annotation → Event quick detail. Drawer dùng chung cũng được gọi từ Dashboard và Graph, nhưng bằng chứng hiện tại chưa cho thấy lỗi nằm ở primitive dùng chung; chưa mở rộng kết luận sang hai caller đó.

Đề nghị Coordinator quyết định có giao QA cung cấp trace đã làm sạch hoặc giao FE tạo phép kiểm Workbench cô lập cho revision được chọn. Retest QA nằm ngoài scope Subtask này. Phép kiểm tiếp theo cần dùng fixture đã khử định danh, bao phủ TC-09, TC-12 và GROUP_B1/B2, cả profile `event:read` và profile có thêm `news-article:read`; mỗi lần ghi:

- cùng title text và trigger key trước/sau; giữ reference node để đọc `isConnected`/`isSameNode` và lifecycle mount/unmount;
- selected group và saved return target ngay trước close và sau mỗi lần render;
- `activeElement`/`focusin` tại click hoặc Enter, callback close, frame đầu, mỗi frame thử focus và sau overlay exit;
- asset, timeframe, range, fullscreen trước/sau; quyền Event/Article và sự hiện diện của Article action.

Nếu node gốc đã unmount nhưng node mới cùng key được focus rồi một focus event khác chuyển đi, đó là focus transfer sau restore. Nếu group lệch hoặc trigger không có/visible trong các lần thử, đường restore chưa đạt tới focus thành công. Nếu focus thành công rồi bị chuyển sau khi effect đã dừng, cần lần theo focus manager/overlay theo timeline. Chỉ kết luận nguyên nhân sau khi trace phân biệt được các trường hợp này; Coordinator quyết định hành động tiếp theo.
