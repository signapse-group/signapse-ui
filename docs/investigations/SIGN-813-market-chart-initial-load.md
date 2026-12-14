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
3. Sau response có nến, annotation/calendar được tải bổ sung riêng. Phép kiểm cô lập xác nhận candle và readout cùng nến được đưa ra trong khi hai nguồn bổ sung vẫn pending; Canvas/chart engine vẫn là mock.
4. `market-chart-canvas.tsx` khóa readout theo `assetId:timeframe:dataVersion`. Khi không inspect, legend lấy nến mới nhất trong chart data; Time/OHLCV được format từ cùng candle. `onLoadedDataChange`/initial-load observer xác nhận dữ liệu đã commit vào chart flow, không xác nhận pixels hoặc legend đã paint.

## Phép kiểm cục bộ cô lập

Survey comment 12464 ghi nhận lần chạy ban đầu ở revision `1b9b537`: 5 files, 118/118 tests, 13.64s. Implement bổ sung assertion readout và hai đối chứng empty/error vào test harness; lặp lại cùng lệnh trên working tree của candidate, được 120/120 tests. Không thay đổi mã sản phẩm.

```text
pnpm exec vitest run tests/api/market-chart-action.test.ts tests/components/market-chart-initial-load-observability.test.ts tests/components/market-chart-workbench-client.component.test.tsx tests/components/market-chart-workbench-live-candles.component.test.tsx tests/market-chart/market-chart-helpers.test.ts --reporter=verbose
5 files, 120/120 tests passed, 15.76s
```

`pnpm exec tsc --noEmit` và `pnpm exec prettier --check tests/components/market-chart-workbench-live-candles.component.test.tsx docs/investigations/SIGN-813-market-chart-initial-load.md` cũng pass.

Các test mới dùng deferred request và candle fixture tổng hợp. Canvas test double nhận candles từ Workbench, áp dụng `createKLineData` và gọi native legend template thật từ `createChartStyles`; thời gian đo từ lúc resolve promise fixture tới assertion DOM trong jsdom.

| Đối chứng và input                                                                                                                                                                                     | Mong đợi                                                                                                   | Thực tế quan sát được                                                                                                                                                             | Giới hạn                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Request pending: assetId `101`, timeframe `1m`; giữ promise request đầu chưa resolve.                                                                                                                  | `aria-busy=true`, loading/skeleton còn, không có Time/OHLCV.                                               | Workbench giữ `aria-busy=true`; legend fixture rỗng.                                                                                                                              | Không chờ 30 giây; promise mock không mô phỏng network timeout hoặc browser.                                                                                |
| Có nến + annotation/calendar chậm: BTC/USDT, assetId `101`, `1m`; `00:00Z` O=4230 H=4250 L=4225 C=4235 V=1000; `00:01Z` O=4240 H=4260 L=4235 C=4245 V=1001, `partial=true`.                            | Loading thoát; legend hiển thị Time/OHLCV từ cùng nến mới nhất dù supplements còn pending.                 | Test thấy đúng nến và legend từ nến `00:01Z` trong lúc annotation/calendar còn pending; DOM fixture visible sau `37.7ms` kể từ response mock.                                     | Formatter và candle conversion là code thật nhưng Canvas/chart engine là mock; không chứng minh pixel paint. `37.7ms` là jsdom observation, không phải SLA. |
| Empty hợp lệ: assetId `101`, timeframe `1m`, `candles=[]`, `from=to=request.to`.                                                                                                                       | Loading thoát sang empty, không có readout.                                                                | UI hiện noCandles, `aria-busy=false`, readout rỗng `11.2ms` sau response mock. Riêng action test xác nhận anchor sai bị từ chối.                                                  | Không có chart pixel hoặc 30 giây wait.                                                                                                                     |
| Error ban đầu: assetId `101`, timeframe `1m`, action trả lỗi fixture.                                                                                                                                  | Loading thoát sang error; không có readout cũ.                                                             | UI hiện lỗi, `aria-busy=false`, readout rỗng `19.6ms` sau response mock.                                                                                                          | Không kiểm schema-invalid response qua render; không có chart pixel hoặc 30 giây wait.                                                                      |
| Đổi context khi request cũ pending: giữ `1m` với nến cuối O=107 H=112 L=105 C=110 V=1002 tại `00:01Z`; chọn `5m`, nhận nến O=207 H=212 L=205 C=210 V=2002 tại `00:05Z`, rồi mới resolve response `1m`. | Loading giữ trong lúc chờ `5m`; readout là Time/OHLCV của `5m`, response `1m` cũ không giữ/ghi đè số liệu. | `5m` hiện đúng timestamp và O/H/L/C/Vol; `aria-busy=false` sau `38.8ms` từ lúc resolve response mock. Sau khi response `1m` đến muộn, context `101:5m` và readout `5m` không đổi. | Workbench flow, candle conversion và legend template thật; Canvas/chart engine vẫn mock nên chưa chứng minh pixels đã paint.                                |
| Readout helper độc lập: candle fixture timestamp `200`, O=5 H=6 L=4 C=5.5 V=7.                                                                                                                         | Đọc một candle thống nhất.                                                                                 | Helper trả Time=`time-200`, O=5, H=6, L=4, C=5.5, Vol=7.                                                                                                                          | Fixture này vẫn tách khỏi request flow; dùng bổ trợ cho đối chứng tích hợp ở trên.                                                                          |

