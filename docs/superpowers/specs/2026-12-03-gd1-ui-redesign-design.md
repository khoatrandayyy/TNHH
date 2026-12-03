# Thiết kế: Code lại giao diện GĐ1 theo bản Stitch (Arctic + Amber)

Ngày: 03/12/2026 · Người yêu cầu: ethan2204 · Trạng thái: chờ duyệt

## 1. Mục đích và lý do

Giao diện GĐ1 đang chạy được nhưng chưa đẹp và chưa đồng bộ. Trước buổi trình bày trước hội đồng, nhóm muốn toàn bộ GĐ1 khớp với các bản Stitch đã duyệt trong phiên thiết kế ngày 03/12/2026: hệ màu Arctic + Amber, phông Be Vietnam Pro, ít chữ, dịu mắt. Đồng thời chốt một file ràng buộc UI/UX (`docs/design/ui-ux-constraints.md`) để sau này mọi màn mới (kể cả GĐ2) theo đúng đó, không thiết kế lại.

Thành công là: mở từng màn GĐ1 cạnh ảnh Stitch tương ứng thì thấy cùng màu, cùng bố cục, cùng câu chữ; mọi test hiện có vẫn qua (sau khi sửa câu chữ có chủ đích); luồng nghiệp vụ không đổi.

## 2. Mục tiêu / ngoài phạm vi / điều cấm

**Mục tiêu**
- Đổi theme sang Arctic + Amber (mã màu ở mục 5 của file ràng buộc).
- Dựng lại 3 khung: Đăng nhập (căn giữa), khung SV (thanh trên + tab dưới trên mobile), khung NV (header navy + thanh bên).
- Bỏ mục "Thông báo" khỏi thanh điều hướng và thanh tab SV; chuông là lối vào duy nhất (đã chốt phương án A).
- Làm lại 10 màn GĐ1 có bản Stitch, 2 hộp thoại (SV-02, SV-05) và các trạng thái rỗng / lỗi / đang tải / 403 cho khớp Stitch (phạm vi chi tiết ở 5.7).
- Thêm chuyển động bằng thư viện Motion theo quy tắc ở file ràng buộc.
- Viết `docs/design/ui-ux-constraints.md`.

**Ngoài phạm vi**
- GĐ2 (TM-01…TM-05): dừng, không đụng.
- API, Prisma, logic nghiệp vụ, quy tắc BR: không đổi.
- Bản mobile riêng cho cổng NV (wireframe mục 14: NV tối ưu cho máy ≥ 1024px).
- Chế độ tối.

**Điều cấm (làm thì coi như hỏng dù vẫn chạy)**
- Hơn một nút cam trên một khung nhìn.
- Chữ trắng trên `#F2A541`, `#7FB8D9`, `#5289AD`, `#698696`, `#E8833A`.
- Chuyển động làm chậm thao tác quầy của NV (quét mã → Enter phải phản hồi ngay), hoặc không tắt được khi bật "giảm chuyển động".
- Đổi luồng hoặc thêm bước bấm so với hiện tại.

## 3. Ràng buộc

- Giữ React 19 + Vite + Ant Design 5 + react-router 7. Không thêm Tailwind.
- Phông Be Vietnam Pro tự host qua `@fontsource` (đã có), không gọi Google Fonts lúc chạy.
- Test hiện có (`*.spec.tsx`, Vitest + Testing Library) bắt theo chữ và vai trò; khi đổi câu chữ theo Stitch phải sửa test cùng commit.
- `e2e/` và ảnh chụp trong `e2e/screenshots` là báo cáo QA cũ; không chạy lại trong phạm vi này, nhưng câu chữ thay đổi phải ghi vào ghi chú bàn giao.
- Làm trên nhánh mới tách từ `dev`.

## 4. Các phương án đã cân nhắc

**Code lại**
1. **Đổi nền móng trước, rồi làm lần lượt từng trang trên Ant Design** – *đã chọn*. Theme → khung → thành phần dùng chung → từng trang. Mỗi bước chạy và demo được, giữ trợ năng sẵn có của Ant Design, không đụng logic.
2. Viết lại bằng Tailwind, chép HTML Stitch – loại: hai hệ style song song, mất trợ năng của Ant Design, viết lại gần hết test, rủi ro cao trước buổi trình bày.
3. Chỉ đổi theme và khung – loại: các trang vẫn bố cục cũ, không đạt "đồng bộ".

**Chuyển động**
- a. Chỉ CSS + hiệu ứng sẵn có của Ant Design – đề xuất ban đầu.
- **b. Thêm thư viện Motion** – *người dùng chọn*. Lý do lợi thế: danh sách tự sắp xếp lại mượt (hàng chờ đổi vị trí, dòng NV-01 xử lý xong biến mất rồi dòng dưới trượt lên), hiệu ứng vào/ra nhất quán qua một chỗ cấu hình.
- c. Chuyển động trang trí – loại: trái yêu cầu "dịu mắt, ít rối".

## 5. Thiết kế

