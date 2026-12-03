# Code lại giao diện GĐ1 (Arctic + Amber) – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Đưa toàn bộ giao diện GĐ1 (Đăng nhập, cổng SV, cổng NV, trạng thái rỗng/lỗi/403) về đúng hệ Arctic + Amber của bản Stitch, có chuyển động bằng Motion, không đổi luồng nghiệp vụ hay API.

**Architecture:** Đổi nền móng trước (token → theme Ant Design → CSS toàn cục → Motion), rồi khung (Đăng nhập, SV, NV), rồi thành phần dùng chung, cuối cùng từng trang. Mọi màu, cỡ, thời lượng lấy từ `theme/tokens.ts`; trang không tự đặt mã màu. Logic gọi API, state và câu chữ nghiệp vụ giữ nguyên.

**Tech Stack:** React 19, Vite 7, Ant Design 5.29, react-router 7, Motion 12 (`motion/react`), Vitest + Testing Library, pnpm workspace.

**Spec:** `docs/superpowers/specs/2026-12-03-gd1-ui-redesign-design.md` · Ràng buộc: `docs/design/ui-ux-constraints.md` (đọc cả hai trước khi làm bất kỳ task nào).

## Global Constraints

- Làm trên nhánh `feature/gd1-ui-redesign` tách từ `dev`. Không đụng `apps/api`, `packages/shared`, Prisma, GĐ2.
- Nội dung và luồng: SRS và plan > code đang chạy > Stitch. **Không đổi câu chữ nghiệp vụ, trường, bước bấm** đang có trong code (test hiện có đang khoá chúng). Thấy thiếu sót luồng: ghi vào `docs/design/ui-ux-followups.md`, không sửa.
- Giao diện: `docs/design/ui-ux-constraints.md` > Stitch. Mã màu chỉ dùng bảng mục 2 của file ràng buộc.
- Mỗi khung nhìn tối đa một nút cam (`Button type="primary"`). Nút cam chữ `#243C4C`.
- Phông duy nhất Be Vietnam Pro (đã tự host trong `global.css`).
- Chuyển động ≤ 300ms, chỉ `transform`/`opacity`, tắt khi `prefers-reduced-motion`. Không bọc Motion lên Modal/Drawer/Dropdown/Popover của Ant Design.
- Mỗi task kết thúc bằng `pnpm --filter @dt06/web test` và `pnpm --filter @dt06/web lint` đều qua, rồi commit (thông điệp tiếng Anh dạng `feat(web): …` / `style(web): …`, có dòng `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`).
- Màn tham chiếu Stitch: bảng ID ở mục 10 file ràng buộc. Không có quyền Stitch thì đối chiếu ảnh trong `docs/design/stitch/` (Task 1 tạo).

## Review Focus

- Người dùng bật "giảm chuyển động" (OS): mọi hiệu ứng Motion và CSS phải tắt, danh sách vẫn cập nhật đúng → test ở Task 7 (dòng bị xoá khỏi DOM ngay khi reduced motion) và soát tay ở Task 10.
- Màn 375px của SV: không cuộn ngang với tên sách rất dài (60+ ký tự, không dấu cách) → test ở Task 5 (thẻ có `overflow-wrap:anywhere`, kiểm bằng class) và soát tay ở Task 10.
- NV quét mã liên tục (Enter → Enter) trong lúc dòng trước đang chạy hiệu ứng rút: ô quét không mất focus, lệnh thứ hai không bị chặn → test ở Task 7 (PendingHolds: sau khi giữ bản, ô mã của hàng kế tiếp nhận focus) – giữ nguyên các test focus hiện có ở NV-02/NV-03.
- API đếm việc tồn lỗi hoặc chậm: thanh bên NV vẫn hiện, không badge, không thông báo lỗi → test ở Task 4.
- Hộp xác nhận phá hủy mở ra: nút an toàn được focus sẵn, Esc = huỷ; trên mobile bottom sheet phủ cả thanh tab → test ở Task 2 (`ConfirmSheet`: focus + `.ant-drawer-bottom`); thêm assert `zIndex` của Drawer > 10 (z-index thanh tab).

---

## File Structure

