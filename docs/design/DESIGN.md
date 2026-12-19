# Signapse UI/UX Design System

Áp dụng tài liệu này khi thay đổi hoặc review giao diện, tương tác, nội dung và accessibility của Signapse.

Các chuẩn về triển khai, API, phân quyền, locale và kiểm chứng được dẫn từ [CONTRIBUTING.md](../../CONTRIBUTING.md). Phân quyền theo từng pha giao việc nằm trong [WORKFLOW.md](../../WORKFLOW.md).

## Reference

- `docs/design/design_light.png`
- `docs/design/design_dark.png`

Hai reference thể hiện một ngôn ngữ thiết kế rất hợp với Signapse:

- Tối giản, sắc nét, nhiều khoảng thở.
- Inner surface có viền mảnh, chiều sâu nhẹ và hierarchy rõ.
- Nền grid rất tinh tế, không cạnh tranh với nội dung.
- Typography rõ, heading mạnh, metadata nhỏ và tracking rộng.
- Metric cards và status surfaces có hierarchy rõ.
- Light mode và dark mode cùng một logic thẩm mỹ, không giống hai theme rời nhau.

## Direction

Tên direction: **Financial Command Surface**

Signapse không phải landing page marketing. Đây là công cụ vận hành cho admin/operator cần đọc dữ liệu, kiểm tra trạng thái, thao tác CRUD, quản lý workflow AI và phân tích thị trường. Vì vậy direction này ưu tiên cảm giác:

- Chuyên nghiệp, tĩnh, đáng tin.
- Dữ liệu rõ ràng, ít nhiễu.
- Bề mặt UI có chiều sâu nhẹ nhưng không bóng bẩy quá mức.
- Trạng thái, cảnh báo và insight nổi bật đúng lúc.
- Không dùng hiệu ứng trang trí gây xao nhãng.

## Goals

- Tạo một visual language thống nhất cho dashboard Signapse.
- Áp dụng reference theo hướng token, surface và hierarchy, không hardcode theo từng màn.
- Giữ UI tiếng Việt chuyên nghiệp, dễ đọc.
- Dùng Geist và Geist Mono theo stack hiện tại, với hierarchy rõ và khả năng đọc tiếng Việt tốt.
- Tăng cảm giác tài chính, phân tích và vận hành mà vẫn giữ mật độ thông tin phù hợp admin tool.
- Bảo toàn accessibility, responsive layout và skeleton parity.

## Non-Goals

- Không clone layout hero/section, dùng nhiều CTA marketing hoặc biến dashboard thành marketing page.
- Không biến mọi content block thành card, thêm floating decoration không phục vụ dữ liệu hoặc giảm mật độ table chỉ để giống reference.
- Không đổi API, permission, form validation hoặc workflow nghiệp vụ.
- Không thêm animation lớn hoặc motion trang trí nặng.
- Không dùng tài liệu này để thay thế component API rules, skill workflow hoặc technical guardrails.

## Design Principles

### 1. Calm Financial Precision

UI nên tạo cảm giác chính xác và có kiểm soát. Màu sắc, border, shadow và spacing đều cần tiết chế. Những thứ quan trọng như trạng thái lỗi, confidence, active status hoặc destructive action mới được phép nổi bật.

### 2. Surface Hierarchy Over Decoration

Reference đẹp vì surface rhythm rõ: nền yên, card nổi nhẹ, metric module gọn, metadata nhỏ. Khi áp dụng vào Signapse, mỗi surface phải có vai trò:

- Page shell định hướng.
- Card shell gom nội dung chính.
- Table surface đọc dữ liệu.
- Toolbar surface điều khiển view.
- Form surface nhập liệu.
- Workbench surface hỗ trợ phân tích.

### 3. Token First

Màu sắc và cảm giác nền phải đi qua semantic tokens hoặc shared app-level surfaces. Quy tắc thực thi nằm ở `Semantic Tokens`; feature-level class chỉ dùng khi cần hierarchy hoặc trạng thái nghiệp vụ riêng.

### 4. Dashboard Translation, Not Screenshot Copy

Reference là landing page. Signapse là dashboard. Khi có xung đột, ưu tiên dashboard:

- Bảng phải dễ scan hơn là đẹp như card marketing.
- Form phải rõ validation và pending state.
- Workbench phải giữ density và decision path.
- Navigation phải ổn định, không trang trí quá mức.

### 5. Light And Dark Parity

Light mode và dark mode phải là hai biến thể của cùng một direction. Không để light mode quá trắng phẳng hoặc dark mode quá đen chìm.

## Theme And Component Chrome

- Dùng component trong `@/components/ui/` theo preset ở [components.json](../../components.json). Feature chọn variant và size sẵn có, dùng `className` cho bố cục.
- Thay đổi giao diện mặc định của wrapper dùng chung cần có quyết định design system ghi rõ phạm vi áp dụng tại đây trước khi triển khai.
- Nếu overlay lệch khi hydrate, so sánh render server và client. Duy trì SSR và dùng ID ổn định từ dữ liệu ở nơi ghép component.
- Dùng Button variant positive cho affirmative action khi hướng thiết kế đã duyệt yêu cầu treatment xanh; variant dùng token shared positive-action và positive-action-foreground. Không đổi màu Button qua className. Start trên Cronjobs là reference đã duyệt tại SIGN-28, được áp dụng cho Start trong SIGN-579.
- Dùng Button variant negative cho thao tác Sell của Signal Engine theo ảnh SIGN-709 10320; variant dùng token negative-action và negative-action-foreground để giữ contrast ở light/dark. Đây là lựa chọn hướng giao dịch, không thay variant destructive cho thao tác xóa.