Các số đo `37.7/11.2/19.6/38.8ms` chỉ ghi thời gian của test jsdom từ promise fixture đến DOM assertion. Chúng không phải thời gian tải production, không đại diện 30 giây quan sát trong Bug và không đặt SLA.

## Phân loại hiện có và giới hạn

- **Chưa nhận response sau 30 giây:** ảnh skeleton phù hợp với khả năng request còn pending, nhưng không chứng minh được trạng thái mạng.
- **Response rỗng hoặc lỗi:** đối chứng component cho thấy hai response thoát loading thành empty/error, không sinh readout; action test kiểm anchor empty. Bug không có response body/status để biết trường hợp nào đã xảy ra.
- **Đã nhận nến hợp lệ nhưng chưa hiển thị:** fixture thành công qua Workbench, candle conversion và native legend formatter với Time/OHLCV từ cùng nến; supplements pending không chặn DOM fixture. Canvas/chart engine bị mock, nên chưa xác nhận actual component/pixel paint. Test hiện dùng BTC/USDT tổng hợp, không phải cùng input GBP/USD của Bug.
- **Đổi context:** đối chứng xác nhận stale response `1m` không thay candles hoặc Time/OHLCV của `5m`; không có actual browser/canvas paint.
- **Pending:** Workbench giữ loading và legend rỗng khi promise chưa trả. Không chạy wait đủ 30 giây; đây là kiểm tra state transition, không phân loại mạng của run Bug.
- TC-08 chưa xác minh missing Volume vì source sample không có nến thiếu Volume. TC-11 dừng trước đối chiếu timezone; TC-15 dừng trước locale; TC-18/19 chưa tới touch/keyboard; TC-22/23 chưa tới PNG (Wide/Compact hiện toolbar; Mobile còn skeleton). Không kết luận có lỗi ở các bước này. Đây là initial history, không phải SIGN-807.
- File case chính xác `signapse-qa/test-cases/SIGN-121.md` theo SHA được duyệt không có trong `signapse-ui`; lần tra raw URL trước trả 404. Jira còn AC, mô tả Bug và comment approval, nên có thể khảo sát state machine; thiếu file đó giới hạn việc tái lập từng input/step chính thức.

## Bước phân biệt tiếp theo

Coordinator/QA cung cấp một record đã loại auth/cookie/account data cho **một run lỗi GBP/USD và một run đạt cùng case**, gồm:

- UI/API revision, assetId/timeframe và request `to`/`countBack`;
- thời điểm request start/end, HTTP status và success/error;
- schema identity, `candles.length` và Time/OHLCV của candle mới nhất nếu có;
- trạng thái canvas/legend và Time/OHLCV đang thấy tại mốc 30 giây.

FE phát lại chính response đã sanitize trên revision được chỉ định. Nếu request vẫn pending, chưa nhận response; nếu response rỗng/lỗi, chưa nhận nến hợp lệ; nếu response schema hợp lệ có candles, kiểm tra tiếp `loadedData`/phase rồi canvas và legend. Chỉ kết luận “đã nhận nến nhưng không hiển thị” khi network tuple và cùng-nến readout được đối chiếu trong một run. Coordinator/QA cũng cung cấp bản truy cập được của exact approved case file nếu cần đối chiếu từng bước.