| File | Trách nhiệm |
|---|---|
| `apps/web/src/theme/tokens.ts` (sửa) | Token Arctic + Amber, trạng thái, motion |
| `apps/web/src/theme/antd-theme.ts` (sửa) | Theme Ant Design từ token |
| `apps/web/src/theme/global.css` (sửa) | Focus, nút chính, reduced motion, tiện ích `.num` |
| `apps/web/src/theme/MotionProvider.tsx` (mới) | `MotionConfig` + `LazyMotion` |
| `apps/web/src/components/StatusTag.tsx` (mới) | Nhãn trạng thái icon + chữ |
| `apps/web/src/components/ConfirmSheet.tsx` (mới) | Hộp xác nhận: Modal desktop / Drawer đáy mobile |
| `apps/web/src/components/ErrorBanner.tsx` (mới) | Dải lỗi `role="alert"` + Thử lại |
| `apps/web/src/components/ListSkeleton.tsx` (mới) | Khung xương thẻ/hàng |
| `apps/web/src/components/MotionList.tsx` (mới) | `AnimatedList` / `AnimatedItem` cho danh sách vào/ra |
| `apps/web/src/components/EmptyState.tsx`, `PageHeader.tsx`, `BrandMark.tsx`, `NotificationBell.tsx` (sửa) | Theo token mới |
| `apps/web/src/layouts/nav.tsx`, `StudentLayout.tsx`, `StaffLayout.tsx`, `layouts.css` (sửa) | Khung SV / NV |
| `apps/web/src/layouts/staff-counts.tsx` (mới) | Context đếm việc tồn NV |
| `apps/web/src/pages/**` (sửa) | Từng trang |
| `docs/design/stitch/*.png` (mới) | Ảnh tham chiếu từ Stitch |

---

### Task 1: Nền móng – token, theme, CSS toàn cục, Motion

**Files:**
- Modify: `apps/web/src/theme/tokens.ts`, `apps/web/src/theme/antd-theme.ts`, `apps/web/src/theme/global.css`, `apps/web/src/main.tsx`, `apps/web/package.json`
- Create: `apps/web/src/theme/MotionProvider.tsx`, `apps/web/src/theme/tokens.spec.ts`, `docs/design/stitch/` (ảnh)

**Interfaces:**
- Produces: `color` gồm `bg, surface, surfaceSky, surfaceWarm, surfaceDark, text, textMuted, textInverse, link, linkHover, focus, cta, ctaHover, accentBlue, accentSky, accentWarm, neutral, border`; `status: Record<'success'|'warning'|'info'|'error'|'neutral', { fg: string; bg: string }>`; `radius = { control: 12, card: 12, cardLg: 16, dialog: 24, pill: 999 }`; `space` giữ nguyên; `motion = { fast: 0.15, base: 0.2, list: 0.25, ease: [0.16, 1, 0.3, 1] as const }`; `<MotionProvider>{children}</MotionProvider>`.
- Giữ tạm các tên cũ `navy, muted, line, bgAlt, accent, info, warning, error, success` làm alias trỏ sang token mới cho tới khi Task 10 xoá (tránh vỡ trang chưa làm).

- [ ] **Step 1:** `git switch feature/gd1-ui-redesign` (đã tạo từ `dev`, đã có commit spec + ràng buộc + plan); `git merge dev` nếu `dev` có commit mới.
- [ ] **Step 2:** Xuất ảnh chụp các màn ở mục 10 file ràng buộc vào `docs/design/stitch/<ma-man>.png` (qua Stitch MCP `get_screen` → `download_file`). Không có quyền Stitch thì bỏ bước này và ghi vào commit.
- [ ] **Step 3: Viết test `tokens.spec.ts`**

```ts
import { antdTheme } from './antd-theme';
import { color, status } from './tokens';
it('CTA cam, chữ navy', () => {
  expect(color.cta).toBe('#F2A541');
  expect(antdTheme.components?.Button?.colorPrimary).toBe('#F2A541');
  expect(antdTheme.components?.Button?.primaryColor).toBe('#243C4C');
});
it('màu chính cho link/focus là #2E6F96, nền trang #F4FCFB', () => {
  expect(antdTheme.token?.colorPrimary).toBe('#2E6F96');
  expect(antdTheme.token?.colorBgLayout).toBe('#F4FCFB');
  expect(antdTheme.token?.colorText).toBe('#243C4C');
});
it('bảng trạng thái đúng file ràng buộc', () => {
  expect(status.success).toEqual({ fg: '#1E7A4F', bg: '#E8F5EE' });
  expect(status.warning).toEqual({ fg: '#A15C07', bg: '#FEF3E2' });
  expect(status.info).toEqual({ fg: '#2E6F96', bg: '#DCEBF5' });
  expect(status.error).toEqual({ fg: '#B42318', bg: '#FDECEA' });
  expect(status.neutral).toEqual({ fg: '#243C4C', bg: '#EEF3F6' });
});
```