### Switch

- Switch giữ nguyên style shadcn, chỉ đổi nền khi bật sang xanh lá qua token switch-on ở cả hai theme. Giữ màu nút tròn, trạng thái tắt, kích thước và focus của preset.
- Nhãn trạng thái trên các hàng Telegram và News Outlets dùng Đang bật / Đang tắt (Enabled / Disabled). Badge bao quanh công tắc dùng nền, viền và chữ xanh theo token badge-success khi bật, nền trung tính và chữ xám khi tắt. Màu xanh chỉ biểu thị giá trị bật, không xác nhận kết nối hay kết quả gửi.

### Semantic Tokens

- Giữ neutral default của preset theo `tailwind.baseColor` trong [components.json](../../components.json) và các token tương ứng trong [globals.css](../../app/globals.css).
- Không đổi `--primary`, `--accent`, `--sidebar-*`, `--chart-*`, radius hoặc wrapper chrome để sửa một vấn đề cục bộ.
- Màu feature đi qua semantic tokens hoặc shared app-level surfaces; không dùng raw palette tùy ý.
- Light và dark mode là hai biến thể của cùng một system, có contrast và hierarchy tương đương.
- Background grid hoặc depth decoration, nếu có, chỉ thuộc app shell/shared surface và phải rất nhẹ; không lặp ở từng card.
- Shadow tạo hierarchy nhẹ, không dùng để làm destructive/alert state nổi bật.

### Badge Semantics

- Dùng `success` cho trạng thái thành công hoặc đã xác minh. Trên Telegram, bot và điểm nhận `ACTIVE` dùng `success`, bot `INVALID` dùng `warning` và trạng thái ngừng hoạt động dùng badge mặc định.
- Dùng variant mặc định phù hợp cho badge trung tính. Với category, lifecycle hoặc status có màu đã chốt, dùng shared presentation và semantic tokens tương ứng. Nếu còn xung đột giữa phần cố định và chuẩn component, xác định chênh lệch và owner trước khi triển khai phần phụ thuộc.
- Ngoại lệ design system cho shared [Badge](../../components/ui/badge.tsx): các variant `info`, `warning`, `emerging`, `active`, `weakening` dùng token light/dark trong [globals.css](../../app/globals.css). Dùng [AssetCategoryBadge](../../components/asset-category-badge.tsx) cho category đã được duyệt, với Equity → info, ETF → emerging và Commodity → warning. Ba lifecycle Emerging, Active và Weakening dùng variant cùng tên. Khi cần variant mới, ghi quyết định design system có phạm vi dùng chung tại đây và kiểm callers bị ảnh hưởng.
- Giữ nhãn hoặc icon thể hiện ý nghĩa và kiểm màu foreground/background đã resolve cùng contrast trong theme áp dụng.

## Layout And Surface Composition

### App Shell

App shell giữ cảm giác yên, có khoảng thở và không tạo quá nhiều border cạnh tranh. Page padding phải đủ thoáng trên desktop nhưng không làm mobile chật.

- Pages trong `app/[lang]/(main)` dùng cardless workspace từ parent padding layout.
- Breadcrumb trong app header là page identity hiển thị chính cho simple pages; sửa breadcrumb mapping thay vì thêm body heading trùng lặp.
- Mỗi route vẫn phải có đúng một `<h1>` ngữ nghĩa. Heading có thể là `sr-only` khi trùng hoàn toàn với breadcrumb; sau client navigation, focus chuyển đến heading hoặc main content mà không làm cuộn trang bất ngờ.
- Top loading bar luôn bật cho page transitions.

### Content Width Modes

Content-width policy chỉ áp dụng cho vùng main content của `app/[lang]/(main)`; header và sidebar luôn giữ fluid. Mỗi route có một primary content mode, được chọn theo decision path chính của route thay vì chỉ vì route có table hoặc chart nhúng.

- `fluid` là default: list, table và admin data surface lấp đầy vùng content đã có gutter từ app shell. `fluid` không có nghĩa là full-bleed sát viewport hoặc sidebar.
- `bounded` dành cho overview và decision surface không cần canvas hoặc data grid cực rộng. Content dùng toàn bộ chiều rộng khả dụng cho tới khi đạt `100rem`, sau đó căn giữa; không dùng breakpoint toggle chỉ để bật/tắt cap. Trading Intelligence Dashboard là ví dụ chuẩn.
- `canvas` dành cho interactive workbench mà chiều ngang và/hoặc chiều cao là một phần của task, như Graph View, Market Charts và editor. Canvas không có page-level max-width và có thể sở hữu chiều cao theo ngữ cảnh, nhưng không được tạo horizontal page overflow ngoài surface chủ đích.
- Wide table hoặc chart nhúng không tự đổi mode của page. Trong `bounded`, ưu tiên summary, reflow hoặc horizontal scroll cục bộ trong table surface; không dùng negative margin hay full-bleed escape. Nếu data width là decision path chính, nó thuộc dedicated `fluid` hoặc `canvas` route.
- Loading, empty, error và permission-denied state kế thừa content mode của route; một inner state panel không tự đổi width mode hoặc hierarchy của page.
- `100rem` và mode semantics thuộc shared app-level content-width contract. Feature route chỉ chọn mode, không thêm page-level `max-width` tùy ý hoặc tạo giá trị width cạnh tranh.

### Sidebar And Header

Sidebar là navigation vận hành, không phải brand hero. Cần sạch, ít nhiễu, active state rõ.

