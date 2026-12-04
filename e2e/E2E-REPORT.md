# Báo cáo Kiểm chứng E2E & Demo Hội đồng — DT-06 (MVP `v0.1.0-mvp`)

- **Ngày kiểm chứng:** 2026-12-03 (nhánh `dev`, múi giờ `Asia/Ho_Chi_Minh`)
- **Môi trường chạy thực:** React + Vite (`http://localhost:5173`), NestJS API (`http://localhost:3000`), Supabase Primary (`2.002` đầu sách, `10.004` bản sao, `demoMode = true`), Mailpit (`http://localhost:8025`)
- **Trạng thái tổng quát:** **ĐẠT (PASS)** — 6/6 bước kịch bản demo (§8), kiểm thử đồng thời (`NFR-03`), hiệu năng 10k bản sao (`NFR-04`), sao lưu một chiều (`RTO ≤ 5 phút`).

---

## 1. Kết quả Bộ Kiểm thử Tự động (Sau chỉnh sửa cuối)

| Hạng mục | Lệnh | Kết quả |
|---|---|---|
| Lint toàn monorepo | `pnpm lint` | **0 lỗi** (`@dt06/shared`, `@dt06/api`, `@dt06/web`) |
| Build toàn monorepo | `pnpm build` | **Pass** cả 3 packages |
| Unit + API E2E (`@dt06/shared`, `@dt06/api`, `@dt06/web`) | `pnpm test` | **Pass**: `packages/shared` 1/1 suite (6/6 tests), `apps/api` 16/16 suites (86/86 tests), `apps/web` 14/14 files (40/40 tests) |
| DB Integration (`@dt06/api`, PostgreSQL 16 thật) | `pnpm --filter @dt06/api test:db` | **Pass**: **15/15 suites (82/82 tests)** |

---

## 2. Kiểm thử Đồng thời (`BR-01`, `NFR-03`)

Tập tin: `apps/api/test/db/concurrency.db-spec.ts` (và `holds-assign.db-spec.ts`).
- **2 NV giữ cùng lúc (`holds.assign` vs `holds.assign`)**: chỉ 1 giao dịch thành công, giao dịch còn lại nhận `409 Conflict`, bản sao chỉ giữ 1 lần (`version = 1`), gửi đúng 1 thông báo.
- **`LoansService.handover` vs `HoldExpiryService.processExpiredHolds` tại mốc hết hạn** (5 vòng chạy đồng thời): 100% chỉ một luồng thắng; không bao giờ tạo đồng thời `Loan` và `QuaHanNhan`/`missedCount++`.
- **2 NV ghi nhận trả đồng thời (`LoansService.returnCopy`)**: chỉ 1 lần chuyển `DaTra`, không sinh trùng `LOAN_RETURNED` hoặc `HOLD_READY`.
- **SV hủy (`RequestsService.cancel`) vs NV bàn giao (`LoansService.handover`)**: chỉ 1 luồng thành công, giữ nguyên toàn vẹn trạng thái bản sao và hàng chờ.

---

## 3. Hiệu năng Tìm kiếm ~10.000 Bản sao (`NFR-04 < 2.000 ms`)

- **Kiểm thử tự động (`apps/api/test/db/search-perf.db-spec.ts`)**: Seed `2.000` đầu sách × `5` bản = `10.000` bản sao trên PostgreSQL 16; truy vấn `"giai tich"`, `"Giải tích"`, `"cau truc du lieu"`, và `""` đều đạt `< 2000ms` (pass).
- **Đo trực tiếp trên Supabase Primary (`2.002` đầu sách / `10.004` bản sao, vùng Tokyo)**:
  - Thực thi SQL nội bộ (`EXPLAIN ANALYZE` với `copies_title_id_status_idx` & `borrow_requests_title_id_status_requested_at_idx`): **2,581 ms**.
  - HTTP `GET /catalog/titles?q=...` qua mạng từ laptop tới Supabase Tokyo (~510 ms RTT/truy vấn):
    - `"Giải tích"` (ấm): **1.643 ms** (`252` kết quả)
    - `"cau truc du lieu"`: **1.637 ms** (`250` kết quả)
    - `"xac suat"`: **1.638 ms** (`250` kết quả)
    - `"giai tich"` (ấm): **1.907 ms** (`252` kết quả; lần cold đầu tiên `2.095 ms` do khởi tạo kết nối + JWKS; truy vấn rỗng `""` trả `2.002` đầu sách mất `2.532 ms` do độ trễ mạng nhiều round-trip tuần tự).