- [ ] **Step 4:** Chạy `pnpm --filter @dt06/web test tokens` → FAIL.
- [ ] **Step 5:** Sửa `tokens.ts` theo Interfaces; `antd-theme.ts`: `colorPrimary #2E6F96`, `colorLink #2E6F96`, `colorLinkHover #1F5A80`, `colorText/colorTextHeading #243C4C`, `colorTextSecondary #2E6F96`, `colorBorder #698696`, `colorBorderSecondary #ACBCBF`, `colorBgLayout #F4FCFB`, `colorError #B42318`, `colorSuccess #1E7A4F`, `colorWarning #A15C07`, `colorInfo #2E6F96`, `borderRadius 12`, `borderRadiusLG 16`; `Button`: `colorPrimary #F2A541`, hover `#F4B860`, active `#E0901A`, `primaryColor #243C4C`, `defaultBorderColor #5289AD`, `defaultColor #243C4C`, pill; `Table.headerBg #DCEBF5`, `headerColor #243C4C`; `Menu.itemSelectedBg #DCEBF5`, `itemSelectedColor #243C4C`; `Modal.borderRadiusLG 24`; `Tabs`/`Segmented` theo `#DCEBF5`.
- [ ] **Step 6:** `global.css`: `body` nền `#F4FCFB` chữ `#243C4C`; focus `3px solid #2E6F96`, `outline-offset 2px`; `.on-navy :focus-visible` `#7FB8D9`; bỏ viền nút chính `#b7791f`; giữ `.num`, khối reduced-motion, skip-link.
- [ ] **Step 7:** `pnpm --filter @dt06/web add motion@^12`; tạo `MotionProvider` = `<MotionConfig reducedMotion="user"><LazyMotion features={domAnimation} strict>{children}</LazyMotion></MotionConfig>`; bọc trong `main.tsx` ngay trong `ConfigProvider`. Từ đây chỉ dùng `m.*` (không dùng `motion.*`) vì `strict`.
- [ ] **Step 8:** `pnpm --filter @dt06/web test && pnpm --filter @dt06/web lint && pnpm --filter @dt06/web build` → PASS.
- [ ] **Step 9:** Commit `feat(web): switch theme to Arctic + Amber and add Motion provider`.

### Task 2: Thành phần dùng chung

**Files:**
- Create: `components/StatusTag.tsx`, `components/ConfirmSheet.tsx`, `components/ErrorBanner.tsx`, `components/ListSkeleton.tsx`, `components/MotionList.tsx` và `*.spec.tsx` cho StatusTag, ConfirmSheet, ErrorBanner
- Modify: `components/EmptyState.tsx`, `components/PageHeader.tsx`, `components/BrandMark.tsx`

**Interfaces:**
- Consumes: `color`, `status`, `radius`, `motion` (Task 1).
- Produces:
  - `StatusTag({ kind, children, icon? }: { kind: 'success'|'warning'|'info'|'error'|'neutral'; children: ReactNode; icon?: ReactNode })` – icon mặc định: success `CheckCircleOutlined`, warning `WarningOutlined`, info `ClockCircleOutlined`, error `ExclamationCircleOutlined`, neutral không icon.
  - `ConfirmSheet({ open, title, children, okText, cancelText, onOk, onCancel, tone }: { open: boolean; title: ReactNode; children?: ReactNode; okText: string; cancelText: string; onOk: () => void | Promise<void>; onCancel: () => void; tone: 'primary' | 'navy' | 'danger' })` – `Modal` (bo 24, rộng 460) khi `Grid.useBreakpoint().sm !== false`, ngược lại `Drawer placement="bottom"` (bo trên 24, `zIndex` > thanh tab, nút xếp dọc rộng hết); `tone='danger'` → nút OK đỏ `#B42318`, nút huỷ navy được focus sẵn; `primary` → OK là nút cam; `navy` → OK nút navy. Đang `onOk` thì nút OK `loading`.
  - `ErrorBanner({ message, onRetry }: { message: ReactNode; onRetry?: () => void })`.
  - `ListSkeleton({ rows = 3, variant }: { rows?: number; variant: 'card' | 'row' })`.
  - `AnimatedList({ children }: { children: ReactNode })` (bọc `AnimatePresence initial={false}`) và `AnimatedItem({ id, children, as? }: { id: string; children: ReactNode; as?: 'div' | 'li' | 'tr' })` – `m.*` có `layout`, vào `opacity 0→1, y 8→0`, ra `opacity→0, height→0` trong `motion.list`.
  - `EmptyState`, `PageHeader` giữ nguyên props; `BrandMark({ inverse?, suffix?, compact? })` – `compact` hiện "ĐT06" (thanh trên mobile); ô logo nền `#7FB8D9`, icon sách navy; `suffix` hiện thành chip `#7FB8D9` chữ navy.