### 5.1 Nền móng
- `theme/tokens.ts`: thay bảng màu bằng token Arctic + Amber (danh sách đầy đủ ở file ràng buộc, mục 2). Giữ cấu trúc export `color`, `radius`, `space`, `font`, thêm `motion` (thời lượng, đường cong).
- `theme/antd-theme.ts`: `colorPrimary` = `#2E6F96` (link, focus, tab, ô nhập), `Button.colorPrimary` = `#F2A541` với `primaryColor` = `#243C4C`; `colorText` = `#243C4C`; `colorBgLayout` = `#F4FCFB`; `colorBorder` = `#698696` (ô nhập), `colorBorderSecondary` = `#ACBCBF`; Table header `#DCEBF5`; Menu mục chọn nền `#DCEBF5` chữ navy (vạch trái 4px `#2E6F96` làm bằng CSS).
- `theme/global.css`: viền nút chính, focus 3px `#2E6F96` cách 2px (trên nền navy: `#7FB8D9`), xoá quy tắc màu cũ.

### 5.2 Khung
- **Đăng nhập** (`LoginPage`, `login.css`): nền navy `#243C4C` + 2 quầng mờ (`#7FB8D9` trên trái, `#E8833A` dưới phải); cột giữa 440px: logo + "Thư viện ĐT06", câu "Mượn sách, xếp hàng chờ dễ dàng." + gạch chân cam 3px, thẻ trắng (Email, Mật khẩu có nút mắt, dải lỗi, nút cam "Đăng nhập"). Bỏ link "Kiểm tra tình trạng hệ thống" khỏi trang (route `/status` giữ nguyên).
- **Khung SV** (`StudentLayout`, `nav.tsx`): `STUDENT_NAV` còn 2 mục (Tìm học liệu, Yêu cầu của tôi). Thanh trên navy 64px, mục đang chọn là chip `#7FB8D9` chữ navy, badge cam chữ navy; phải: chuông + tài khoản. Dưới 640px: thanh trên 56px ("ĐT06" + chuông), thanh tab dưới 64px 2 tab. Route `/student/notifications` giữ nguyên, vào từ "Xem tất cả" trong chuông.
- **Khung NV** (`StaffLayout`): header navy + chip "Nhân viên" + tài khoản (không chuông – xem 5.7); thanh bên trắng 248px, mục chọn nền `#DCEBF5` + vạch trái 4px `#2E6F96`, badge đếm việc tồn (Cần giữ bản, Đối chiếu) màu cam chữ navy – nguồn số ở 5.7.

### 5.3 Thành phần dùng chung (thư mục `components/`)
- `StatusTag`: một chỗ ánh xạ trạng thái → kiểu (success / warning / info / error / neutral), luôn icon + chữ.
- `EmptyState` (đã có, làm lại): hình nét `#5289AD`, tiêu đề, gợi ý, hành động tuỳ chọn (nút ghost).
- `ErrorBanner`: dải `role="alert"`, nút "Thử lại", không xoá dữ liệu đang nhập.
- `ListSkeleton`: khung xương đúng hình thẻ/hàng, có dải sáng lướt.
- `ConfirmSheet`: desktop là `Modal` bo 24px; dưới 640px là `Drawer` đặt dưới (bottom sheet) phủ cả thanh tab. Nút an toàn được focus sẵn.
- `PageHeader` (đã có): tiêu đề 28/700 + dòng gợi ý `#2E6F96`.

### 5.4 Từng trang (đối chiếu ID Stitch ở file ràng buộc, mục 9)
- SV-01 `StudentSearchPage`: dải `#DCEBF5` sau ô tìm 56px; danh sách thẻ (không bảng); nút dòng: "Gửi yêu cầu" navy, "Xếp hàng chờ" ghost; không nút cam.
- SV-02: hộp xác nhận / bottom sheet với số vị trí lớn, nút cam "Xếp hàng chờ" / "Gửi yêu cầu"; sau gửi: thông báo nổi 4 giây có link "Xem yêu cầu".
- SV-03/05 `MyRequestsPage`: tab phân đoạn; thẻ "Được giữ" nổi bật (viền 2px `#2E6F96`, vạch trái 6px cam); vị trí hàng chờ là số lớn; "Hủy yêu cầu" nút đỏ nhạt; xác nhận hủy dùng `ConfirmSheet` (nút đỏ + nút navy focus sẵn).
- SV-04 `NotificationsPage`: danh sách trong một thẻ; chưa đọc = chấm cam + chữ đậm + nền `#DCEBF5`.
- NV-01 `PendingHoldsPage`: hàng đang làm nền `#FFF4E6` + vạch trái cam, chỉ hàng này có nút cam "Giữ bản"; lỗi xung đột hiện ngay dưới hàng.
- NV-02 `HandoverPage`, NV-03 `ReturnsPage`: ô quét 56px tự focus; NV-03 có khối kết quả lớn "Đặt lên kệ giữ cho …".
- NV-04 `ReconcilePage`: không nút cam; dòng xử lý xong (tab "Chờ về kệ") mờ đi rồi rút khỏi danh sách; không có "Hoàn tác".
- NV-05 `HistoryLookupPage`: 2 cột, dòng thời gian bên phải.
- NV-06 `CatalogPage`: nút cam "Thêm đầu sách"; hộp thêm bản sao dùng nút navy.
- Trạng thái: không tìm thấy, NV chưa có việc, 403 (`ForbiddenPage`), lỗi mạng + khung xương.