---

## 4. Sao lưu Một chiều & Chuyển Dự phòng (`RTO ≤ 5 phút`)

- **Script triển khai:** `scripts/sync-supabase-backup.mjs` (lệnh `pnpm db:sync:backup`, hỗ trợ `--dry-run`).
- **Kiểm chứng thực tế từ Supabase Primary (`.env`) sang DB PostgreSQL dự phòng:**
  - Chạy `prisma migrate deploy` + sao chép nguyên tử toàn bộ `9` bảng (`2.002` đầu sách, `10.004` bản sao, `4` tài khoản, `12` tham số cấu hình, `borrow_requests`, `loans`, `audit_logs`, `notifications`, `reminder_logs`) và đối soát số dòng khớp 100%: **6,68 giây**.
  - Khởi động lại NestJS API với cấu hình dự phòng (`DT06_ENV_FILE=...`) và kiểm tra `/health` (`status = ok`, `db = up`): **1,21 giây** (tổng thời gian phục hồi rất xa dưới ngưỡng `≤ 5 phút`).
  - *Lưu ý:* Khi cung cấp thông tin dự án Supabase dự phòng thứ 2 vào `.env.backup`, `pnpm db:sync:backup` cũng đồng bộ luôn tài khoản Supabase Auth giữ nguyên UUID.

---

## 5. Kịch bản Demo Hội đồng 6 Bước (`SRS §8`) trên Chrome & Mailpit

Kiểm thử tự động hóa trong `apps/api/test/db/demo-flow.db-spec.ts` **và** chạy trực tiếp trên trình duyệt Chrome (`http://localhost:5173`) + Mailpit (`http://localhost:8025`):

| Bước | Nội dung kiểm chứng | Kết quả | Bằng chứng ảnh |
|---|---|---|---|
| **1** | SV A (`sv.a@dt06.test`) tìm `"giai tich"` (`Giải tích 1`, `1/1`), gửi yêu cầu; NV (`nv.1@dt06.test`) giữ `GT1-001` (`hạn 2 phút` demo mode) và bàn giao (`Bàn giao 1 cuốn`) | **PASS** | [01-sv-a-search-request.png](screenshots/01-sv-a-search-request.png), [02-nv-pending-holds.png](screenshots/02-nv-pending-holds.png), [03-nv-hold-assigned.png](screenshots/03-nv-hold-assigned.png) |
| **RBAC** | SV C truy cập `/staff` bị chặn với trang 403 tiếng Việt (`Bạn không có quyền truy cập trang này`) | **PASS** | [04-rbac-403-student-staff.png](screenshots/04-rbac-403-student-staff.png) |
| **2** | SV B và SV C lần lượt xếp hàng chờ `Giải tích 1` → vị trí `#1` và `#2` | **PASS** | [05-sv-c-queue-pos-2.png](screenshots/05-sv-c-queue-pos-2.png) |
| **3** | NV ghi nhận trả `GT1-001` → tự động giữ cho SV B (`SV002`), Mailpit nhận email `HOLD_READY`, SV C lên vị trí `#1` | **PASS** | [06-nv-return-auto-hold-b.png](screenshots/06-nv-return-auto-hold-b.png), [07-mailpit-hold-ready.png](screenshots/07-mailpit-hold-ready.png) |
| **4** | SV B không đến; sau 2 phút (`demoMode`), `@nestjs/schedule` tự hết hạn giữ của B (`Quá hạn nhận`), gửi nhắc/báo và tự chuyển `GT1-001` sang SV C (`Được giữ` + In-app notification) | **PASS** | [08-sv-b-hold-expired.png](screenshots/08-sv-b-hold-expired.png), [09-sv-c-hold-ready.png](screenshots/09-sv-c-hold-ready.png), [10-sv-c-inapp-notification.png](screenshots/10-sv-c-inapp-notification.png) |
| **5** | SV C hủy giữ → `GT1-001` sang `Chờ về kệ`; NV vào `/staff/reconcile` kiểm tra đối chiếu B (`Quá hạn nhận → Đã chuyển cho Lê Văn C`) & C (`Đã hủy → Chờ về kệ`) và bấm `Đã cất về kệ` | **PASS** | [11-nv-reconcile-reshelve.png](screenshots/11-nv-reconcile-reshelve.png), [12-nv-reconcile-ended-holds.png](screenshots/12-nv-reconcile-ended-holds.png) |
| **6** | NV vào `/staff/history` tra đầu sách `Giải tích 1` (`Sẵn sàng`, hàng chờ `0`) và dòng thời gian `GT1-001` (`A → B → C → về kệ`); kiểm tra Mailpit đủ 6 email (`HOLD_READY`, `HOLD_EXPIRING_SOON`, `HOLD_EXPIRED`) | **PASS** | [13-nv-history-title-detail.png](screenshots/13-nv-history-title-detail.png), [14-nv-history-copy-timeline.png](screenshots/14-nv-history-copy-timeline.png), [15-mailpit-all-6-emails.png](screenshots/15-mailpit-all-6-emails.png) |