- [ ] **Step 1: Test StatusTag** – `render(<StatusTag kind="warning">Đang chờ</StatusTag>)`; expect text "Đang chờ"; phần tử có `style.color === 'rgb(161, 92, 7)'` và chứa icon `[aria-label="warning"]`.
- [ ] **Step 2: Test ConfirmSheet** – (a) desktop: `open`, `tone="danger"`, okText "Hủy yêu cầu", cancelText "Giữ yêu cầu" → `findByRole('dialog')`; `document.activeElement` có tên "Giữ yêu cầu"; bấm "Giữ yêu cầu" gọi `onCancel`. (b) mobile: mock `matchMedia` trả `matches:false` cho `min-width` → dialog nằm trong `.ant-drawer-bottom`. (c) `onOk` trả Promise chưa xong → nút "Hủy yêu cầu" có class `ant-btn-loading`.
- [ ] **Step 3: Test ErrorBanner** – `getByRole('alert')` chứa message; bấm "Thử lại" gọi `onRetry`; không có `onRetry` thì không có nút.
- [ ] **Step 4:** Chạy test → FAIL.
- [ ] **Step 5:** Viết các thành phần theo Interfaces (màu chỉ từ token). `EmptyState`: icon nét `#5289AD` trên nền tròn `#DCEBF5`, tiêu đề 20/600, gợi ý `#2E6F96`. `PageHeader`: tiêu đề 28/700 (dưới 640px: 24), mô tả `#2E6F96`.
- [ ] **Step 6:** Test + lint → PASS. Commit `feat(web): add shared status, confirm, error, skeleton and motion list components`.

### Task 3: Trang Đăng nhập căn giữa

**Files:**
- Modify: `apps/web/src/pages/LoginPage.tsx`, `apps/web/src/pages/login.css`
- Create: `apps/web/src/pages/LoginPage.spec.tsx`

**Interfaces:** Consumes `BrandMark`, token. Không đổi `useAuth`, luồng `onFinish`, câu báo lỗi, quy tắc form.

- [ ] **Step 1: Test** – render với `useAuth` giả trạng thái `unauthenticated`: có heading "Đăng nhập"; có text "Mượn sách, xếp hàng chờ dễ dàng."; có `getByLabelText('Email')`, `getByLabelText('Mật khẩu')`; `queryByText('Kiểm tra tình trạng hệ thống')` là null; đúng một nút `type=primary` ("Đăng nhập").
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Dựng lại theo Stitch `a3fd1b4e…`: nền `#243C4C` toàn màn + 2 quầng (radial-gradient `#7FB8D9` trên trái, `#E8833A` dưới phải, opacity ≤ 0.3, không chuyển động); cột giữa max 440px: `BrandMark inverse`, câu "Mượn sách, xếp hàng chờ dễ dàng." (24/600, `#F4FCFB`) + gạch cam 3×64px; thẻ trắng bo 24, padding 40 (mobile 24): tiêu đề "Đăng nhập", form như cũ, lỗi `role="alert"`, nút cam rộng hết 48px. Giữ câu "Tài khoản do thư viện cấp. Quên mật khẩu? Liên hệ quầy thư viện." (SRS) ở cuối thẻ, cỡ 14 `#2E6F96`; bỏ link `/status` và đồng hồ. Thẻ vào bằng `m.div` mờ + trượt 8px trong `motion.base`.
- [ ] **Step 4:** Test + lint → PASS. Soát tay 375 và 1440px. Commit `style(web): center login card on navy background`.

### Task 4: Khung SV và khung NV (+ đếm việc tồn)

**Files:**
- Modify: `layouts/nav.tsx`, `layouts/StudentLayout.tsx`, `layouts/StaffLayout.tsx`, `layouts/layouts.css`, `components/NotificationBell.tsx`, `App.tsx`
- Create: `layouts/staff-counts.tsx`, `layouts/StudentLayout.spec.tsx`, `layouts/StaffLayout.spec.tsx`

**Interfaces:**
- Produces: `STUDENT_NAV` còn 2 mục (`''` Tìm học liệu, `requests` Yêu cầu của tôi); hằng `STUDENT_NOTIFICATIONS_PATH = 'notifications'` dùng cho route.
- Produces: `StaffCountsProvider({ children })`, `useStaffCounts(): { pending: number | null; reshelve: number | null; refresh: () => void }` – gọi `GET /holds/pending` (độ dài mảng) và `GET /history/reconciliation` với `from = now−24h, to = now` (đếm `reshelve.length`); gọi khi mount, khi `pathname` đổi và khi `refresh()`; lỗi → giá trị `null`, không thông báo.
- `NotificationBell`: nút trên nền navy (icon `#F4FCFB`), badge `#F2A541` chữ navy; số badge bọc `m.span` `key={unreadCount}` nhảy `scale 1→1.2→1` trong `motion.fast`.

