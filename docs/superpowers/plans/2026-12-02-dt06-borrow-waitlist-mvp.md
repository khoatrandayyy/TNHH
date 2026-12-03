# [DT-06] Mượn & xếp hàng chờ học liệu – Kế hoạch triển khai MVP

> Kế hoạch được chia theo issue. Task 1 (SETUP-01, #1) và Task 2 (AUTH-01, #2) đã chi tiết. Các task sau (#3 → #15) do người phụ trách viết tiếp vào file này trước khi làm, giữ đúng cấu trúc bên dưới. Mỗi bước có ô `- [ ]` để đánh dấu.

**Goal:** Dựng nền móng monorepo (web + API + shared + Mailpit + 2 dự án Supabase) với lược đồ trạng thái đầy đủ, rồi đăng nhập và phân quyền SV / NV.

**Architecture:** React SPA gọi REST tới NestJS; NestJS là nơi duy nhất ghi dữ liệu nghiệp vụ qua Prisma vào Supabase Postgres. Frontend chỉ dùng Supabase cho đăng nhập và Realtime của `notifications` (RLS). Hằng số, enum, kiểu dùng chung nằm ở `packages/shared`.

**Tech Stack:** pnpm workspaces · TypeScript 5.9 · NestJS 11 · Prisma 6.19 · Jest 29 + ts-jest + Supertest · React 19 + Vite 7 + Ant Design 5 + react-router 7 · dayjs · @supabase/supabase-js 2 · jose 5 (bản 6 chỉ có ESM, Jest không nạp được) · nodemailer · Mailpit (Docker).

**Spec:** [docs/superpowers/specs/2026-12-02-dt06-setup-auth-design.md](../specs/2026-12-02-dt06-setup-auth-design.md)

## Global Constraints

- Chỉ web, chi phí 0đ. Không đổi stack trong `docs/cong-nghe.md`.
- Giao diện và thông báo lỗi trả về **tiếng Việt**; thời gian hiển thị theo `Asia/Ho_Chi_Minh`; CSDL lưu `timestamptz`.
- Giá trị enum đúng SRS: Copy `SanSang | DangGiu | DangMuon | ChoVeKe`; BorrowRequest `DangCho | DuocGiu | DaNhan | DaHuy | QuaHanNhan`; Loan `DangMuon | DaTra`; vai trò `SV | NV`.
- Vai trò đọc từ bảng `users`, **không** từ metadata của JWT.
- Khóa bí mật (service role, JWT secret) chỉ ở backend và file `.env*` (không commit).
- Một file env ở thư mục gốc; `DT06_ENV_FILE=.env.backup` để chuyển sang dự án dự phòng.
- Migration không được dùng đối tượng Prisma không biểu diễn được (cột sinh, partial index) để tránh drift.
- Commit theo Conventional Commits, tiếng Anh, chỉ mang tác giả là người làm.

---

## Bản đồ file

```
package.json, pnpm-workspace.yaml, tsconfig.base.json, eslint.config.mjs, docker-compose.yml
.env.example, .env.backup.example
packages/shared/src/
  index.ts            – export tất cả
  status.ts           – enum trạng thái + nhãn tiếng Việt
  config.ts           – khóa & giá trị mặc định system_configs, APP_TIMEZONE
  barcode.ts          – formatCopyBarcode (Q4 tạm)
  notifications.ts    – NotificationType, NotifyInput
  errors.ts           – ErrorCode, ApiErrorBody
apps/api/
  scripts/prisma-env.mjs           – nạp env gốc rồi gọi prisma CLI
  prisma/schema.prisma, prisma/migrations/*, prisma/seed.ts
  src/main.ts, src/app.module.ts
  src/config/load-env.ts
  src/prisma/{prisma.module,prisma.service}.ts
  src/common/{app.exception,all-exceptions.filter}.ts
  src/health/health.controller.ts
  src/mail/{mail.module,mail.service,dev-mail.controller}.ts
  src/notifications/{notifications.port,logging-notifications.adapter,notifications.module}.ts
  src/auth/… (Task 2)    src/users/… (Task 2)
  test/*.e2e-spec.ts
apps/web/src/
  main.tsx, App.tsx, lib/{time,supabase,api}.ts
  auth/… pages/… (Task 2)
```

---

### Task 1: SETUP-01 – Nền móng (issue #1)

Nhánh `feature/setup-01`. Chia 4 phần, mỗi phần một commit.

#### 1A. Monorepo, shared, Mailpit

**Files:** root `package.json`, `pnpm-workspace.yaml`, `tsconfig.base.json`, `eslint.config.mjs`, `docker-compose.yml`, `packages/shared/**`.

**Produces (shared):**
```ts
export const CopyStatus = { SanSang:'SanSang', DangGiu:'DangGiu', DangMuon:'DangMuon', ChoVeKe:'ChoVeKe' } as const;
export type CopyStatus = (typeof CopyStatus)[keyof typeof CopyStatus];
export const BorrowRequestStatus = { DangCho, DuocGiu, DaNhan, DaHuy, QuaHanNhan };   // cùng mẫu
export const LoanStatus = { DangMuon, DaTra };  export const UserRole = { SV, NV };
export const COPY_STATUS_LABEL: Record<CopyStatus,string>; // "Sẵn sàng" …
export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const CONFIG_KEYS; export const DEFAULT_SYSTEM_CONFIG: Record<ConfigKey, ConfigValue>;
export const BARCODE_SEQ_LENGTH = 3;
export function formatCopyBarcode(titleCode: string, seq: number): string;
export interface NotifyInput { userId: string; type: NotificationType; title: string; body: string; payload?: Record<string, unknown> }
export const ErrorCode; export interface ApiErrorBody { statusCode:number; code:string; message:string; path:string; timestamp:string }
```

- [x] **Step 1: Test hỏng cho mã bản sao** – `packages/shared/src/barcode.spec.ts`
```ts
import { formatCopyBarcode } from './barcode';
describe('formatCopyBarcode', () => {
  it('pads sequence to 3 digits', () => expect(formatCopyBarcode('GT1', 1)).toBe('GT1-001'));
  it('uppercases title code', () => expect(formatCopyBarcode('gt1', 12)).toBe('GT1-012'));
  it('rejects out-of-range sequence', () => {
    expect(() => formatCopyBarcode('GT1', 0)).toThrow();
    expect(() => formatCopyBarcode('GT1', 1000)).toThrow();
  });
  it('rejects invalid title code', () => expect(() => formatCopyBarcode('G T', 1)).toThrow());
});
```
- [x] **Step 2:** `pnpm --filter @dt06/shared test` → FAIL (module không tồn tại).
- [x] **Step 3: Cài đặt**
```ts
// TODO(Q4): định dạng mã bản sao tạm thời, chờ nhóm chốt (#18 – Q4).
export const BARCODE_SEQ_LENGTH = 3;
const TITLE_CODE = /^[A-Z0-9]{2,10}$/;
export function formatCopyBarcode(titleCode: string, seq: number): string {
  const code = titleCode.trim().toUpperCase();
  if (!TITLE_CODE.test(code)) throw new Error(`Mã đầu sách không hợp lệ: ${titleCode}`);
  const max = 10 ** BARCODE_SEQ_LENGTH - 1;
  if (!Number.isInteger(seq) || seq < 1 || seq > max) throw new Error(`Số thứ tự bản sao phải từ 1 đến ${max}`);
  return `${code}-${String(seq).padStart(BARCODE_SEQ_LENGTH, '0')}`;
}
```
- [x] **Step 4:** test → PASS. `pnpm --filter @dt06/shared build` sinh `dist/` (CommonJS).
- [x] **Step 5:** `docker-compose.yml`:
```yaml
services:
  mailpit:
    image: axllent/mailpit:latest
    container_name: dt06-mailpit
    ports: ["1025:1025", "8025:8025"]
    restart: unless-stopped
```
`docker compose up -d` → mở http://localhost:8025 thấy giao diện.
- [x] **Step 6:** Commit `chore: scaffold pnpm monorepo with shared package and mailpit`.

#### 1B. Prisma schema, migration, seed

**Files:** `apps/api/prisma/schema.prisma`, `apps/api/prisma/migrations/20261202000000_extensions/migration.sql`, `…000100_init/…` (sinh), `…000200_rls_search/…`, `apps/api/prisma/seed.ts`, `apps/api/scripts/prisma-env.mjs`, `apps/api/src/prisma/enum-parity.spec.ts`.

- [x] **Step 1: Test đồng bộ enum** – `enum-parity.spec.ts`
```ts
import { $Enums } from '@prisma/client';
import { BorrowRequestStatus, CopyStatus, LoanStatus, UserRole } from '@dt06/shared';
it.each([
  ['CopyStatus', $Enums.CopyStatus, CopyStatus],
  ['BorrowRequestStatus', $Enums.BorrowRequestStatus, BorrowRequestStatus],
  ['LoanStatus', $Enums.LoanStatus, LoanStatus],
  ['UserRole', $Enums.UserRole, UserRole],
])('%s in Prisma matches @dt06/shared', (_n, prisma, shared) => {
  expect(Object.values(prisma).sort()).toEqual(Object.values(shared).sort());
});
```
- [x] **Step 2:** chạy → FAIL (chưa có client).
- [x] **Step 3: Schema** (rút gọn những dòng chính; mọi `DateTime` dùng `@db.Timestamptz(6)`, bảng/cột `snake_case` qua `@@map`/`@map`):
```prisma
generator client { provider = "prisma-client-js" }
datasource db { provider = "postgresql"  url = env("DATABASE_URL")  directUrl = env("DIRECT_URL") }

enum UserRole { SV NV }
enum CopyStatus { SanSang DangGiu DangMuon ChoVeKe }
enum BorrowRequestStatus { DangCho DuocGiu DaNhan DaHuy QuaHanNhan }
enum LoanStatus { DangMuon DaTra }
enum ActorType { USER SYSTEM }
enum EmailStatus { PENDING SENT FAILED }
enum ReminderKind { HOLD_EXPIRY LOAN_DUE }

model User   { id String @id @db.Uuid  email String @unique  fullName  role UserRole  studentCode String? @unique  missedCount Int @default(0) … }
model Title  { id  code String @unique  name  author String?  nameSearch String @default("")  copies Copy[]  @@index([nameSearch(ops: raw("gin_trgm_ops"))], type: Gin) }
model Copy   { id  barcode String @unique  titleId  status CopyStatus @default(SanSang)  version Int @default(0)  @@index([titleId, status]) }
model BorrowRequest { id userId titleId status @default(DangCho) requestedAt copyId? holdStartedAt? holdExpiresAt? closedAt? activeKey String? @unique
                      @@index([titleId, status, requestedAt]) @@index([status, holdExpiresAt]) @@index([userId, status]) }
model Loan   { id requestId @unique copyId userId status @default(DangMuon) borrowedAt dueAt returnedAt? isOverdue Boolean @default(false) }
model AuditLog { id entityType entityId action fromStatus? toStatus? actorType actorId? metadata Json? createdAt @@index([entityType, entityId, createdAt]) }
model Notification { id userId type title body payload Json? readAt? emailStatus @default(PENDING) emailAttempts Int @default(0) emailLastError? createdAt @@index([userId, createdAt]) }
model ReminderLog { id kind targetId milestone sentAt @@unique([kind, targetId, milestone]) }
model SystemConfig { key String @id  value Json  description String?  updatedAt @updatedAt }
```
- [x] **Step 4: Migration** – `20261202000000_extensions` (tay):
```sql
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'extensions') THEN
    CREATE EXTENSION IF NOT EXISTS unaccent WITH SCHEMA extensions;
    CREATE EXTENSION IF NOT EXISTS pg_trgm  WITH SCHEMA extensions;
  ELSE
    CREATE EXTENSION IF NOT EXISTS unaccent; CREATE EXTENSION IF NOT EXISTS pg_trgm;
  END IF;
END $$;
-- unaccent() không IMMUTABLE nên bọc lại để dùng trong trigger/index; tìm schema thực tế của extension.
DO $$ DECLARE s text; BEGIN
  SELECT n.nspname INTO s FROM pg_extension e JOIN pg_namespace n ON n.oid = e.extnamespace WHERE e.extname = 'unaccent';
  EXECUTE format($f$CREATE OR REPLACE FUNCTION public.immutable_unaccent(input text) RETURNS text
    LANGUAGE sql IMMUTABLE PARALLEL SAFE STRICT AS $body$ SELECT %I.unaccent(%L::regdictionary, input) $body$$f$, s, s || '.unaccent');
END $$;
```
  Index GIN cần `gin_trgm_ops` thấy được: `search_path` của Supabase đã gồm `extensions`; ngoài Supabase extension nằm ở `public`.
  `20261202000100_init`: `node scripts/prisma-env.mjs migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > …/migration.sql` (không cần DB).
  `20261202000200_rls_search` (tay):
```sql
CREATE OR REPLACE FUNCTION public.titles_set_name_search() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.name_search := public.immutable_unaccent(lower(NEW.name)); RETURN NEW; END $$;
CREATE TRIGGER titles_name_search BEFORE INSERT OR UPDATE OF name ON public.titles
  FOR EACH ROW EXECUTE FUNCTION public.titles_set_name_search();
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;   -- lặp cho mọi bảng
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
    EXECUTE 'CREATE POLICY notifications_select_own ON public.notifications FOR SELECT TO authenticated USING (auth.uid() = user_id)';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname='supabase_realtime' AND tablename='notifications') THEN
    EXECUTE 'ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications';
  END IF;
END $$;
```
- [x] **Step 5: Seed** (`prisma/seed.ts`): tạo/cập nhật 4 tài khoản qua `supabase.auth.admin.createUser({ email, password, email_confirm: true })` (nếu đã có thì tìm qua `listUsers` và đặt lại mật khẩu), `upsert` bảng `users` với `id` = id Auth; `upsert` `system_configs` từ `DEFAULT_SYSTEM_CONFIG`; đầu sách `GT1` "Giải tích 1" với 1 bản `GT1-001` (đúng kịch bản §8) và đầu sách `GT2` "Giải tích 2" 3 bản; `SEED_BENCHMARK=1` → 2.000 đầu sách `BM0001…BM2000` × 5 bản, `createMany` theo lô 1.000, `skipDuplicates`.
- [x] **Step 6:** `pnpm --filter @dt06/api prisma:generate` → test enum PASS. Commit `feat(db): add prisma schema, migrations with rls and seed script`.
- [ ] **Step 7 (cần key):** `pnpm db:migrate`, `pnpm db:seed` → đã chạy trên Supabase chính. **Còn lại:** `pnpm db:migrate:backup`, `pnpm db:seed:backup` khi có `.env.backup`.

#### 1C. API nền: env, health, lỗi, mail, cổng thông báo

- [x] **Step 1: Test e2e hỏng** – `apps/api/test/health.e2e-spec.ts`
```ts
// PrismaService được override: $queryRaw resolve → 200 {status:'ok', db:'up', timezone:'Asia/Ho_Chi_Minh'};
// $queryRaw reject → 503, body.code === 'HEALTH_DB_DOWN', body.message tiếng Việt.
```
- [x] **Step 2:** chạy → FAIL.
- [x] **Step 3:** `load-env.ts` (tìm thư mục gốc có `pnpm-workspace.yaml`, nạp `DT06_ENV_FILE ?? '.env'`, đặt `process.env.TZ ??= 'Asia/Ho_Chi_Minh'`), `AppException(status, code, message)`, `AllExceptionsFilter` (map `HttpException` khác về tiếng Việt: 400 "Dữ liệu không hợp lệ", 401, 403, 404 "Không tìm thấy", 500 "Lỗi hệ thống"), `HealthController` (`@Public()` từ Task 2 – trong 1C chưa có guard nên chưa cần), `MailService.send({to,subject,text,html})` qua nodemailer SMTP `SMTP_HOST:SMTP_PORT`, `DevMailController POST /dev/mail/test` (tắt khi production), `NOTIFICATIONS_PORT` + `LoggingNotificationsAdapter` (`notify()` ghi log `[stub]`, #4 thay bằng bản thật).
- [x] **Step 4:** test PASS; `pnpm --filter @dt06/api build`.
- [x] **Step 5:** Commit `feat(api): add health check, error filter, mail service and notifications port`.

#### 1D. Web nền: tiếng Việt, giờ +07

- [x] **Step 1:** `lib/time.spec.ts`: `formatDateTime('2026-12-02T01:30:00Z')` → `'02/12/2026 08:30'` (chạy trong môi trường TZ bất kỳ).
- [x] **Step 2:** chạy (vitest) → FAIL; **Step 3:** cài `dayjs` + `utc` + `timezone`, `dayjs.tz.setDefault(APP_TIMEZONE)`, `formatDateTime = (v) => dayjs(v).tz(APP_TIMEZONE).format('DD/MM/YYYY HH:mm')`; `main.tsx` bọc `ConfigProvider locale={viVN}` + `dayjs.locale('vi')`; trang chủ tạm gọi `/health` hiển thị trạng thái API/DB và giờ hiện tại +07.
- [x] **Step 4:** test PASS, `pnpm build`, `pnpm lint`.
- [x] **Step 5:** Commit `feat(web): scaffold vite react app with antd vi_VN and vietnam timezone`.

**DoD Task 1:** install → `docker compose up -d` → `pnpm db:migrate` + `pnpm db:migrate:backup` → `pnpm db:seed` → `pnpm dev`; `/health` báo DB up; `POST /dev/mail/test` thấy thư trong Mailpit; `pnpm lint && pnpm build && pnpm test` xanh.

---

### Task 2: AUTH-01 – Đăng nhập & phân quyền (issue #2)

Nhánh `feature/auth-01`, tạo từ `dev` sau khi Task 1 đã merge.

**Produces:**
```ts
// apps/api/src/auth
export interface AuthUser { id: string; email: string; fullName: string; role: UserRole; studentCode: string | null }
export class SupabaseJwtVerifier { verify(token: string): Promise<{ sub: string }> }   // ném lỗi nếu sai
export const Public: () => MethodDecorator & ClassDecorator;
export const Roles: (...roles: UserRole[]) => MethodDecorator & ClassDecorator;
export const CurrentUser: ParameterDecorator;   // AuthUser
export function assertSelfOrStaff(user: AuthUser, targetUserId: string): void;  // ném 403 AUTH_FORBIDDEN_OWNER
// API: GET /auth/me → AuthUser ; GET /staff/ping → { ok: true, role: 'NV' } ; GET /students/:id/profile → AuthUser
```

- [x] **Step 1: Test e2e hỏng** – `apps/api/test/auth.e2e-spec.ts` (ký token HS256 bằng `jose` với `SUPABASE_JWT_SECRET` của test, `PrismaService.user.findUnique` mock theo bảng SV A / SV B / NV):
```ts
it('401 without token', () => request(app).get('/auth/me').expect(401));
it('401 with bad signature', ...expect(401));
it('401 when token expired', ...expect(401));
it('SV calling staff API → 403', async () => request(app).get('/staff/ping').set(auth(svA)).expect(403));
it('SV A reading SV B profile → 403', ...get(`/students/${svB.id}/profile`).expect(403));
it('NV calling staff API → 200', ...get('/staff/ping').set(auth(nv)).expect(200));
it('SV reading own profile → 200', ...get(`/students/${svA.id}/profile`).expect(200));
it('NV reading SV profile → 200', ...);
it('role comes from users table, not JWT metadata', ... token của SV có user_metadata.role='NV' → /staff/ping 403);
it('/health stays public', ...expect(200));
```
- [x] **Step 2:** chạy → FAIL.
- [x] **Step 3:** cài đặt verifier (HS256 nếu có `SUPABASE_JWT_SECRET`, ngược lại `createRemoteJWKSet(new URL('/auth/v1/.well-known/jwks.json', SUPABASE_URL))`; `jwtVerify(token, key, { audience: 'authenticated' })`), `SupabaseJwtGuard` (APP_GUARD, bỏ qua `@Public()`), `RolesGuard` (APP_GUARD, chạy sau), decorator, `assertSelfOrStaff`, `UsersService.findById`, 3 controller.
- [x] **Step 4:** test PASS. Commit `feat(auth): verify supabase jwt and enforce role and ownership guards`.
- [x] **Step 5: Web** – `lib/supabase.ts` (`createClient(VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)`, phiên lưu localStorage), `lib/api.ts` (axios `baseURL=VITE_API_URL`, interceptor gắn `Authorization: Bearer <access_token>`; 401 → `supabase.auth.signOut()` + về `/login`), `auth/AuthProvider.tsx` (lắng nghe `onAuthStateChange`, gọi `/auth/me`), `auth/ProtectedRoute.tsx` (`role` không khớp → `ForbiddenPage`), `pages/LoginPage.tsx` (Form email/mật khẩu, lỗi "Email hoặc mật khẩu không đúng"), `StudentLayout`/`StaffLayout` có nút "Đăng xuất", `/` chuyển hướng theo vai trò.
- [x] **Step 6:** test web (vitest + Testing Library): `ProtectedRoute` hiện "Bạn không có quyền truy cập trang này" khi SV vào route NV; chuyển `/login` khi chưa đăng nhập.
- [x] **Step 7:** Commit `feat(web): add vietnamese login page, protected routes and logout`.
- [x] **Step 8 (cần key, Verify on dev):** SV A đăng nhập → vào `/staff` thấy 403, gọi `/students/<id SV B>/profile` 403; NV vào `/staff` được.

**DoD Task 2:** 3 AC của #2 đạt; dòng #2 trong #17 sẵn sàng kiểm chứng.

---

### Task 3+ (#3 → #15)
Người phụ trách bổ sung theo mẫu trên trước khi làm. Ràng buộc chung: mọi chuyển trạng thái trong `prisma.$transaction` + `SELECT … FOR UPDATE` trên `copies`; mỗi chuyển trạng thái ghi `audit_logs`; gửi thông báo qua `NOTIFICATIONS_PORT`; cập nhật `activeKey` khi yêu cầu vào/ra trạng thái hoạt động.

---

### Task 7: NV-01 – Chọn bản sao để giữ (issue #7)

Nhánh `feature/nv-01-assign-hold`, tạo từ `dev` sau #6.

**Produces:**
```ts
// @dt06/shared
export interface StaffStudentRef { id: string; fullName: string; studentCode: string | null }
export interface HoldableCopy { id: string; barcode: string; status: CopyStatus }
export interface PendingHoldItem { requestId; requestedAt; position; student: StaffStudentRef; title; copies: HoldableCopy[] }
export interface AssignHoldResult { requestId; copyBarcode; holdExpiresAt; student; title }
// ErrorCode: HOLD_COPY_NOT_FOUND, HOLD_COPY_WRONG_TITLE, HOLD_COPY_UNAVAILABLE (409), HOLD_REQUEST_NOT_WAITING (409), HOLD_NOT_IN_LINE (409)
// apps/api/src/holds: HoldsService.pending(), HoldsService.assign(staff, requestId, barcode)
// API (NV): GET /holds/pending → PendingHoldItem[] ; POST /holds/assign { requestId, barcode } → AssignHoldResult
```

- [x] **Step 1: Test CSDL hỏng** – `test/db/holds-assign.db-spec.ts`: danh sách chỉ gồm k yêu cầu đầu hàng (k = số bản `SanSang`/`ChoVeKe`), xếp theo thời điểm gửi; bản `ChoVeKe` giữ được; giữ bản → `DuocGiu` + `hold_expires_at` (2 ngày, demo 2 phút) + 2 dòng `audit_logs` + `HOLD_READY`; từ chối người đứng sau (`HOLD_NOT_IN_LINE`), bản khác đầu sách, mã không tồn tại, bản đã giữ (409), yêu cầu đã giữ (409); hai NV giữ cùng bản cùng lúc → đúng một thành công, còn lại 409.
- [x] **Step 2:** chạy → FAIL (module chưa có).
- [x] **Step 3:** `HoldsService` – `pending()` dùng `row_number()` theo đầu sách; `assign()` trong `prisma.$transaction`: khóa `copies` rồi `borrow_requests` (`SELECT … FOR UPDATE`, cùng thứ tự với `releaseCopy`), kiểm lại điều kiện sau khi khóa, ghi `audit_logs`, gửi `HOLD_READY` qua `RequestsService.notifyHeld` sau commit. `HoldsController` `@Roles(NV)`.
- [x] **Step 4:** test e2e `test/holds.e2e-spec.ts` (401, SV → 403, body sai → 400).
- [x] **Step 5: Web** – `pages/staff/PendingHoldsPage.tsx` làm trang chủ `/staff`: bảng theo thứ tự hàng chờ, ô mã bản sao gợi ý bản rảnh đúng đầu sách, Enter = Giữ bản, nút chính chỉ ở hàng đầu, lỗi 409 hiện tại chỗ rồi làm mới danh sách. `App.tsx` có `STAFF_PAGES` để các màn NV sau gắn vào.
- [x] **Step 6:** `pnpm lint && pnpm test && pnpm test:db && pnpm build` xanh.

**Ghi chú:** đường dẫn API theo quy ước hiện có của repo (không có tiền tố `/api`): `/holds/pending`, `/holds/assign`.

---

### Task 10: NV-02 – Xác nhận bàn giao (issue #10)

Nhánh `feature/nv-02-handover`, tạo từ `feature/nv-01-assign-hold` (#10 phụ thuộc #7).

**Produces:**
```ts
// @dt06/shared
export interface HandoverHold { requestId; title; copyBarcode; holdExpiresAt; expired: boolean }
export interface HandoverLookup { student: StaffStudentRef & { email }; holds: HandoverHold[]; dueAtIfNow: string }
export interface HandoverResult { loanId; requestId; copyBarcode; dueAt; student; title }
// ErrorCode: HANDOVER_LOOKUP_NOT_FOUND (404), HANDOVER_NOT_HELD (409), HANDOVER_WRONG_STUDENT (400), HANDOVER_WRONG_COPY (400), HANDOVER_HOLD_EXPIRED (409)
// apps/api/src/loans: LoansService.holdsLookup(q), LoansService.handover(staff, { requestId, studentId, barcode })
// API (NV): GET /loans/holds-lookup?q= → HandoverLookup ; POST /loans/handover { requestId, studentId, barcode } → HandoverResult
```

- [x] **Step 1: Test CSDL hỏng** – `test/db/loans-handover.db-spec.ts`: tìm theo mã SV (không phân biệt hoa thường) hoặc mã bản sao đang giữ; bản quá hạn giữ có `expired: true`; bàn giao → yêu cầu `DaNhan` (`active_key` NULL), bản `DangMuon`, tạo `Loan` (`due_at` = 14 ngày, demo 10 phút), 3 dòng `audit_logs`, lượt mượn hiện ở `GET /requests/me` của SV; sai SV / sai bản / quá hạn giữ → từ chối, không đổi gì; yêu cầu không `DuocGiu` → 409; bàn giao hai lần cùng lúc → chỉ một lượt mượn.
- [x] **Step 2:** chạy → FAIL.
- [x] **Step 3:** `LoansService` – `handover()` trong `prisma.$transaction`, khóa `copies` rồi `borrow_requests` (`SELECT … FOR UPDATE`), kiểm BR-10 sau khi khóa, ghi `audit_logs`. `LoansController` `@Roles(NV)`.
- [x] **Step 4:** test e2e `test/loans.e2e-spec.ts` (401, SV → 403, đầu vào sai → 400).
- [x] **Step 5: Web** – `pages/staff/HandoverPage.tsx` (`/staff/handover`): một ô nhận mã SV hoặc mã bản sao, bảng bản đang giữ (dòng quá hạn bị khóa, ghi "Không bàn giao được (BR-10)"), "Hạn trả sẽ là …", nút "Bàn giao N cuốn"; xong thì xóa ô và focus lại.
- [x] **Step 6:** `pnpm lint && pnpm test && pnpm test:db && pnpm build` xanh.

---

### Task 11: NV-03 – Ghi nhận trả & tự giữ cho người kế tiếp (issue #11)

Nhánh `feature/nv-03-return`, tạo từ `feature/nv-02-handover` (#11 phụ thuộc #10).

**Produces:**
```ts
// @dt06/shared
export interface ReturnPreview { loanId; copyBarcode; title; student; borrowedAt; dueAt; overdue: boolean; overdueDays: number }
export interface ReturnResult { loanId; copyBarcode; title; student; returnedAt; isOverdue; overdueDays;
  next: { kind: 'held'; requestId; student; holdExpiresAt } | { kind: 'shelf' } }
// ErrorCode: RETURN_COPY_NOT_FOUND (404), RETURN_NOT_ON_LOAN (409)
// apps/api/src/holds/release-copy.ts: thêm tùy chọn idleStatus ('ChoVeKe' mặc định | 'SanSang'); kết quả shelf kèm status
// apps/api/src/loans: LoansService.returnLookup(barcode), LoansService.returnCopy(staff, barcode)
// API (NV): GET /loans/return-lookup?barcode= → ReturnPreview ; POST /loans/return { barcode } → ReturnResult
```

- [x] **Step 1: Test CSDL hỏng** – `test/db/loans-return.db-spec.ts`: xem trước người mượn / hạn trả / số ngày trễ; bản không `DangMuon` → 409 (thông điệp nêu trạng thái hiện tại), mã lạ → 404; B, C đang chờ → trả bản của A: lượt mượn `DaTra`, bản `DangGiu` cho B, B nhận `HOLD_READY`, C lên vị trí 1; không ai chờ → bản `SanSang`; trả trễ → `is_overdue`; người đầu hàng đã chạm hạn mức BR-08 vẫn được giữ; quét trả hai lần cùng lúc → chỉ trả một lần.
- [x] **Step 2:** chạy → FAIL.
- [x] **Step 3:** `returnCopy()` trong `prisma.$transaction`: khóa `copies` rồi `loans` (`SELECT … FOR UPDATE`), lượt mượn → `DaTra` + `LOAN_RETURNED` audit, rồi `releaseCopy(…, { idleStatus: 'SanSang', reason: 'LOAN_RETURNED' })`; gửi `HOLD_READY` qua `RequestsService.notifyHeld` sau commit.
- [x] **Step 4:** test e2e bổ sung trong `test/loans.e2e-spec.ts`.
- [x] **Step 5: Web** – `pages/staff/ReturnsPage.tsx` (`/staff/returns`): quét → xem trước (BR-11) → "Ghi nhận trả"; Enter lần hai trên cùng mã = ghi nhận; kết quả hiện to "Đặt lên kệ giữ cho [SV]" hoặc "Đưa về kệ sách"; nút "Ghi nhận cuốn tiếp theo".
- [x] **Step 6:** `pnpm lint && pnpm test && pnpm test:db && pnpm build` xanh.

---

### Task 9: NV-04 – Đối chiếu & cất về kệ (issue #9)

Nhánh `feature/nv-04-reconcile`, tạo từ `feature/nv-03-return` (#9 phụ thuộc #11).

**Produces:**
```ts
// @dt06/shared
export interface ReshelveItem { copyId; barcode; title; lastEnded: { requestId; status; student; closedAt } | null }
export interface EndedHoldItem { requestId; status; student; title; copyBarcode; closedAt;
  outcome: { kind: 'held'; student } | { kind: 'shelf' } | { kind: 'unknown' } }
export interface OverdueLoanItem { loanId; copyBarcode; title; student; dueAt; overdueDays }
export interface ReconciliationReport { from; to; reshelve: ReshelveItem[]; endedHolds: EndedHoldItem[]; overdueLoans: OverdueLoanItem[] }
export interface ShelveResult { copyId; barcode; status }
// ErrorCode: COPY_NOT_FOUND (404), SHELVE_NOT_PENDING (409)
// apps/api/src/history: HistoryService.reconciliation(from, to), HistoryService.shelve(staff, copyId)
// API (NV): GET /history/reconciliation?from=&to= (mặc định 24 giờ gần nhất) ; POST /history/copies/:id/shelve
```

- [x] **Step 1: Test CSDL hỏng** – `test/db/history-reconcile.db-spec.ts` (mô phỏng HT-01 bằng `releaseCopy` vì #8 chưa có): giữ hết hạn, không ai chờ → bản ở "Chờ về kệ" kèm lý do; hủy giữ khi còn người chờ → "Đã chuyển cho [SV]"; một bản qua nhiều lượt giữ, mỗi lượt đúng kết quả; lọc lượt giữ theo khoảng thời gian nhưng việc tồn (chờ về kệ, quá hạn trả) luôn hiện; hủy khi mới Đang chờ không hiện; lượt mượn quá hạn kèm số ngày; "Đã cất về kệ" → `SanSang` + `COPY_SHELVED` audit; bản không `ChoVeKe` → 409; bấm hai lần cùng lúc → cất một lần.
- [x] **Step 2:** chạy → FAIL.
- [x] **Step 3:** `HistoryService` – "Hệ thống đã làm" lấy từ `audit_logs`: dòng giao bản cho yêu cầu (metadata `requestId`), rồi dòng nhả bản kế tiếp trên cùng bản sao (`COPY_HOLD_REASSIGNED` → người nhận, `COPY_TO_RESHELVE` → chờ về kệ). `shelve()` khóa `copies` (`SELECT … FOR UPDATE`) trong giao dịch.
- [x] **Step 4:** test e2e `test/history.e2e-spec.ts` (401, SV → 403, khoảng thời gian sai → 400, id sai → 404).
- [x] **Step 5: Web** – `pages/staff/ReconcilePage.tsx` (`/staff/reconcile`): ô khoảng thời gian (mặc định 24 giờ), 3 tab "Chờ về kệ / Giữ đã kết thúc / Quá hạn trả", mỗi dòng chờ về kệ có nút phụ "Đã cất về kệ".
- [x] **Step 6:** `vite.config.ts` đặt `testTimeout: 20_000` – khi có thêm các file test màn NV, test có sẵn `StudentSearchPage` quá 5 giây mặc định lúc chạy song song.
- [x] **Step 7:** `pnpm lint && pnpm test && pnpm test:db && pnpm build` xanh.

**Ngoài phạm vi:** nút "Hoàn tác 5 giây" trong wireframe – SRS không có chuyển trạng thái `SanSang → ChoVeKe` nên chưa làm.

---

### Task 13: NV-06 – Danh mục tối giản (issue #13)

Nhánh `feature/nv-06-catalog`, tạo từ `feature/nv-04-reconcile` (#13 phụ thuộc #9).

**Produces:**
```ts
// @dt06/shared
export function isValidTitleCode(code: string): boolean;            // 2–10 chữ/số
export function copyBarcodeSeq(titleCode: string, barcode: string): number | null;  // "GT1-012" → 12
export interface CreatedTitle { id; code; name; author }
export interface AddCopiesResult { title; barcodes: string[]; pendingHolds: number }
// ErrorCode: TITLE_CODE_DUPLICATE (409), COPY_BARCODE_DUPLICATE (409)
// apps/api/src/catalog: CatalogService.createTitle(), nextBarcodes(), addCopies()
// API (NV): POST /catalog/titles { code, name, author? } ; GET /catalog/titles/:id/next-barcodes?count= ;
//           POST /catalog/titles/:id/copies { count } | { barcode }
// Danh sách dùng lại GET /catalog/titles?q= (SV-01).
```

- [x] **Step 1: Test CSDL hỏng** – `test/db/catalog-admin.db-spec.ts`: đầu sách mới hiện trong tìm kiếm SV-01; mã đầu sách trùng → 409; mã bản sao tự sinh nối sau số lớn nhất của đầu sách, bản mới `SanSang` + audit `COPY_CREATED`; nhập một mã cụ thể, mã trùng → 409 và không thêm gì; thêm bản cho đầu sách có hàng chờ → yêu cầu đầu hàng vào "Cần giữ bản" (BR-04); hai NV thêm cùng lúc không trùng mã; đầu sách không tồn tại → 404.
- [x] **Step 2:** chạy → FAIL.
- [x] **Step 3:** `addCopies()` trong `prisma.$transaction`, khóa dòng `titles` (`SELECT … FOR UPDATE`) để sinh mã không trùng; trả `pendingHolds` = min(số yêu cầu Đang chờ, số bản rảnh).
- [x] **Step 4:** test e2e `test/catalog-admin.e2e-spec.ts` (401, SV → 403, đầu vào sai → 400, id sai → 404); test `barcode.spec.ts` cho 2 hàm mới.
- [x] **Step 5: Web** – `pages/staff/CatalogPage.tsx` (`/staff/catalog`): bảng Mã / Đầu sách / Tác giả / Bản sao, lọc theo tên, nút "Thêm đầu sách" (hộp thoại), "Thêm bản sao" (số bản, xem trước "Mã sẽ tạo: …"); thông báo sau khi thêm nói rõ có yêu cầu mới ở "Cần giữ bản". Không có sửa / xóa.
- [x] **Step 6:** `pnpm lint && pnpm test && pnpm test:db && pnpm build` xanh.

**Ghi chú:** ô lọc dùng lại tìm kiếm SV-01 nên chỉ lọc theo tên (không theo mã) và hiện tối đa 20 đầu sách khớp.