---

## 6. Kiểm chứng Giai đoạn 2 — Thư viện thông minh (`TM-01..TM-05`, 2026-12-03 21:12)

- **Phạm vi kiểm chứng:**
  - `TM-01` (`#25`): `CatalogService.search` trả `softCopyUrl`, `PATCH /catalog/titles/:id/soft-copy` (chặn `javascript:` / URL sai), UI nút **"Đọc bản mềm"** (`target="_blank"`, `rel="noopener noreferrer"`) chỉ hiện khi hết bản cứng (`availableCopies === 0`) và modal gắn/gỡ link ở `CatalogPage`.
  - `TM-05` (`#29`): `HistoryLookupService.getTitleDetail` gắn `isStudyingRelatedCourse` cho SV có tiến độ `DangHoc` liên kết đầu sách, giữ nguyên thứ tự FIFO (`BR-02`, `BR-19`), UI hiện thẻ *"Đang học môn liên quan kỳ này"* ở `HistoryLookupPage`.
  - Tích hợp cùng `TM-02` (`#26`), `TM-03` (`#27`), `TM-04` (`#28`) trên `dev`.
- **Kết quả kiểm thử tự động sau chỉnh sửa cuối:**
  - `pnpm lint`: **0 lỗi** cả 3 packages (`@dt06/shared`, `@dt06/api`, `@dt06/web`).
  - `pnpm build`: **Pass** cả 3 packages.
  - `pnpm test`: **Pass** — `@dt06/shared` `1/1` suite (`6/6` tests), `@dt06/api` unit + e2e `22/22` suites (`113/113` tests), `@dt06/web` `30/30` files (`118/118` tests).
  - `test:db` (PostgreSQL 16 thật): **Pass** — **22/22 suites (120/120 tests)** (gồm cả GĐ1 và GĐ2: `catalog-soft-copy`, `history-lookup`, `recommendations`, `recommendations-map`, `chat`, `seed-gd2`, `smart-library-schema`, `pickup-code`).
- **Kiểm chứng API thực tế trên Supabase Primary (`2.018` đầu sách, `10.031` bản sao):**
  - `PATCH /catalog/titles/:id/soft-copy` (`nv.1@dt06.test`): cập nhật & khôi phục `softCopyUrl` thành công (`TM-01`).
  - `GET /recommendations/next-term` (`sv.d@dt06.test`): `hasUpcoming = true`, `groups = 2` (`TM-02`).
  - `GET /recommendations/knowledge-map` (`sv.d@dt06.test`): `hasProgress = true`, `nodes = 30`, `edges = 29` (`TM-03`).
  - `GET /history-lookup/titles/:id` (`nv.1@dt06.test`): trả đủ trạng thái bản sao & hàng chờ (`TM-05`).