- [ ] **Step 1: Test StudentLayout** – render trong `MemoryRouter` tại `/student`: `getAllByRole('link', { name: 'Thông báo' })` không có (chỉ còn nút chuông `getByRole('button', { name: 'Thông báo' })`); có link "Tìm học liệu", "Yêu cầu của tôi"; link đang chọn có `aria-current="page"`.
- [ ] **Step 2: Test App route** – đăng nhập SV giả, vào `/student/notifications` → render `NotificationsPage` (heading "Thông báo").
- [ ] **Step 3: Test StaffLayout** – mock `api.get`: `/holds/pending` → 3 phần tử, `/history/reconciliation` → `reshelve` 2 phần tử: thấy badge "3" trong mục "Cần giữ bản", "2" trong "Đối chiếu"; không có nút "Thông báo". Mock lỗi cả hai → không badge, không `role="alert"`. Giá trị 0 → không badge.
- [ ] **Step 4:** Chạy → FAIL.
- [ ] **Step 5:** `nav.tsx` bỏ mục notifications; `App.tsx` thêm route tường minh `notifications` → `NotificationsPage` trong nhánh SV (không còn lấy từ `STUDENT_NAV`).
- [ ] **Step 6:** Khung SV theo Stitch `ed04eb2d…` / mobile `461afec3…`: header navy 64px (`.on-navy`), chip mục chọn `#7FB8D9` chữ navy; **không** có badge trên mục "Yêu cầu của tôi" (Stitch có vẽ nhưng khung SV không có nguồn số – theo quy tắc ưu tiên thì bỏ); <640px: header 56px với `BrandMark compact`, tab dưới 2 cột 64px, tab chọn chữ `#2E6F96` + pill `#DCEBF5` sau icon. `<main>` bọc `m.div` key theo `pathname` vào mờ `motion.fast`.
- [ ] **Step 7:** Khung NV theo Stitch `9863cb49…`: header navy + `BrandMark inverse suffix="Nhân viên"` + tài khoản; Sider trắng 248px viền phải `#ACBCBF`; mục chọn nền `#DCEBF5` + vạch trái 4px `#2E6F96` (CSS `::before`); label mỗi mục kèm badge từ `useStaffCounts` (`pending` cho path `''`, `reshelve` cho `reconcile`), badge nhảy khi đổi số. Bọc `StaffLayout` bằng `StaffCountsProvider`.
- [ ] **Step 8:** Test + lint → PASS. Commit `feat(web): rebuild student and staff shells, drop notifications nav item, add staff task counts`.

### Task 5: SV-01 + SV-02 – Tìm học liệu và xác nhận gửi

**Files:**
- Modify: `pages/student/SearchPage.tsx`, `pages/student/StudentSearchPage.tsx`, `pages/student/*.spec.tsx` (chỉ khi selector đổi, không đổi chữ mong đợi)

**Interfaces:** Consumes `StatusTag`, `ConfirmSheet`, `ErrorBanner`, `ListSkeleton`, `EmptyState`, `AnimatedList`. Giữ props `SearchPage({ renderAction, aside, reloadKey })`.

- [ ] **Step 1: Test mới** trong `StudentSearchPage.spec.tsx`: (a) không có nút `type=primary` nào trên trang kết quả (nút dòng "Gửi yêu cầu" là navy: class `btn-navy`); (b) bấm "Xếp hàng chờ" → `ConfirmSheet` có tiêu đề `Xếp hàng chờ “<tên>”?`, số vị trí hiện dạng `#<n>`, nút OK cam "Xếp hàng chờ", nút "Để sau"; (c) tên sách 80 ký tự liền → thẻ có class `title-card__name` (CSS `overflow-wrap:anywhere`).
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** `SearchPage`: dải `#DCEBF5` bo dưới sau ô tìm 56px (giữ `aria-label`, `placeholder`, debounce); hàng "n kết quả" (`#2E6F96`) + `aside`; danh sách **thẻ** cho mọi cỡ màn (bỏ `Table`) – tên 18/600, tác giả + mã `#2E6F96`, `StatusTag` "Sẵn sàng a/b" (success nếu a>0, warning nếu 0) và "n người chờ", hành động bên phải (mobile: dưới, rộng hết 48px); thẻ hover nhấc nhẹ + viền trên 3px `#E8833A`. Lỗi → `ErrorBanner` có `onRetry` tăng khoá tải lại; đang tải lần đầu → `ListSkeleton variant="card"`; rỗng → `EmptyState` (giữ câu chữ hiện có).
- [ ] **Step 4:** `StudentSearchPage`: nút dòng: còn bản → nút navy (`className="btn-navy"`, định nghĩa trong `global.css`: nền `#243C4C`, chữ trắng, hover `#1F5A80`), hết bản → nút ghost; nhãn "Bạn đang mượn" / "Đã có bản giữ cho bạn" / "Bạn đang chờ · vị trí n" dùng `StatusTag` neutral / info / info. Thay `modal.confirm` bằng `ConfirmSheet tone="primary"` (giữ đúng câu chữ hiện có, thêm ô số vị trí lớn `#<n>` khi hết bản); hạn mức hiện thành pill `#DCEBF5`.
- [ ] **Step 5:** Test + lint → PASS. Soát 375px với tên dài. Commit `style(web): redesign student search and request confirmation`.

