# SIGN-814 — Điều tra quick detail trên Overview

## Kết luận

Chưa đủ bằng chứng để quy lỗi cho handler, chọn sai ID, request hay render/placement. `failureObservation` trong `TC-11-actual.json` ghi nhận title button đã được kích hoạt; hai capture đại diện (Article 1520 px và Event 1440 px) vẫn ở `/en/dashboard` và không thấy panel. Mỗi variant Fail đều có reason `quick-detail-did-not-open`. Đây là bằng chứng không mở cho 2 capture và kết quả Fail của 7 tổ hợp, nhưng không có trace handler, ID được chọn, request/response hay trạng thái DOM riêng theo từng variant. Không có trường hợp nào được ghi là panel mở sai vị trí hoặc mở sai ID.

FE không sửa mã sản phẩm, không thay đổi design/API/dữ liệu dùng chung và không chạy QA Retest. Follow-up chỉ bổ sung phép kiểm cục bộ. Báo cáo này bổ sung artifact trong repo cho kết quả đã ghi trên [Subtask SIGN-814](https://signapse-group.atlassian.net/browse/SIGN-814?focusedCommentId=12476); comment hiện hữu giữ nguyên làm bằng chứng run gốc.

## Nguồn và phiên bản

- Hành vi chấp nhận: [Bug SIGN-497](https://signapse-group.atlassian.net/browse/SIGN-497), [SIGN-194 AC-4](https://signapse-group.atlassian.net/browse/SIGN-194) và [SIGN-14 SC-6](https://signapse-group.atlassian.net/browse/SIGN-14). Case `SIGN-194-TC-11` được duyệt theo SHA-256 `46bb60bd9cc004db02a32c568adab9e4a6f049fd2b9fc5186b3ef24897f63ee6` (SIGN-350 comment 10753, Review PASS).
- Bằng chứng thực tế: tệp đã sanitize `TC-11-actual.json`, run `15b6dcde-6c05-40db-b31b-50be4405c6a6`, và hai ảnh đại diện đã gắn vào Bug. Cleanup của run được Bug xác nhận độc lập; workspace và quyền hiện tại đã được khôi phục.
- Run lỗi dùng FE `96595b5b2f60f195b50d1a317614aa2dec050a80` và API `ec4d5376a4b8dd075db55525f602183f555a3c18` trên Chromium 153.0.8010.12, locale `en`, timezone `UTC`, tại dev dashboard. Mã được khảo sát là `af991e66354093517087c8e70ade1c6f3991fd96` (`origin/dev` tại lần khảo sát). Đây là hai phiên bản khác nhau; không dùng kết quả mã hiện hành để khẳng định run lỗi đã được sửa.
- OpenAPI dev được lấy lúc `2026-12-14 07:20:59 UTC` tại [v3/api-docs](https://dev-api.signapse.cloud/v3/api-docs); `x-build-revision` hiện hành là `1ae0ba0ba306022b0f339e44a19d1b3e4ee7688f`, khác revision API của run lỗi.
- Design hiện hành được tham chiếu trong SIGN-194 và [DESIGN.md — Quick Detail Overlay](../design/DESIGN.md#quick-detail-overlay). Baseline Overview 2026-11-02 dùng Wide 10129, Compact 10130, Mobile 10131; reader references gồm Event desktop 10056, Article desktop 10062 và Article mobile 10057. Không tìm thấy ADR riêng cho Quick Detail trong `docs/adr`; ADR-0002 chỉ quy định nền tảng test.

## Ma trận 14 tổ hợp

Vị trí mong đợi theo design: từ 1440 CSS px là panel phải; dưới 1440 px là panel dưới. Kết quả dưới đây là kết quả trong run Bug, không phải retest FE.

| Viewport | Vị trí mong đợi | Event                              | Article                            |
| -------: | --------------- | ---------------------------------- | ---------------------------------- |
|  1520 px | Phải            | Pass — panel phải                  | Fail — `quick-detail-did-not-open` |
|  1440 px | Phải            | Fail — `quick-detail-did-not-open` | Pass — panel phải                  |
|  1439 px | Dưới            | Pass — panel dưới                  | Fail — `quick-detail-did-not-open` |
|  1024 px | Dưới            | Pass — panel dưới                  | Fail — `quick-detail-did-not-open` |
|   768 px | Dưới            | Fail — `quick-detail-did-not-open` | Fail — `quick-detail-did-not-open` |
|   767 px | Dưới            | Pass — panel dưới                  | Pass — panel dưới                  |
|   390 px | Dưới            | Pass — panel dưới                  | Fail — `quick-detail-did-not-open` |

TC-11 ghi nhận đúng 7 Pass và 7 Fail. Observation tổng hợp nói title button được kích hoạt; chỉ hai capture đại diện xác nhận trực quan Overview không có panel và route còn `/en/dashboard`. Không có trace để xác nhận handler đã chạy cho từng variant, ID nào được chọn, request/response nào xảy ra hoặc trạng thái DOM theo từng lần. URL mong đợi khi mở/đóng quick detail là giữ `/en/dashboard`; Bug ghi URL vẫn ở đó cho các trường hợp lỗi. URL cho từng trường hợp Pass, thao tác đóng và khôi phục focus không được ghi trong actual file. Hành động mở trang đầy đủ phải đi tới `/events/{id}` hoặc `/news-articles/{id}` theo loại entity; hành động này cũng không được ghi trong TC-11. Hai ảnh Bug là Article 1520 px và Event 1440 px.

Không thể xác nhận các viewport dùng cùng một Event/Article vì actual file không có ID. Không có evidence về ID được trigger chọn hoặc ID trong response, nên chưa thể phân loại mở sai ID. TC-11 không ghi trường hợp panel xuất hiện sai vị trí.

## Đối chiếu mã và hợp đồng hiện hành

Ở revision khảo sát `af991e66`:

- `(overview)/page.tsx` bọc nội dung bằng `DashboardQuickDetailProvider`. Event title truyền `item.id` cho `DashboardQuickDetailButton`; Article chỉ render button khi có `article.id`.
- Provider giữ entity được chọn và chuyển entity cho `LocalEntityQuickDetailDrawer`. Drawer bắt đầu trạng thái loading và gọi `GET /events/{id}` hoặc `GET /news-articles/{id}` qua server actions. Nếu request thất bại, code đặt trạng thái missing/denied/error trong drawer; việc fetch lỗi sau khi đã chọn entity tự nó không giải thích được một panel hoàn toàn vắng mặt.
- Đây là suy luận từ luồng mã hiện tại, không phải trace runtime. Actual ghi nhận title button đã được kích hoạt ở mức observation tổng hợp và hai capture không có panel; không có event-handler trace, selected ID, request hoặc trạng thái panel theo từng variant. Vì vậy chưa biết handler/selection đã chạy thế nào trong từng case. Nhánh Article không có ID là một khả năng cần kiểm tra, chưa thể gắn với case nào.
- OpenAPI dev hiện hành công bố hai GET detail có bearer auth và phản hồi `200`, `401`, `403`, `404`, `409`, `503`, `500`. API của run lỗi có revision khác, nên hợp đồng hiện hành không chứng minh response của run đó.
- Provider/drawer dùng chung cho Dashboard, Graph View và Market Charts. Nếu lần sau cần đổi seam dùng chung, regression cần giữ coverage cho các caller đó.

## Điều kiện kiểm tra và kết quả hiện có

Điều kiện run theo Bug: mở Overview tại `/en/dashboard`, locale `en`, trên dev bằng run-owned workspace; kích hoạt title Event/Article ở từng viewport trong bảng và chờ tối đa 15 giây. Kết quả mong đợi là đúng chi tiết cục bộ, giữ URL, panel phải từ 1440 px và panel dưới ở viewport nhỏ hơn. Thực tế là các cặp Pass/Fail trong bảng. Do actual không lưu ID và trace, bước tái lập độc lập với cùng một entity qua các viewport chưa thực hiện được.

Comment hiện hữu trên SIGN-814 ghi lại phép kiểm cục bộ tại revision khảo sát:

```sh
pnpm exec vitest run tests/components/event-timeline.component.test.tsx tests/components/local-entity-quick-detail-drawer.component.test.tsx tests/components/local-entity-quick-detail-presentation.test.ts tests/api/events-action.test.ts tests/api/news-articles-action.test.ts
```

Kết quả đã ghi: 5 file, 48 test passed. Các test bao phủ Event trigger/ID, drawer/API states, canonical route và breakpoint; bộ này chưa kiểm tra đóng panel hoặc URL qua chu trình mở/đóng.

Follow-up thêm kiểm tra cục bộ cô lập trong `tests/components/local-entity-quick-detail-drawer.component.test.tsx`. Input là Event/Article fixtures tổng hợp của test, detail actions được mock, locale `en` và `window.location.pathname` bắt đầu tại `/en/dashboard`.

| Entity  | Thao tác                                                 | Mong đợi                                                                                    | Thực tế                                                   |
| ------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Event   | Bấm title button; chờ dialog và detail action; bấm Close | Dialog mở cho Event đã chọn; action nhận fixture ID; dialog đóng; URL giữ `/en/dashboard`   | Đạt; URL giữ `/en/dashboard` trước mở, sau mở và sau đóng |
| Article | Bấm title button; chờ dialog và detail action; bấm Close | Dialog mở cho Article đã chọn; action nhận fixture ID; dialog đóng; URL giữ `/en/dashboard` | Đạt; URL giữ `/en/dashboard` trước mở, sau mở và sau đóng |

Lệnh chạy:

```sh
pnpm exec vitest run tests/components/local-entity-quick-detail-drawer.component.test.tsx --testNamePattern "dashboard quick detail URL behavior"
```

Kết quả: 1 file passed, 2 test passed, 19 test bị lọc khỏi lượt chạy. Các assertion canonical page có sẵn trong cùng file xác nhận `/vi/events/{id}` trong test “loads and opens the selected Event ID on its canonical page” và `/vi/news-articles/{id}` trong test “keeps the full localized body, snapshot, and actions across placements”. Phép kiểm mới chứng minh luồng local provider/drawer với mock; không phải browser integration cho 14 tổ hợp, không chứng minh run lỗi đã được sửa và không phải QA Retest.

## Phạm vi ảnh hưởng và bước tiếp theo

Run chỉ chứng minh các tổ hợp nêu trong ma trận có kết quả khác nhau; chưa đủ căn cứ khái quát theo entity hoặc viewport khác. Không có thay đổi sản phẩm nên chưa kết luận Bug đã sửa, QA đạt hay hành vi dev hiện tại giống run lỗi.

Đề nghị QA cung cấp trace đã sanitize cho 14 tổ hợp, hoặc coordinator cấp phép một lần tái lập với cùng ID dữ liệu qua các viewport. Mỗi tổ hợp cần ghi: ID test ổn định đã ẩn danh; click/keyboard event; entity kind và ID đã chọn; request URL/status và ID response; trạng thái panel (mở, profile, vị trí, lỗi); URL trước/sau; thao tác đóng và canonical full-page link; viewport cùng FE/API revision. Có thể dùng chuỗi event → selected entity → request/response → panel để phân biệt giả thuyết: không có activation, ID sai/thiếu, request thất bại, hay response đúng nhưng panel không render. Coordinator quyết định bước tiếp theo sau khi nhận trace; chưa đề xuất sửa mã cụ thể khi chưa biết seam lỗi.

Chỉ sử dụng tệp JSON và ảnh đã sanitize. Report không sao chép ID/nội dung riêng của Event hoặc Article; không lưu credential, cookie hay auth artifact.