- Real active item dùng `sidebar-primary` và `sidebar-primary-foreground` như neutral selected surface, không giống CTA/inverse button.
- Hover dùng `sidebar-accent`; focus-visible giữ `sidebar-ring`. Focus là accessibility state, không trộn với selected/current state.
- Open parent không có background state; expanded state chỉ cần chevron rotation.
- Active item và parent có active child không tăng font weight chỉ vì state.
- Không thêm active-color token, dùng global `accent` hoặc đổi `--sidebar-*` để sửa cục bộ.
- Density thuộc `AppSidebar`; child list giữ left indent rõ, mở rộng hợp lý và dùng `py-1`.
- Không thêm decoration cạnh tranh với content; label tiếng Việt phải đúng dấu và nhất quán.

### Page And Card Surfaces

- Không bọc toàn bộ page trong main `<Card>` chỉ để lặp breadcrumb title.
- Chỉ dùng `<Card>` cho inner surface có boundary thật như form section, detail panel, dashboard tile, access-denied/error panel hoặc repeated item.
- Không dùng nested Card chỉ để lấy border/radius nếu đã có shared surface phù hợp.
- List page render toolbar, `AppListTable` và pagination trực tiếp, không thêm outer Card/Header/Title/Description/Separator.

### List Table Surface

Table là bề mặt quan trọng nhất của dashboard. Reference có nhiều card metric, nhưng trong Signapse table phải ưu tiên scan dữ liệu.

Translation:

- Shell nhất quán qua `AppListTable`; component này cung cấp standard `mt-4`, còn `AppListToolbar` không sở hữu bottom margin.
- Header row dịu, không quá đậm.
- Table dùng shared header và empty-state components; empty state nằm trong table surface.
- Skeleton phải giống bố cục table thật.
- Row hover nhẹ, không làm mất contrast.
- Multiline cell override default nowrap cục bộ; long text phải có wrapping, truncation hoặc line-clamp strategy rõ. Nội dung bị truncate phải có cách xem đầy đủ bằng tooltip, expand hoặc detail view và không chỉ phụ thuộc hover.
- Boolean toggle trong row dùng compact status capsule có label, switch, `aria-label`, pending/disabled behavior ổn định và skeleton cùng hình dạng.
- Plain timestamp dùng icon `size-3` và `text-xs text-muted-foreground tabular-nums`, không dùng badge hay strong value styling.
- Sortable header phải dùng control keyboard-accessible; header cell expose `aria-sort` đúng với trạng thái hiện tại.
- Trên viewport nhỏ, ưu tiên cột phục vụ quyết định và ẩn/gộp metadata thứ cấp. Wide table chỉ horizontal scroll bên trong table surface, không làm page overflow.

### Toolbar

Toolbar là control surface. Nó nên gọn, có nhóm trái/phải rõ, không nổi bật hơn table.

Translation:

- Layout responsive dùng `flex-col sm:flex-row sm:justify-between`.
- Leading area chứa primary action và search; trailing area chứa filter và sort.
- Mỗi surface chỉ có một primary action. Secondary actions giảm emphasis; destructive actions tách khỏi primary flow hoặc nằm trong overflow menu khi toolbar dày.

### Forms

Form cần rõ field, description, validation và pending state.

Translation:

- Form dùng `AppFormShell`, `AppFormShellBody`, `AppFormShellFooter`; chọn width `sm` cho form đơn giản, `md` cho CRUD phổ biến và `lg` cho form dày.
- Standalone create, update và profile route dùng `AppFormShell` như primary Form surface: giữ scale `sm`/`md`/`lg` và căn giữa trong content pane. Skeleton mirror cùng alignment; dialog, drawer, side panel và form nhúng giữ local surface pattern, không kế thừa rule này.
- Account profile có thể chọn `surface="plain"` trên `AppFormShell` để giữ focused-form width lớn và căn giữa theo gutter của app nhưng bỏ outer border, radius, background và shadow; surface card vẫn là mặc định cho các consumer hiện có.
- Plain profile giữ identity row và grid responsive: avatar/fallback cùng trục nội dung, field pairs dùng hai cột khi đủ rộng và reflow một cột trong container hẹp hoặc zoom; email chiếm full row.
- Body dùng `FieldGroup`, `FieldSet` và `gap-*`; flex/grid layouts dùng `gap-*`, không dùng `space-y-*`.
- Description dùng muted foreground.
- Footer card tách khỏi body bằng border/subtle background; footer plain dùng top divider trong suốt, không tạo thêm card background, và phải giữ cùng footprint khi pending.
- Mỗi input có visible label; placeholder không thay thế label. Required state, helper text và format yêu cầu phải rõ trước khi submit.
- Mọi field nhập text hoặc số có thể chỉnh sửa phải có placeholder phù hợp ngữ cảnh, áp dụng cho create, update, profile, dialog và inline edit. Ngoại lệ gồm field chỉ đọc, input kỹ thuật ẩn và control native không hỗ trợ placeholder như date/time/file.
- Placeholder cung cấp ví dụ hoặc gợi ý ngắn và dùng copy từ dictionary; giữ hướng dẫn quan trọng trong helper text hiển thị riêng. Giá trị mẫu nằm trong placeholder, không tự điền thành `value`/`defaultValue`.
- Dùng semantic input type và `autocomplete` phù hợp để hỗ trợ mobile keyboard và browser autofill.
- Field error nằm cạnh field, dùng `aria-invalid` và liên kết bằng `aria-describedby`; sau submit lỗi, focus chuyển đến field lỗi đầu tiên hoặc error summary khi có nhiều lỗi.
- Submit/save pending phải disabled và hiển thị `<Spinner>`.
- Submit lỗi không xóa dữ liệu hợp lệ đã nhập. Edit flow có ghost Cancel khôi phục initial data hoặc thoát an toàn; form dài hoặc quan trọng phải cảnh báo trước khi bỏ thay đổi chưa lưu.
- Switch trong create/update/detail dùng compact field treatment; row capsule, toolbar/workbench toggle, permission matrix và route-row switch giữ pattern riêng.