### Task 6: SV-03/05 Yêu cầu của tôi + SV-04 Thông báo

**Files:**
- Modify: `pages/student/MyRequestsPage.tsx`, `pages/student/NotificationsPage.tsx`, `components/NotificationBell.tsx` (nội dung popover), các spec liên quan

**Interfaces:** Consumes `StatusTag`, `ConfirmSheet`, `AnimatedList/AnimatedItem`, `EmptyState`, `ListSkeleton`, `ErrorBanner`.

- [ ] **Step 1: Test mới** – MyRequests: bấm "Hủy yêu cầu" → `ConfirmSheet` danger, nút "Giữ yêu cầu" được focus; thẻ "Được giữ" có class `request-card--held`. Notifications: mục chưa đọc có `data-unread="true"` và chấm cam; không có nút `type=primary`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** MyRequests theo Stitch `ef8637f8…`: `Segmented`/Tabs trên track `#DCEBF5` (giữ tên tab và số đếm đang có); thẻ "Được giữ" viền 2px `#2E6F96` + vạch trái 6px `#F2A541` (`request-card--held`); vị trí hàng chờ số lớn 32/700 `#2E6F96` + chữ "vị trí"; nhãn qua `StatusTag` (Được giữ → info, Đang chờ → warning, Đang mượn → neutral, Quá hạn trả → error, nhãn kết thúc → neutral/error theo màu hiện có); nút "Hủy yêu cầu" kiểu đỏ nhạt (`btn-danger-soft`); xác nhận hủy qua `ConfirmSheet tone="danger"` với câu chữ hiện có; danh sách bọc `AnimatedList` (thẻ hủy xong rút đi).
- [ ] **Step 4:** Notifications theo `8049446…`: một thẻ danh sách, vạch chia `#ACBCBF`; chưa đọc = chấm `#F2A541` + chữ đậm + nền `#DCEBF5`; icon theo loại (HOLD_READY info, HOLD_REMINDER/LOAN_DUE_REMINDER warning, HOLD_EXPIRED error); nút "Xem yêu cầu" navy nhỏ; "Đánh dấu đã đọc tất cả" là link. Popover chuông dùng cùng kiểu mục.
- [ ] **Step 5:** Test + lint → PASS. Commit `style(web): redesign my requests and notifications`.

### Task 7: NV-01 Cần giữ bản + NV-04 Đối chiếu (danh sách động)

**Files:**
- Modify: `pages/staff/PendingHoldsPage.tsx`, `pages/staff/ReconcilePage.tsx`, spec tương ứng

**Interfaces:** Consumes `useStaffCounts().refresh`, `StatusTag`, `AnimatedItem as="tr"` (qua `components.body.row` của `Table`), `ListSkeleton variant="row"`, `EmptyState`, `ErrorBanner`.

- [ ] **Step 1: Test mới** – PendingHolds: chỉ hàng đầu có nút cam "Giữ bản" (`type=primary` đúng 1), các hàng khác nút ghost; giữ bản thành công gọi `refresh` của `useStaffCounts` (mock provider) và ô mã của hàng kế tiếp nhận focus. Reconcile: không có nút `type=primary`; "Đã cất về kệ" thành công gọi `refresh`; không có chữ "Hoàn tác"; với `matchMedia('(prefers-reduced-motion: reduce)')` = true, dòng biến mất khỏi DOM ngay sau thông báo (`waitFor` không cần chờ hiệu ứng).
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** PendingHolds theo `9863cb49…`: hàng đầu nền `#FFF4E6` + vạch trái 4px `#E8833A`; nhãn bản "Sẵn sàng: …" success, "Chờ về kệ: …" warning, "Hết bản rảnh" neutral (giữ chuỗi `Sẵn sàng: GT1-001 · Chờ về kệ: GT1-002` mà test đang bắt); lỗi xung đột hiện ngay dưới hàng `role="alert"`; hàng đã xử lý rút đi qua `AnimatedItem`; gọi `refresh()` sau khi giữ bản thành công. Rỗng: `EmptyState` theo Stitch `d58e4b2a…` với câu chữ hiện có ("Chưa có việc cần giữ bản" + gợi ý); **không** thêm chip "Đang theo dõi thời gian thực" vì trang không có cập nhật realtime (chip đó là bịa).
- [ ] **Step 4:** Reconcile theo `65cbff4d…`: tiêu đề + ô khoảng ngày bên phải; Tabs trên track `#DCEBF5` (giữ tên tab và số); nút dòng ghost "Đã cất về kệ"; nhãn lý do qua `StatusTag` (Quá hạn nhận warning, Đã hủy neutral, quá hạn trả error); dòng xong mờ rồi rút đi; gọi `refresh()`.
- [ ] **Step 5:** Test + lint → PASS. Commit `style(web): redesign pending holds and reconcile with animated rows`.

