# Thiết kế SETUP-01 & AUTH-01 – [DT-06] Mượn và xếp hàng chờ học liệu

| Mục | Nội dung |
|---|---|
| Ngày | 2026-12-02 |
| Issue | #1 (SETUP-01), #2 (AUTH-01) |
| Nguồn | [srs.md](../../srs.md), [cong-nghe.md](../../cong-nghe.md) v1.0 |
| Phạm vi | Nền móng monorepo, lược đồ dữ liệu, seed, đăng nhập & phân quyền. Không có nghiệp vụ mượn/trả. |

## 1. Quyết định đã chốt trong phiên thiết kế

| # | Vấn đề | Quyết định | Lý do |
|---|---|---|---|
| Q1 | Luồng nhánh | `feature/*` → `dev` (merge `--no-ff`) → `main` cuối mỗi giai đoạn | `main` luôn là bản demo được; `dev` là điểm bàn giao giữa 3 người. |
| Q2 | Mã bản sao (Q4 của #18, **tạm**) | `<MÃ_ĐẦU_SÁCH>-<NNN>`, VD `GT1-001`; độ dài số cấu hình trong `packages/shared` | Ngắn, NV gõ nhanh khi demo NV-03. TODO chờ nhóm chốt Q4. |
| Q2 | Tài khoản mẫu | `sv.a@dt06.test`, `sv.b@…`, `sv.c@…` (mã SV `SV001…003`), `nv.1@dt06.test`; mật khẩu `SEED_DEFAULT_PASSWORD` | Supabase Auth đăng nhập bằng email; `.test` không bao giờ gửi thư thật. |
| Q2 | Benchmark NFR-04 | `SEED_BENCHMARK=1` (hoặc `pnpm db:seed:benchmark`): 2.000 đầu sách × 5 bản = 10.000 bản, chèn theo lô | Phân bố giống thực tế, mã `BM0001-001`. |
| Q3 | Cổng thông báo | Kiểu payload ở `packages/shared`; token `NOTIFICATIONS_PORT` + interface + `LoggingNotificationsAdapter` (stub) ở `apps/api` | Quy tắc chống xung đột của #18: #4 chỉ thay provider. |
| Q4 | RLS | Bật RLS trên **mọi** bảng (không policy = cấm). `notifications`: policy `SELECT` khi `auth.uid() = user_id`; thêm vào publication `supabase_realtime` | Anon key nằm ở frontend; không RLS thì REST của Supabase đọc/ghi được mọi bảng, phá nguyên tắc "chỉ NestJS ghi". |
| Q5 | Tên enum | Giá trị tiếng Việt không dấu theo SRS; tên model tiếng Anh | Khớp SRS và bảng kiểm chứng #17. |
| Q6 | `users` | `id` = `auth.users.id`, `role`, `fullName`, `email`, `studentCode`, `missedCount` | NV-02 tìm theo mã SV; BR-06/D7 đếm bỏ lỡ. |
| Q7 | Phiên bản | TypeScript 5.9, NestJS 11, Prisma 6.19, Jest 29, Vite 7, React 19, Ant Design 5 | TS 7 chưa tương thích ts-jest; Prisma 7+ đổi cấu hình `directUrl`. |
| Q8 | Xác thực JWT | `jose` 5: chọn khóa theo `alg` trong header – ES256/RS256 → JWKS `<SUPABASE_URL>/auth/v1/.well-known/jwks.json`; HS256 → `SUPABASE_JWT_SECRET` (nếu có). Kiểm `exp`, `aud=authenticated`, `iss=<SUPABASE_URL>/auth/v1` | Dự án chính dùng ES256 (đã kiểm chứng); vẫn chạy với dự án kiểu cũ. |
| Q9 | Dự phòng | Một file env ở gốc cho cả API & web; `DT06_ENV_FILE=.env.backup` để đổi; `pnpm dev:backup`, `pnpm db:migrate:backup` | Dự án dự phòng có Auth riêng, frontend cũng phải đổi. |

## 2. Cấu trúc

```
apps/api      NestJS: config, prisma, health, mail, notifications(port+stub), auth, users
apps/web      React + Vite + Ant Design (vi_VN), dayjs Asia/Ho_Chi_Minh
packages/shared  enum trạng thái, hằng số BR, mã bản sao, kiểu thông báo, mã lỗi
docker-compose.yml  Mailpit (1025/8025)
```

`packages/shared` biên dịch ra CommonJS (`dist/`) để NestJS dùng; Vite dùng thẳng mã nguồn qua alias.

## 3. Dữ liệu (Prisma, schema `public`, mọi thời điểm `timestamptz`)

- `users` (id uuid PK, email unique, fullName, role `SV|NV`, studentCode unique?, missedCount int=0)
- `titles` (id, code unique, name, author, nameSearch – cột thường do **trigger** điền `immutable_unaccent(lower(name))`, index GIN `gin_trgm_ops` khai báo ngay trong Prisma)
- `copies` (id, barcode unique, titleId, status `SanSang|DangGiu|DangMuon|ChoVeKe`, version int)
- `borrow_requests` (id, userId, titleId, status `DangCho|DuocGiu|DaNhan|DaHuy|QuaHanNhan`, requestedAt, copyId?, holdStartedAt?, holdExpiresAt?, closedAt?, activeKey? unique); index (titleId, status, requestedAt). BR-09: `activeKey = "<userId>:<titleId>"` khi *Đang chờ / Được giữ*, `NULL` khi kết thúc → ràng buộc unique thường (nhiều `NULL` hợp lệ)
- `loans` (id, requestId unique, copyId, userId, status `DangMuon|DaTra`, borrowedAt, dueAt, returnedAt?, isOverdue)
- `audit_logs` (id, entityType, entityId, action, fromStatus?, toStatus?, actorType `USER|SYSTEM`, actorId?, metadata jsonb, createdAt) – BR-12
- `notifications` (id, userId, type, title, body, payload jsonb, readAt?, emailStatus `PENDING|SENT|FAILED`, emailAttempts, createdAt) – RLS
- `reminder_logs` (id, kind `HOLD_EXPIRY|LOAN_DUE`, targetId, milestone, sentAt; unique(kind,targetId,milestone)) – BR-13 "mỗi mốc một lần"
- `system_configs` (key PK, value jsonb, description, updatedAt) – BR-05/08/13, chế độ demo

Giá trị mặc định `system_configs`: `holdDurationMinutes=2880`, `loanDurationMinutes=20160`, `demoMode=false`, `demoHoldDurationMinutes=2`, `demoLoanDurationMinutes=10`, `maxActiveHoldsAndLoans=3`, `maxWaitingRequests=5`, `holdReminderBeforeMinutes=240`, `loanReminderBeforeMinutes=1440`, `demoHoldReminderBeforeMinutes=1`, `demoLoanReminderBeforeMinutes=2`, `pickupLocation`.

Migration:
1. `0_extensions` (viết tay, chạy trước): `CREATE EXTENSION IF NOT EXISTS unaccent, pg_trgm` (schema `extensions` nếu có), hàm `public.immutable_unaccent(text)`.
2. `1_init` sinh bằng `prisma migrate diff --from-empty --to-schema-datamodel` (không cần kết nối DB).
3. `2_rls_search` (viết tay): trigger điền `name_search`, bật RLS mọi bảng, policy `notifications`, publication realtime.

Ràng buộc để Prisma không sinh lệch (drift): chỉ dùng đối tượng Prisma bỏ qua khi so sánh (hàm, trigger, RLS, policy, publication); không dùng cột sinh hay partial index. Câu lệnh dùng `auth.uid()` và `supabase_realtime` bọc trong `DO $$ … IF EXISTS … $$` để shadow DB của `migrate dev` (không có schema `auth`) vẫn chạy được.

## 4. API nền

- `GET /health` → `{ status, db, time, timezone }`; DB lỗi → 503.
- `POST /dev/mail/test` (chỉ khi `NODE_ENV!=production`) gửi thư thử tới Mailpit.
- Lỗi trả về dạng chung `{ statusCode, code, message (tiếng Việt), path, timestamp }` qua `AllExceptionsFilter`.

## 5. Xác thực & phân quyền (AUTH-01)

- `SupabaseJwtGuard` (global, bỏ qua route `@Public()`): thiếu/sai/hết hạn token → 401 `AUTH_UNAUTHORIZED`. Lấy `sub`, tải `users`; không có hồ sơ → 401 `AUTH_PROFILE_NOT_FOUND`. Gắn `request.user`.
- `@Roles('NV')` + `RolesGuard` → sai vai trò 403 `AUTH_FORBIDDEN_ROLE`.
- Sở hữu: `assertSelfOrStaff(user, targetId)` → SV truy cập SV khác 403 `AUTH_FORBIDDEN_OWNER`.
- Endpoint: `GET /auth/me`, `GET /staff/ping` (NV), `GET /students/:id/profile` (chính chủ hoặc NV).
- Vai trò **chỉ** đọc từ `users`, không dùng metadata của JWT.

Frontend: `/login` (Ant Design, tiếng Việt) → `signInWithPassword` → `GET /auth/me` → `/student` hoặc `/staff`. Axios gắn `Bearer`, 401 → đăng xuất về `/login`. `ProtectedRoute` theo vai trò, sai vai trò → trang 403. Phiên giữ qua reload (Supabase lưu phiên ở localStorage).

## 6. Kiểm thử

- Jest (api): `SupabaseJwtGuard` (không token 401, token hỏng 401, hợp lệ gắn user), `RolesGuard`, e2e với Supertest + token ký HS256 trong test: không token 401; SV gọi `/staff/ping` 403; SV A xem `/students/B/profile` 403; NV `/staff/ping` 200; SV xem hồ sơ của mình 200. Prisma được mock, không cần Supabase.
- Shared: hàm sinh mã bản sao.
- Kiểm tra tay: `/health`, Mailpit, đăng nhập 4 tài khoản.

## 7. Ngoài phạm vi
Mọi nghiệp vụ mượn/giữ/trả, tìm kiếm (#3), thông báo thật (#4), tác vụ 30 giây (#8).