### 5.5 Chuyển động (Motion)
- Gói `motion` (import `motion/react`), bọc app bằng `<MotionConfig reducedMotion="user">` và `LazyMotion` + `domAnimation` để giữ gói nhẹ.
- Dùng Motion cho: danh sách có `layout` + `AnimatePresence` (NV-01, NV-04, SV-03, SV-04), số trên chuông nhảy nhẹ khi tăng, trang vào mờ dần 150ms, thông báo nổi trượt vào.
- Giữ hiệu ứng sẵn có của Ant Design cho Modal / Drawer / Dropdown / Popover (không chồng hai hệ lên một thành phần).
- Quy tắc thời lượng và những gì cấm ở file ràng buộc, mục 6.

### 5.6 File ràng buộc
`docs/design/ui-ux-constraints.md` – viết cùng thiết kế này; là nguồn sự thật cho **toàn hệ thống** (GĐ1, GĐ2 và màn chưa có bản Stitch). Người dùng chốt:
- Màn chưa có bản Stitch dựng theo mẫu màn Stitch gần nhất.
- Nội dung và luồng theo SRS và plan.
- Chỉ sửa UX / giao diện; không tự sửa hay bịa thêm chức năng, bước, dữ liệu, câu chữ nghiệp vụ, kể cả khi luồng có thiếu sót. Thiếu sót thì ghi lại để nhóm quyết.

Áp dụng ngay cho việc code lại GĐ1: các trang không có bản Stitch (hồ sơ SV, tình trạng hệ thống, PlaceholderPage) theo mẫu gần nhất; câu chữ Stitch nào khác SRS thì theo SRS.

### 5.7 Quyết định bổ sung sau khi soát

**Người dùng chốt**
- NV-04: **bỏ "Hoàn tác"**. Bấm "Đã cất về kệ" gửi lệnh ngay như hiện tại; dòng mờ đi rồi rút khỏi danh sách (Motion). Không đổi API.
- Thanh bên NV: **có số đếm việc tồn, lấy từ API sẵn có**. Layout NV gọi `/holds/pending` (đếm "Cần giữ bản") và `/history/reconciliation` cho 24 giờ gần nhất (chỉ đếm "Chờ về kệ"); làm mới khi đổi trang và sau mỗi thao tác thành công ở NV-01 / NV-04 (qua một context đếm dùng chung, có hàm `refresh()`). Số 0 thì ẩn badge.

**Quyết định của người viết (sửa được khi duyệt)**
- *Nguồn Stitch và thứ tự ưu tiên*: người làm đọc được dự án Stitch qua Stitch MCP (ảnh + HTML từng màn theo ID ở file ràng buộc mục 10). Khi mâu thuẫn: về nội dung và luồng **SRS và plan > code đang chạy > Stitch**; về giao diện **file ràng buộc > Stitch**. Phần Stitch vẽ mà API không có dữ liệu thì bỏ; không thêm bước bấm; câu chữ lấy theo Stitch trừ khi nó bịa dữ liệu.
- *Chuông NV*: **không thêm** chuông vào khung NV (không có loại thông báo nào cho nhân viên; thêm thì phải đụng API). Header NV: logo, chip "Nhân viên", tài khoản. File ràng buộc sửa theo.
- *Phạm vi trang*: 10 màn có bản Stitch (Đăng nhập, SV-01, SV-03 gồm SV-05, SV-04, NV-01→06) + hộp thoại SV-02 / SV-05 + 4 trạng thái. `StudentProfilePage` và `SystemStatusPage` không có bản Stitch: chỉ đổi theo token và thành phần dùng chung (PageHeader, thẻ, nhãn), không thiết kế lại. `PlaceholderPage` vẫn là phương án dự phòng trong `App.tsx` cho route chưa có trang; giữ nguyên, đổi token.

## 6. Thứ tự làm (gợi ý cho kế hoạch)
1. Nền móng (token, theme, global.css, Motion provider).
2. Khung (Đăng nhập, SV, NV) + bỏ mục Thông báo.
3. Thành phần dùng chung.
4. Trang SV (01→05) rồi trang NV (01→06), mỗi trang một commit kèm test.
5. Trạng thái rỗng / lỗi / 403.
6. Soát lại toàn bộ so với ảnh Stitch ở 375 / 768 / 1024 / 1440px.

## 7. Để người làm tự quyết
- Cách chia file CSS (giữ `layouts.css`, `login.css` hay gom).
- Hình minh hoạ trạng thái rỗng: SVG nét đơn tự vẽ, đúng màu.
- Cách vẽ quầng mờ nền đăng nhập (CSS radial-gradient hay blur).