### Task 8: NV-02 Bàn giao + NV-03 Ghi nhận trả

**Files:** Modify `pages/staff/HandoverPage.tsx`, `pages/staff/ReturnsPage.tsx`, spec tương ứng

**Interfaces:** Consumes `StatusTag`, `ErrorBanner`, token. Giữ nguyên `role="searchbox"` + tên ô quét, autoFocus và luồng Enter.

- [ ] **Step 1: Test mới** – Handover: chỉ một nút cam ("Bàn giao 1 cuốn"); dòng bị khoá có `StatusTag` error. Returns: sau ghi nhận, khối kết quả có class `return-result` và chứa "Đặt lên kệ giữ cho …" ở cỡ chữ 24.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** Handover theo `046eae74…`: ô quét 56px icon mã vạch; thẻ SV (avatar chữ cái `#DCEBF5`, tên 18/600, email `#2E6F96`); bảng header `#DCEBF5`; dòng khoá nền `#FDECEA` 40% + `StatusTag` error; thanh dưới thẻ: hạn trả (icon lịch) + nút cam.
- [ ] **Step 4:** Returns theo `0bb3e3b5…`: thẻ xem trước dạng lưới 2 cột (nhãn chữ hoa 12/600 `#2E6F96`), cờ quá hạn `StatusTag` error, nút cam "Ghi nhận trả"; khối kết quả `return-result` nền `#DCEBF5` viền 2px `#2E6F96` bo 16, câu lệnh 24/700, nút navy "Ghi nhận cuốn tiếp theo" (giữ câu chữ hiện có, kể cả "Đưa về kệ sách"); khối kết quả vào bằng `m.div` trượt 8px.
- [ ] **Step 5:** Test + lint → PASS. Commit `style(web): redesign handover and returns`.

### Task 9: NV-05 Tra lịch sử + NV-06 Danh mục

**Files:** Modify `pages/staff/HistoryLookupPage.tsx`, `pages/staff/CatalogPage.tsx`, spec tương ứng

**Interfaces:** Consumes `StatusTag`, `ConfirmSheet`/`Modal` theo token, `EmptyState`, `ListSkeleton`.

- [ ] **Step 1: Test mới** – History: nhãn trạng thái bản sao không dùng màu cam CTA (không có phần tử `style.background` = `#F2A541`); bản đang chọn có `aria-selected="true"`. Catalog: trang có đúng một nút cam ("Thêm đầu sách"); trong hộp "Thêm bản sao" nút "Thêm 1 bản" không phải `type=primary`.
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** History theo `8d341c16…`: chuyển chế độ bằng `Segmented` (giữ nhãn "Đầu sách / Bản sao / Sinh viên" và nút "Tra cứu"); 2 cột (≥ 1024px), bản chọn nền `#DCEBF5` + vạch trái `#2E6F96`; nhãn trạng thái: Đang giữ / Được giữ info, Đang mượn neutral, Sẵn sàng success, Chờ về kệ warning; dòng thời gian dấu chấm + đường `#ACBCBF`, mục của Hệ thống icon bánh răng `#5289AD` (giữ chuỗi `Đang chờ → Được giữ` như test).
- [ ] **Step 4:** Catalog theo `b4b3a731…`: nút cam "Thêm đầu sách"; ô lọc; bảng header `#DCEBF5`; hộp thêm bản sao: bước số (`InputNumber` có nút), ô xem trước `#DCEBF5` "Mã sẽ tạo: GT1-006" (giữ đúng chuỗi test), nút "Thêm 1 bản" navy (`btn-navy`), "Hủy" ghost. Không thêm sửa/xoá.
- [ ] **Step 5:** Test + lint → PASS. Commit `style(web): redesign history lookup and catalog`.

### Task 10: Trạng thái, trang không có Stitch, dọn token cũ, soát toàn bộ

**Files:**
- Modify: `pages/ForbiddenPage.tsx`, `pages/student/StudentProfilePage.tsx`, `pages/SystemStatusPage.tsx`, `pages/PlaceholderPage.tsx`, `auth/FullPageSpin.tsx`, `theme/tokens.ts` (xoá alias cũ), mọi file còn dùng alias
- Create: `pages/ForbiddenPage.spec.tsx`, `docs/design/ui-ux-followups.md` (nếu có thiếu sót luồng đã ghi nhận)

