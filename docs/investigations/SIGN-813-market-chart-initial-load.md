# SIGN-813: Điều tra initial load của Market Chart

## Kết luận

Chưa đủ bằng chứng để xác định các lần lỗi trong [SIGN-554](https://signapse-group.atlassian.net/browse/SIGN-554) đã nhận nến hợp lệ nhưng không hiển thị, hay chưa nhận được nến. Ảnh bug ghi nhận skeleton sau mốc quan sát 30 giây, nhưng không có request/response, HTTP status, thời điểm response hoàn tất, số nến hoặc Time/OHLCV nguồn. Vì vậy không kết luận nguyên nhân, không nói Bug đã sửa và không nói QA đã đạt.

Khảo sát code và fixture ở revision `1b9b537e28b5d474d401cb9e0545c07dc21d0acc` của `signapse-ui` cho thấy các trạng thái có thể phân biệt được: request còn chờ giữ loading; response rỗng hợp lệ đi sang empty; lỗi hoặc response sai schema đi sang error; response có nến hợp lệ đi sang success. Khi đổi context, generation cũ bị bỏ qua. Đây là bằng chứng về code hiện hành và phép kiểm cô lập, không phân loại được các run lỗi của SIGN-554 vì thiếu network record.

Contribution này chỉ thêm báo cáo điều tra; không sửa mã sản phẩm, API, thiết kế hoặc dữ liệu dùng chung.

## Phạm vi và nguồn

- Phạm vi: initial history cho GBP/USD và Mobile; đối chiếu tải đạt; request pending, nến hợp lệ, response rỗng, lỗi và đổi context khi request cũ còn chờ. Không xét live quote/history backfill của [SIGN-807](https://signapse-group.atlassian.net/browse/SIGN-807).
- Contract: [SIGN-121](https://signapse-group.atlassian.net/browse/SIGN-121), AC-2, AC-4a–d, AC-5, AC-6; case design được duyệt ở [SIGN-480 comment 10989](https://signapse-group.atlassian.net/browse/SIGN-480?focusedCommentId=10989), SHA-256 `ecfc244f80d9f4f12939b6535563745005f4d905d27121b494f9f62ebda4c701`.
- Báo lỗi trong SIGN-554: UI `7167a669af6fe2c45148dac64f503fe3c39efb0`; API `58be8fc4a182db35907beed67e472e8d2985ea47`. Đây là hai revision riêng. Baseline yêu cầu `39bbcba5` và UI revision lỗi không có trong shallow checkout để diff trực tiếp với revision khảo sát.
- Bug evidence: SIGN-554 attachment 10241 `TC-07-chart-loading.png` (SHA-256 `ef761e652140e4c9b62cd4ac0d1a872f3de67ce3129297c6d74c2c1ad2e6b7af`) cho GBP/USD 1H/Wide; attachment 10242 `TC-23-mobile-readout-missing.png` (SHA-256 `696d857068b051aa5981d807ae02852935d478e5206cfdc4b598339f88b3afa1`) cho Mobile 390×844. Cả hai chỉ xác nhận không thấy nến/readout trong ảnh. Mô tả bug ghi nhận tám case trong năm lượt chạy; các case khác có lần tải đạt nhưng không nêu run/input cụ thể để đối chiếu ngang hàng.
- Run IDs trong Bug: TC-07/08 `d17358d1-04b2-470b-b9d1-7320f1bfba0b` (GBP/USD); TC-11 `070b2038-bf7c-4834-aa73-2eba7f8614e9`; TC-15 `e86e9f74-37d0-4973-874d-33dab316214e`; TC-18/19 `00344b43-0f0f-4c60-a7d7-018515310cf5`; TC-22/23 `3ca74142-143d-4859-b724-3670e8e6f283`.
- Design hiện hành trong SIGN-121 mô tả một legend Time/Vol/O/H/L/C native trên canvas, tự wrap để đọc được trong container Mobile. Jira lưu ba ảnh tham chiếu Wide/Compact/Mobile tại attachment 10294–10296. Khảo sát không thay đổi UI.
- [OpenAPI dev](https://dev-api.signapse.cloud/v3/api-docs) lấy lúc `2026-12-14 02:14 UTC`: `info.version=v0`, `x-build-revision=65cfe109642703f60591935dd44747b4ce78094d`. `GET /market-charts/candles` nhận `assetId`, `timeframe`, `to`, `countBack` (1–1000; bỏ `from` khi dùng `countBack`); `candles` có thể rỗng, nến cuối có thể partial. 503 được mô tả cho cả provisioning pending và upstream provider/stale data; status đơn lẻ không xác định nguyên nhân. Đây là contract hiện tại, không phải contract chứng minh cho API revision của run lỗi. Chỉ lấy OpenAPI; không gọi live feature API.
- Quyền riêng tư: phép kiểm cục bộ chỉ dùng fixture tổng hợp; không dùng credential, cookie, tài khoản hoặc dữ liệu dùng chung. Báo cáo chỉ giữ ID/hash của screenshot Jira, không sao chép nội dung nhạy cảm. Bug không kèm HAR/network record đã loại dữ liệu riêng để khảo sát lại.

## Đối chiếu code hiện hành

1. `market-chart-candle-client.ts` tạo GET `/api/market-charts/candles` với asset, timeframe, anchor và `countBack`; kiểm `success`, HTTP response và schema trước khi trả kết quả cho Workbench.
2. `market-chart-workbench.tsx` tăng generation, đặt phase `loading` và xóa `loadedData` khi bắt đầu request. Response cũ bị bỏ qua. Lỗi hoặc response sai anchor/schema đặt phase `error`; response hợp lệ đặt `success`, kể cả khi danh sách candles rỗng. Khi không có nến, render branch hiện hành là empty/noCandles; khi có nến, canvas được bật. Loading events/calendar khi chưa có current range phụ thuộc trạng thái “đang chờ range”, không chứng minh response nến đã tới.
3. Sau response có nến, annotation/calendar được tải bổ sung riêng. Test hiện hành xác nhận container chart hiển thị trong khi hai nguồn bổ sung vẫn pending.
4. `market-chart-canvas.tsx` khóa readout theo `assetId:timeframe:dataVersion`. Khi không inspect, legend lấy nến mới nhất trong chart data; Time/OHLCV được format từ cùng candle. `onLoadedDataChange`/initial-load observer xác nhận dữ liệu đã commit vào chart flow, không xác nhận pixels hoặc legend đã paint.

## Phép kiểm cục bộ cô lập

Survey comment 12464 ghi nhận lệnh sau trên revision `1b9b537`; kết quả được tái sử dụng vì code không đổi trong contribution này:

```text
pnpm exec vitest run tests/api/market-chart-action.test.ts tests/components/market-chart-initial-load-observability.test.ts tests/components/market-chart-workbench-client.component.test.tsx tests/components/market-chart-workbench-live-candles.component.test.tsx tests/market-chart/market-chart-helpers.test.ts --reporter=verbose
5 files, 118/118 tests passed, 13.64s
```

| Đối chứng và input                                                                                                                                                                           | Mong đợi                                                           | Thực tế quan sát được                                                                                    | Giới hạn                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Request pending: assetId `101`, timeframe `1h`; giữ deferred fetch chưa resolve.                                                                                                             | Skeleton giữ nguyên đến khi request hoàn tất; không có readout cũ. | Test thấy skeleton khi fetch pending; sau resolve chỉ một request được dùng và mock chart hiện data.     | Không chờ 30 giây; mock client, không đo browser/canvas paint.                                                                       |
| Có nến + annotation/calendar chậm: BTC/USDT, assetId `101`, `1m`; `2026-08-23T00:00:00Z` O=4230 H=4250 L=4225 C=4235 V=1000; `00:01:00Z` O=4240 H=4260 L=4235 C=4245 V=1001, `partial=true`. | Nến không chờ annotation/calendar; readout phải cùng nến.          | Container fixture visible `31.2ms` sau mock response, trong khi supplements vẫn pending.                 | Đây không phải pixel paint hoặc assertion Time/OHLCV trong component. Thời gian không phải SLA; mốc 30 giây chỉ là mốc quan sát bug. |
| Empty hợp lệ: action trả `candles=[]`, `from=to=request.to`.                                                                                                                                 | Loading thoát sang noCandles; không có readout cũ.                 | Action trả success; code Workbench đi tới `success` không có nến và render empty. Anchor sai bị từ chối. | UI empty chưa được assert bằng component render; chưa đo thời gian.                                                                  |
| Error/response sai schema.                                                                                                                                                                   | Loading thoát sang error/retry; không giữ readout cũ.              | Code Workbench xóa loaded data và đặt `error`.                                                           | Bộ suite này không có component assertion cho initial-candle error; chưa quan sát render error thực tế.                              |
| Đổi context khi response cũ pending: giữ request `1m`, chọn `5m`, resolve `5m` trước rồi resolve `1m`.                                                                                       | Chỉ context `5m` còn hiển thị; request cũ không ghi đè Time/OHLCV. | Test còn đúng candles `5m`, container visible và `aria-busy=false` sau khi request `1m` cũ resolve.      | Assertion kiểm candles/context, chưa kiểm legend/readout sau response cũ.                                                            |
| Readout helper độc lập: candle fixture timestamp `200`, O=5 H=6 L=4 C=5.5 V=7.                                                                                                               | Đọc một candle thống nhất.                                         | Helper trả Time=`time-200`, O=5, H=6, L=4, C=5.5, Vol=7.                                                 | Fixture này tách khỏi request/Workbench test; không chứng minh tích hợp response-to-canvas.                                          |

## Phân loại hiện có và giới hạn

- **Chưa nhận response sau 30 giây:** ảnh skeleton phù hợp với khả năng request còn pending, nhưng không chứng minh được trạng thái mạng.
- **Response rỗng hoặc lỗi:** contract hiện tại cho phép candles rỗng; code tách empty và error khỏi success có nến. Bug không có response body/status để biết trường hợp nào đã xảy ra.
- **Đã nhận nến hợp lệ nhưng chưa hiển thị:** phép kiểm fixture cho thấy success với nến không bị chặn bởi annotation/calendar. Chưa có network record từ run bug để chứng minh app đã nhận nến hợp lệ; helper readout pass riêng cũng không chứng minh legend của chính run đó đã paint.
- **Đổi context:** code/test bảo vệ chart data khỏi response generation cũ. Giá trị Time/OHLCV sau khi response cũ đến chưa được assert trực tiếp.
- TC-08 chưa xác minh missing Volume vì source sample không có nến thiếu Volume. TC-11 dừng trước đối chiếu timezone; TC-15 dừng trước locale; TC-18/19 chưa tới touch/keyboard; TC-22/23 chưa tới PNG (Wide/Compact hiện toolbar; Mobile còn skeleton). Không kết luận có lỗi ở các bước này. Đây là initial history, không phải SIGN-807.
- File case chính xác `signapse-qa/test-cases/SIGN-121.md` theo SHA được duyệt không có trong `signapse-ui`; lần tra raw URL trước trả 404. Jira còn AC, mô tả Bug và comment approval, nên có thể khảo sát state machine; thiếu file đó giới hạn việc tái lập từng input/step chính thức.

## Bước phân biệt tiếp theo

Coordinator/QA cung cấp một record đã loại auth/cookie/account data cho **một run lỗi GBP/USD và một run đạt cùng case**, gồm:

- UI/API revision, assetId/timeframe và request `to`/`countBack`;
- thời điểm request start/end, HTTP status và success/error;
- schema identity, `candles.length` và Time/OHLCV của candle mới nhất nếu có;
- trạng thái canvas/legend và Time/OHLCV đang thấy tại mốc 30 giây.

FE phát lại chính response đã sanitize trên revision được chỉ định. Nếu request vẫn pending, chưa nhận response; nếu response rỗng/lỗi, chưa nhận nến hợp lệ; nếu response schema hợp lệ có candles, kiểm tra tiếp `loadedData`/phase rồi canvas và legend. Chỉ kết luận “đã nhận nến nhưng không hiển thị” khi network tuple và cùng-nến readout được đối chiếu trong một run. Coordinator/QA cũng cung cấp bản truy cập được của exact approved case file nếu cần đối chiếu từng bước.