### Empty, Loading, Error, Permission

Các state này phải trông như một phần của system, không phải afterthought.

Translation:

- Empty dùng `<Empty>` và nằm đúng surface; phân biệt first-use empty với no-results do filter/search.
- Loading skeleton bám bố cục thật.
- Account profile loading skeleton và localized error/retry state dùng cùng plain surface, width, identity row, grid và footer alignment với form resolved; error không hiển thị raw exception.
- Loading, empty, error và permission-denied state giữ content-width mode của route, không tự co hẹp hoặc mở rộng page shell.
- Error copy tiếng Việt rõ, không kỹ thuật hóa quá mức, nêu recovery action như retry, sửa dữ liệu hoặc mở trợ giúp.
- Submit hoặc refresh lỗi không xóa input, filter hay context người dùng đang thao tác.
- Partial, stale hoặc offline state phải chỉ rõ dữ liệu nào chưa khả dụng và thời điểm cập nhật gần nhất; không trình bày dữ liệu cũ như dữ liệu live.
- Permission denied nói rõ quyền cần thiết nhưng không đổ lỗi người dùng.

### Workbench Screens

Các màn như market query hoặc graph view cần áp dụng direction thận trọng hơn list page vì nhiều nội dung đặc thù.

Translation:

- Giữ decision path rõ.
- Dùng surface hierarchy thay vì chia quá nhiều card cùng trọng lượng.
- Evidence, status, confidence, limitations cần dễ scan.
- Decorative atmosphere không được che mất canvas hoặc data.

### Data Visualization And Financial Data

- Chọn chart theo quyết định cần hỗ trợ: line cho trend, candlestick/OHLC cho giá giao dịch, bar cho so sánh; không dùng chart chỉ để trang trí.
- Axis, legend và tooltip phải nêu rõ đơn vị, timezone, time granularity và precision. Số, ngày, currency và percentage dùng localization formatters; phân biệt rõ `0`, giá trị âm và không có dữ liệu.
- Giá trị tăng/giảm, bullish/bearish, confidence hoặc anomaly không chỉ dựa vào đỏ/xanh; bổ sung sign, label, icon, shape hoặc line style.
- Legend, tooltip và data point tương tác phải dùng được bằng keyboard và tap, không chỉ bằng hover. Chart quan trọng cần text summary và table/detail alternative cho dữ liệu chính.
- Chart responsive bằng cách reflow, giảm tick hoặc ưu tiên series chính; không ép label nhỏ, xoay khó đọc hoặc tạo page overflow.
- Loading dùng skeleton cùng footprint; empty không render khung axis vô nghĩa; error có retry action và giữ context/range đang xem.
- Realtime view hiển thị current value, thời điểm cập nhật cuối và trạng thái stale. Khi dữ liệu cập nhật nhanh, cung cấp pause/freeze, tôn trọng `prefers-reduced-motion` và aggregate/downsample khi mật độ làm giảm readability hoặc interaction.

## Interaction And Navigation

### Dialog And Destructive Confirmation

Chọn overlay theo mục đích, không theo hình thức:

| Nhu cầu                                                    | Component            |
| ---------------------------------------------------------- | -------------------- |
| Form, lựa chọn hoặc tác vụ có thể hủy an toàn              | `<Dialog>`           |
| Xác nhận hành động quan trọng, khó hoặc không thể hoàn tác | `<AlertDialog>`      |
| Thông báo không cần chặn workflow                          | `<Alert>` hoặc toast |

- Mọi `Dialog` và `AlertDialog` phải có title hiển thị. Description phải giải thích mục đích, tác động hoặc hậu quả đủ để người dùng quyết định.
- Không dùng `AlertDialog` cho form, input, lựa chọn thông thường hoặc nội dung chỉ để đọc; các trường hợp này dùng `Dialog`.
- Dialog phải có cách đóng hiển thị rõ. Focus di chuyển vào overlay khi mở, bị giới hạn phù hợp trong overlay và trở về trigger hoặc điểm tiếp theo hợp lý khi đóng.
- Không hiển thị confirmation cho hành động dễ hoàn tác hoặc không có hậu quả đáng kể.

Delete confirmation tuân theo pattern sau:

- Trigger là button có label dùng `variant="destructive"`; icon dùng `Trash2Icon` và `data-icon="inline-start"`. Icon-only trigger phải có accessible name và tooltip.
- Trong table row hoặc menu dày đặc, ưu tiên destructive menu item thay vì lặp nhiều destructive button nổi bật.
- Dùng `AlertDialogContent size="sm"` với `AlertDialogMedia`, `AlertDialogTitle`, `AlertDialogDescription` và `AlertDialogFooter`.
- `AlertDialogMedia` dùng `Trash2Icon` với semantic tokens `bg-destructive/10 text-destructive`; không thêm raw palette hoặc manual dark-mode overrides.
- Title hỏi trực tiếp về đối tượng cần xóa. Description nêu rõ đối tượng, dữ liệu liên quan và tính không thể hoàn tác; tránh copy chung chung như “Bạn có chắc không?”.
- Cancel đứng trước Delete trong DOM và dùng `variant="outline"`. Confirm action dùng `variant="destructive"`; không tự dựng destructive chrome bằng `className`.
- Copy phải lấy từ dictionary. Không hardcode label, title, description hoặc pending text trong feature component.
- Với async delete, dùng controlled state, giữ dialog mở trong khi pending hoặc khi có lỗi, disable cả Cancel và Delete, hiển thị `<Spinner>`, chỉ đóng sau thành công. Nếu chặn hành vi đóng mặc định của `AlertDialogAction`, gọi `event.preventDefault()` trước khi chạy action.
- Async delete không được khóa dialog vô hạn. Timeout hoặc error phải bật lại controls, hiển thị lỗi có recovery path và cho phép retry hoặc cancel.