- [ ] **Step 1: Test ForbiddenPage** – SV đăng nhập: thấy "403", tiêu đề "Bạn không có quyền truy cập trang này" (giữ câu chữ hiện có – test `ProtectedRoute.spec` đang bắt), gợi ý theo vai trò, đúng một nút cam "Về trang của tôi".
- [ ] **Step 2:** Chạy → FAIL.
- [ ] **Step 3:** ForbiddenPage theo `c4ce3940…` (số 403 72/700 `#7FB8D9`, ổ khoá trong tròn `#DCEBF5`, câu chữ hiện có). Profile / SystemStatus / Placeholder: chỉ đổi theo token và thành phần dùng chung (PageHeader, thẻ, `StatusTag` thay `Tag color`), theo mẫu màn gần nhất; không đổi nội dung.
- [ ] **Step 4:** Xoá alias token cũ (`navy, muted, line, bgAlt, accent…`) và sửa mọi chỗ còn dùng; `grep -rn "#112a46\|#f5a524\|#5b6b7f\|#dde3ea" apps/web/src` → không còn kết quả.
- [ ] **Step 5:** `pnpm --filter @dt06/web test && pnpm --filter @dt06/web lint && pnpm --filter @dt06/web build` → PASS.
- [ ] **Step 6: Soát tay** (`pnpm dev`, tài khoản seed SV/NV): mỗi màn ở 375 / 768 / 1024 / 1440px đối chiếu ảnh `docs/design/stitch/`, đi hết danh sách kiểm ở mục 11 file ràng buộc; bật "giảm chuyển động" của Windows và kiểm lại NV-01, NV-04, SV-03. Ghi khác biệt còn lại (nếu có) vào `docs/design/ui-ux-followups.md`.
- [ ] **Step 7:** Commit `style(web): restyle 403 and remaining pages, remove legacy tokens`.

### Task 11: Cho cả nhóm dùng file ràng buộc khi code

**Files:**
- Create: `AGENTS.md` (gốc repo), `CLAUDE.md` (gốc repo), `.github/pull_request_template.md`
- Modify: `README.md` (dòng 8 – mục Giao diện)

**Interfaces:** không có code; chỉ tài liệu.

- [ ] **Step 1:** `AGENTS.md` (tiếng Việt, ngắn): mục "Giao diện (bắt buộc)" – mọi thay đổi trong `apps/web` phải tuân `docs/design/ui-ux-constraints.md` (đọc mục 0 trước); màu/cỡ/thời lượng lấy từ `apps/web/src/theme/tokens.ts`, không viết mã màu trực tiếp; dùng thành phần chung trong `apps/web/src/components` (`StatusTag`, `ConfirmSheet`, `ErrorBanner`, `ListSkeleton`, `EmptyState`, `PageHeader`, `AnimatedList`); màn chưa có Stitch theo mẫu màn gần nhất; nội dung và luồng theo SRS + plan, không tự sửa / bịa – ghi vào `docs/design/ui-ux-followups.md`. Thêm mục "Lệnh" (`pnpm --filter @dt06/web test|lint|build`).
- [ ] **Step 2:** `CLAUDE.md` chỉ một dòng `@AGENTS.md` (Claude Code nạp nội dung qua import).
- [ ] **Step 3:** `.github/pull_request_template.md`: mô tả ngắn, user story liên quan, và mục "Giao diện" là danh sách kiểm ở mục 11 file ràng buộc (chép nguyên các dòng `- [ ]`), kèm dòng "Ảnh chụp trước/sau ở 375px và 1440px".
- [ ] **Step 4:** README dòng 8: "Giao diện – nguồn chuẩn: [docs/design/ui-ux-constraints.md](docs/design/ui-ux-constraints.md) (áp dụng cho mọi màn, kể cả GĐ2); wireframe cũ để tham khảo: docs/design/wireframes.html".
- [ ] **Step 5:** Kiểm mọi link tương đối trong 4 file trỏ đúng file có thật (`ls` từng đường dẫn). Commit `docs: let the whole team follow the UI/UX constraints (AGENTS.md, PR template)`.

### Task 12: Mở PR vào `dev`

- [ ] **Step 1:** `pnpm --filter @dt06/web test && pnpm --filter @dt06/web lint && pnpm --filter @dt06/web build` → PASS trên nhánh cuối.
- [ ] **Step 2:** `git push -u origin feature/gd1-ui-redesign`; `gh pr create --base dev` tiêu đề `GĐ1: code lại giao diện theo Arctic + Amber (Stitch) + ràng buộc UI/UX`, thân PR: tóm tắt, danh sách màn đã làm, khác biệt so với Stitch đã chủ ý bỏ (mục 10 file ràng buộc), nội dung `docs/design/ui-ux-followups.md` (nếu có), ảnh trước/sau, cách kiểm. Không merge – người dùng tự merge.