```tsx
<AlertDialog>
  <AlertDialogTrigger asChild>
    <Button type="button" variant="destructive">
      <Trash2Icon data-icon="inline-start" />
      {t.delete}
    </Button>
  </AlertDialogTrigger>

  <AlertDialogContent size="sm">
    <AlertDialogHeader>
      <AlertDialogMedia className="bg-destructive/10 text-destructive">
        <Trash2Icon />
      </AlertDialogMedia>
      <AlertDialogTitle>{t.deleteTitle}</AlertDialogTitle>
      <AlertDialogDescription>{t.deleteDescription}</AlertDialogDescription>
    </AlertDialogHeader>

    <AlertDialogFooter>
      <AlertDialogCancel variant="outline">
        {dictionary.common.cancel}
      </AlertDialogCancel>
      <AlertDialogAction variant="destructive">{t.delete}</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

### Feedback And Recovery

- Submit thành công có feedback ngắn và chuyển đến destination phù hợp mà không phá Back behavior hoặc context cần giữ.
- Pending state không thay đổi layout đột ngột; spinner hoặc progress thay feedback cùng vị trí và chỉ disable phạm vi control liên quan.
- Error hiển thị gần nguồn phát sinh, nêu nguyên nhân có ích và recovery action; timeout phải cho retry hoặc cancel.
- Toast và dynamic status không cướp focus, được thông báo qua live region phù hợp và không thay thế field-level hoặc blocking error.

### URL State, Search And Pagination

- Filter, search, sort, `page` và `size` nằm trong URL để deep link, refresh và Back/Forward khôi phục đúng view.
- Khi search, filter, sort hoặc page size đổi, xóa param rỗng và reset `page` về `1` khi page hiện tại có thể không còn hợp lệ.
- Search dùng `type="search"`, có label hiển thị hoặc `sr-only`, debounce khoảng `300ms` và không cần Search button nếu không có business requirement.
- Search nằm ở leading area, full-width trên mobile và có width giới hạn trên desktop; pending feedback giữ nguyên footprint của control.
- Page-size selector nằm trong footer pagination cạnh điều hướng, với options `10`, `20`, `50`, `100` và mặc định `10`; không lặp trên toolbar. Giá trị đang chọn chỉ hiển thị số dòng.
- Sort pending chỉ disable control tương ứng; page-size pending chỉ disable selector tại footer. Cả hai giữ nguyên footprint của control.

### Quick Detail Overlay

Signapse entity quick detail là local, modal reading overlay cho một entity đang được xem; không phải ecommerce “quick view”, không phải global intercepted route và không phải mode mới của shared `Drawer` primitive.

#### Scope And Resolver

- Chỉ `event` và `news-article` có quick detail. Owner được chấp thuận hiện tại là Dashboard, Graph View và Market Charts; màn mới chỉ được thêm owner khi giữ context nền có giá trị rõ ràng, qua design review/proposal riêng.
- Graph View node inspector vẫn là summary/decision surface. Không gọi Event quick detail là “Inspector” để tránh lẫn với component đó.
- Mỗi owner có tối đa một entity quick detail đang mở; không nested overlay, không quick-detail back-stack và không thay nội dung bằng entity khác từ cross-entity action.
- Resolver là policy duy nhất: entity kind chọn profile (`event` → **Event inspection**, `news-article` → **Article reader**); host surface và effective CSS viewport chọn placement. Trigger/caller không tự truyền mode, direction hoặc width tùy ý.
- Open/close overlay không đổi URL và không dùng `router.back()`, `router.push()` hoặc `router.replace()` chỉ để quản lý drawer state. Canonical routes `/events/{id}` và `/news-articles/{id}` vẫn là full detail pages cho normal link, reload, copied URL, direct navigation và list/detail CRUD.
- Proposal dùng route interception cần nêu vì sao local state không đủ, phạm vi link, hành vi Back/Forward và direct URL, cách giữ workspace nền và cách dọn source.

#### Profiles And Content

- **Event inspection** là scan surface với tiêu đề, mô tả hoặc summary ngắn, thời gian chính, confidence nếu có, tối đa bốn evidence và bốn related assets. Canonical Event page là nơi xem sâu hơn. Bỏ enrichment status khỏi nội dung, kể cả badge, nhãn và phần giải thích. Trạng thái tải, lỗi, không tìm thấy và thiếu quyền theo [Interaction, State And Accessibility](#interaction-state-and-accessibility).
- **Article reader** hiển thị toàn bộ bài theo thứ tự đọc: title, provenance, publication metadata, original-source link, optional feature image và safe Markdown. Không thêm linked-event review, operational panel hay page shell.
- Article prose luôn dùng readable measure `max-width: 72ch`, dù outer sheet rộng hơn. Image/media có thể rộng theo reader panel; table, code và content intrinsically wide chỉ scroll trong surface chủ đích, không tạo page overflow.
- Với cùng bản ghi và quyền truy cập, Wide, Compact và Mobile giữ đủ thông tin, section và hành động của profile. Viewport quyết định bố cục, xuống dòng và vùng cuộn.
- Khi Event inspection nằm trong bottom sheet, cụm facts/evidence/asset có `max-width: 64rem` và căn giữa. Cross-entity evidence action đi tới canonical News route trong cùng tab, không mở Article reader lồng bên trong Event inspection.
- Canonical “Open full event/article” là action internal cùng tab trong sticky header. Original source là action provenance thứ cấp trong Article reader, không thay thế canonical action.

#### Placement And Geometry

| Effective CSS viewport | Event inspection | Article reader |
| --- | --- | --- |
| Mọi owner được chấp thuận từ `1440px` | right-side sheet bám viewport, tối đa `32rem`, cao `100dvh` | right-side sheet bám viewport, tối đa `44rem`, cao `100dvh` |
| Mọi owner được chấp thuận từ `768px` đến dưới `1440px` | bottom sheet, content-fit, `max-height: min(60dvh, 36rem)` | bottom sheet, `height: min(72dvh, 48rem)` |
| Mọi owner dưới `768px` | bottom sheet, content-fit, tối đa `90dvh` | bottom sheet, cao `90dvh` |

- Quick Detail side sheet ở wide desktop bám cạnh phải của viewport overlay đang hoạt động; không owner nào tự chọn placement hoặc bị giới hạn bởi grid 12 cột/module. Ngưỡng `1440px` dựa trên effective CSS viewport, không đổi theo trạng thái sidebar.
- Fullscreen Market Charts giữ fullscreen và render overlay trong fullscreen portal container; đây là exception theo host, không phải profile mới.
- Resize hoặc browser zoom re-resolve placement theo effective CSS viewport, giữ entity, modal focus và vị trí cuộn. Transition không phát lại opening animation và phải tôn trọng `prefers-reduced-motion`.

#### Interaction, State And Accessibility

- Overlay là modal. Header sticky có localized entity/state title, Close thấy được và canonical action; trên mobile có thể xếp hai hàng. Không thêm profile prefix hoặc generic owner/source description chỉ để phân loại overlay. Không dùng sticky footer chỉ để lặp action.
- Khi mở, focus vào Close; khi đóng bằng Close, Escape, backdrop trên desktop hoặc swipe-down trên mobile, focus trở về đúng trigger. Focus trap, keyboard order và visible focus phải giữ đúng khi placement đổi do resize/zoom.
- Body là vùng scroll duy nhất. Loading, error, missing và access-denied giữ profile/placement của entity đích; skeleton mirror resolved geometry và overlay không remount/animate lần hai khi dữ liệu về.
- Mọi state có accessible title; loading được công bố busy, còn loading/error/missing/access-denied feedback được công bố trong body bằng state-specific text và live-region phù hợp.
- Dữ liệu là snapshot trong một lần mở: không tự refetch/reflow nội dung khi người dùng đang đọc; lần mở mới hoặc retry chủ đích mới lấy dữ liệu mới. Đóng rồi mở lại bắt đầu từ đầu nội dung.

## Content And Language

- Mỗi screen chỉ hiển thị text giúp người dùng ra quyết định hoặc hoàn thành task; không lặp ý nghĩa của breadcrumb, control hoặc metric.
- Tránh decorative badge, body heading lặp page identity, hero copy, `CardDescription`, placeholder panel hoặc implementation-detail copy không có decision value.
- Dense data screen ưu tiên controls và primary data; long copy, roadmap/future notes và legal/vendor notes chuyển sang tooltip, help text, footer legal area hoặc docs.
- Copy hướng người dùng lấy từ dictionary và hiển thị theo locale hiện tại. [Cấu hình locale](../../app/lib/i18n/config.ts) hỗ trợ tiếng Việt và tiếng Anh, mặc định tiếng Việt. Bản tiếng Việt phải tự nhiên, đúng dấu. Dùng helper theo [chuẩn localization](../../CONTRIBUTING.md#locale-validation-and-api-contracts).
- Vendor/license attribution phải ở vị trí người dùng truy cập được khi rời main surface.

## UI Design Gate

Effective 2026-10-30, this section owns FE execution of the accepted design gate: sufficient direction permits implementation without a complete mockup set. Planning/coordinator owns accepted direction and fixed constraints; FE owns routine detail within that direction. No Planning policy fetch is required to implement or review.

- In each assigned UI Survey, Implement and Review session, including resume, read the live parent. Use the approved PNG on the Jira source issue as the design reference, including when reusing an approved design. If no approved image applies and the contract identifies a sufficient established pattern, use that pattern.
  1. Follow the Subtask's design reference to the Jira source issue. In `Design`, select the active PNG for the assigned screen, viewport or state and match its attachment ID and filename against that issue's attachment list.
  2. Call `downloadJiraIssueAttachment` with that ID and a file path in a temporary directory unique to the run. If the connector returns `downloadCommand`, run it within that tool call sequence and keep the command and credentials out of the output. Open the downloaded file with `view_image` and inspect the visual result against the affected flow, fixed constraints and AC.
- For a new or changed layout, inspect the accepted reference before choosing components. In the Survey handoff (`Hướng làm`), describe what users need to read together or act on and how the layout preserves that relationship. If the AC require content absent from the reference, state where and when it will appear. If that placement would change the approved hierarchy or obstruct the main task, show the coordinator the specific trade-off and resolve it before implementing that part.
- When the accepted contract selects a UI pattern, use its named primitives, their composition and the interaction they provide. Adapt the sample to the repository preset, product data, localization and accessibility requirements. If a named primitive is missing locally, inspect its source and the registry item for the configured preset. Bring any proposed change to the accepted structure or interaction to the coordinator with the concrete constraint and the user-visible difference.
- FE may complete spacing, responsive/reflow and loading/empty/error presentation using this design system and shared patterns without separate approval for each detail. Preserve accepted behavior, permissions, data, localization/copy, accessibility and explicitly fixed visual/interaction choices. An undrawn state still needs its required behavior.
- For a missing or unreadable approved PNG, or a conflict with the AC, give the coordinator the Jira source issue, affected AC/check and the gap to resolve. Continue independent work and apply the [local blocker policy](../../CONTRIBUTING.md#blockers-and-resume). Resume the dependent comparison once the applicable Jira PNG opens and any conflict is settled.
- Before In Review, merge or Done, follow [FE test ownership](../../CONTRIBUTING.md#test-ownership-and-selection) for design comparison and handoff. Record the candidate, design reference, theme, state, viewport and sidebar mode for confirmed observations. Resolve observed defects in scope before handoff.
- Changed accepted direction/constraints invalidate affected evidence and require reassessment. Do not change requirements or expected results to fit code; routine detail completion does not require a design revision first.
- For direct UI work, use the supplied accepted scope and references for the same comparison before handoff. Direct work retains its existing authority and lifecycle.

## Responsive Contract

This is the complete FE execution contract for dashboard layout and verification, aligned with the accepted shared design rules of 2026-10-26. Maintainers coordinate shared changes with Planning; workers use this local section without fetching policy pages. Feature exceptions require explicit acceptance. Landing remains outside this dashboard contract.

### Viewport Groups And Reference Frames

Đo bằng chiều rộng CSS viewport hiệu lực, kể cả khi browser zoom; không dùng loại thiết bị hoặc user agent. Hai breakpoint cấp layout là `768px` và `1440px`.

| Nhóm | Chiều rộng CSS viewport | Frame đại diện | Bố cục mặc định |
| --- | --- | --- | --- |
| Mobile | Dưới `768px` | `390×844` | Một cột nội dung chính; sidebar mở bằng overlay; toolbar/search reflow theo chiều rộng. |
| Compact | Từ `768px` đến dưới `1440px` | `1024×768` | Sidebar mặc định thu gọn; nội dung 1–2 cột theo khoảng trống thực tế. |
| Wide | Từ `1440px` | `1520×1024` | Sidebar mặc định mở rộng; dùng bố cục desktop đã duyệt và content-width mode phù hợp. |

Đây là defaults cho shell; giữ khả năng người dùng đóng/mở sidebar khi đủ chỗ và không tự ghi đè lựa chọn trên mỗi resize. Frame đại diện là reference thiết kế/kiểm tra, không phải kích thước cố định của runtime. Layout co giãn liên tục giữa các mốc; số cột và wrap của component phụ thuộc chiều rộng container khả dụng. Utility breakpoint cục bộ chỉ phục vụ reflow, không tạo thêm mode cấp ứng dụng hoặc thay resolver đã chốt.

### Required Behavior

- Giữ nội dung, thứ tự đọc và thao tác chính truy cập được ở mọi nhóm. Không thu nhỏ chữ/control chỉ để ép desktop vừa mobile; metadata thứ cấp có thể gộp/ẩn khi vẫn có đường truy cập cần thiết.
- Không có horizontal overflow toàn trang. Table, chart, code hoặc media rộng chỉ scroll trong surface chủ đích; toolbar, form và pagination reflow trong container. Giữ các content-width modes và readable measure của từng surface.
- Mobile/coarse pointer có đường click/tap cho hành trình chính; không phụ thuộc hover. Giữ keyboard, visible focus và touch targets theo mục Accessibility bên dưới.
- Resize, zoom và đổi placement giữ draft/input, selected entity và reading context khi surface còn mở; không reset dữ liệu chỉ vì đổi nhóm viewport. Header/composer/actions không che nội dung hoặc focus; vùng cuộn chủ đích phải rõ.
- Quick detail dùng geometry tại [Placement And Geometry](#placement-and-geometry): bottom sheet dưới `1440px`, side sheet từ `1440px`, giữ profile Event/Article và fullscreen portal exception. Không áp rule sidebar để tự thay placement drawer.
- Loading/skeleton, empty, error và permission states phải reflow tương ứng với layout cuối.

### Design And Verification Coverage

- Feature mới hoặc layout đổi đáng kể dùng nguồn đại diện hoặc pattern hiện có đủ định hướng theo UI Design Gate. FE tự hoàn thiện responsive theo shared rules; chỉ yêu cầu thêm reference khi còn quyết định quan trọng ngoài quyền FE. Không bắt có mockup Wide/Mobile/Compact riêng trước implementation.
- FE đối chiếu viewport, theme, trạng thái và các điểm chuyển `767/768px` hoặc `1439/1440px` bị ảnh hưởng theo UI Design Gate. QA kiểm trình duyệt ở chiều rộng `360px`, zoom thực `200%` và các điểm chuyển liên quan, gồm focus và overflow.
- Bằng chứng bàn giao ghi viewport/zoom, state, sidebar mode đã kiểm, kết quả và giới hạn chưa kiểm. Không báo responsive đạt chỉ từ một screenshot desktop hoặc việc tồn tại responsive classes.
- Handoff dùng rule execution tại đây và ngoại lệ feature đã được chấp nhận. Thiếu mobile reference không tự chặn implementation; nêu và giữ phần phụ thuộc khi có mâu thuẫn hoặc quyết định quan trọng ngoài quyền FE.

## Accessibility And Responsive Behavior

- Mục tiêu là WCAG 2.2 AA trong cả light và dark mode. Chữ thường đạt tối thiểu `4.5:1`, chữ lớn đạt `3:1`. Dấu hiệu thị giác cần để nhận biết control đang hoạt động hoặc trạng thái của nó, kể cả focus, đạt `3:1` so với màu liền kề.
- Ưu tiên native semantic elements. Mỗi page có một `<h1>`, heading hierarchy tuần tự và skip link đến main content khi có repeated navigation.
- Mọi interaction dùng được bằng keyboard với tab order hợp lý; focus luôn nhìn thấy, không bị sticky surface che và được quản lý đúng sau route change.
- Dialog/overlay restore focus an toàn; icon-only control có accessible name. Meaningful image có `alt`, decorative image dùng `alt=""`.
- Mọi control vào/thoát fullscreen hoặc mở rộng/thu gọn surface theo fullscreen pattern phải dùng nhất quán Lucide `Maximize` khi mở rộng và `Minimize` khi thu gọn; không dùng các biến thể `Expand`, `Maximize2` hoặc `Minimize2` cho hành động này.
- Search, form controls và switches có label phù hợp; error và dynamic status vừa hiển thị trực quan vừa được thông báo qua `aria-live`, `role="alert"` hoặc primitive tương đương.
- Không dùng color làm tín hiệu duy nhất; status cần thêm text, icon, sign, shape hoặc pattern phù hợp.
- Icons trong button dùng wrapper `data-icon` treatment.
- Interactive target tối thiểu `24×24` CSS px; ưu tiên `44×44` px trên mobile hoặc coarse pointer mà không làm giảm density desktop.
- Motion phải có mục đích, không block interaction và tôn trọng `prefers-reduced-motion`.
- Skeleton và Suspense fallback mirror final layout ở mọi breakpoint.
- Desktop, tablet, mobile và zoom `200%` giữ hierarchy, không mất nội dung/chức năng và không tạo horizontal overflow ngoài surface chủ đích.

## UI Review Criteria

Khi implement hoặc review UI, kiểm tra các state và breakpoint liên quan:

- Khi thay đổi màu, nền hoặc cách hiển thị trạng thái, kiểm contrast ở light và dark mode tại các nơi dùng bị ảnh hưởng. Nếu vấn đề thuộc preset gốc, ghi nhận ở phạm vi design system theo [Theme And Component Chrome](#theme-and-component-chrome).
- Light mode và dark mode.
- Sidebar mở rộng và collapsed.
- Content-width mode khớp primary task của route: `bounded` chỉ cho overview/decision surface, `fluid` cho list/table/data surface và `canvas` cho interactive workbench.
- Desktop, tablet và mobile width, bao gồm sidebar mở rộng/collapsed tại 1440, 1920 và 2560px.
- Entity quick detail: resolver `event`/`news-article`, approved owner, một modal duy nhất, canonical URL không đổi khi mở/đóng, đúng profile content và không nested/back-stack.
- Entity quick detail placement tại `767px`, `768px`, `1439px`, `1440px`, desktop rộng và zoom `200%`; mọi owner dùng side sheet chung từ `1440px`, bottom-sheet fallback dưới ngưỡng và fullscreen giữ portal cục bộ.
- Entity quick detail accessibility: sticky header có entity/state title/Close/canonical action, không có profile prefix hoặc generic header description, body là scroll region duy nhất, focus vào Close rồi quay về trigger, dismissal keyboard/pointer/touch, state busy/error/denied được công bố và reduced motion không replay opening animation.
- Với Event inspection, dùng event có trạng thái `ENRICHED` để kiểm nội dung theo [Profiles And Content](#profiles-and-content). Đối soát trạng thái loading, error, missing và access-denied theo [quy tắc tương tác](#interaction-state-and-accessibility).
- Khi đổi hành vi responsive của form hoặc overlay, quan sát thao tác resize hoặc zoom trong lúc surface đang mở và kiểm ngữ cảnh theo [Responsive Contract](#responsive-contract). Với quick detail, kiểm đủ thông tin và hành động qua các mode liên quan theo [Profiles And Content](#profiles-and-content).
- List normal state.
- List empty state.
- Loading skeleton.
- Error boundary.
- Permission denied.
- Create form.
- Edit form.
- Delete confirmation.
- Workbench idle/loading/success/error.
- Chart loading/empty/error, keyboard interaction, text/table alternative và responsive behavior.
- Khi đổi cách hiển thị dữ liệu chart, đối chiếu axis, legend hoặc tooltip bị ảnh hưởng với fixture đại diện theo [Data Visualization And Financial Data](#data-visualization-and-financial-data).
- Realtime current value, last-updated, stale state, pause/freeze và reduced motion.
- Semantic heading, skip link, route-change focus, focus ring và keyboard navigation.
- Non-color status cues, target size và zoom `200%`.
- Form labels, placeholder khi field rỗng theo phần Forms (create và edit sau khi xóa giá trị), announced errors, recovery action, unsaved-change protection và data retention sau lỗi.
- Bounded content giữ cap và căn giữa; fluid/canvas không bị page-level cap; loading, empty, error và permission-denied state mirror mode của content thật.
- Horizontal overflow chỉ xuất hiện bên trong surface chủ đích.
- Không có mojibake.
- Kiểm nguồn dictionary và copy hiển thị theo locale áp dụng, gồm bản tiếng Việt tự nhiên và đúng dấu theo [Content And Language](#content-and-language).

Ưu tiên finding theo các UI drift category: shadcn chrome, toolbar/table spacing, main-card shell, form shell, table/chart surface, skeleton mismatch, URL/search state, accessibility regression, stale-data ambiguity, recovery gap, UI copy noise và non-Vietnamese UI copy. Nếu visual direction làm giảm readability hoặc data density cần thiết, ưu tiên readability và decision path.
