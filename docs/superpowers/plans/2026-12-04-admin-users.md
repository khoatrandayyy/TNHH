# Quản trị viên quản lý tài khoản – kế hoạch thực hiện

> **Cho người thực hiện:** làm lần lượt từng task, mỗi bước có ô `- [ ]` để đánh dấu. Viết test trước, chạy cho đỏ, rồi mới viết code.

**Mục tiêu:** thêm vai trò Quản trị viên (AD) tạo / nhập CSV / sửa / khoá tài khoản; người dùng tự đặt mật khẩu qua link gửi email; trang đăng nhập có "Quên mật khẩu".

**Kiến trúc:** module `admin` mới trong API NestJS. Mọi lời gọi Supabase Auth bằng khoá service role đi qua một lớp duy nhất `AuthAdminGateway` (inject bằng token, test thay bằng bản giả). `PasswordLinkService` sinh link khôi phục rồi gửi bằng `MailService` sẵn có. Web thêm cụm route `/admin`, trang `/set-password`, form quên mật khẩu.

**Công nghệ:** NestJS 11, Prisma 6.19, `@supabase/supabase-js` (đã có trong `apps/api`), React 19 + antd 5, Vitest, Jest.

**Thiết kế:** `docs/superpowers/specs/2026-12-04-admin-users-design.md`

## Ràng buộc chung
- Chỉ thêm: enum `UserRole` thêm `AD`, cột `users.disabled_at`. Không sửa / xoá cột cũ.
- Không tự đăng ký, không đổi vai trò, không xoá tài khoản, không SSO, không cấu hình SMTP thật.
- Admin không tự khoá chính mình; giao diện không tạo được Admin (chỉ seed tạo `admin@dt06.test`).
- CSV: cột đúng thứ tự `email,ho_ten,vai_tro,ma_sv,nganh`, UTF-8, tối đa 500 dòng; file có lỗi thì không cho xác nhận.
- Quên mật khẩu luôn trả: "Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu." Mỗi email tối đa 1 lần / 60 giây. Tài khoản bị khoá không được gửi.
- Mật khẩu mới tối thiểu 8 ký tự.
- Link trỏ về `${WEB_URL}/set-password`, `WEB_URL` mặc định `http://localhost:5173`.
- Không bao giờ in khoá service role, link khôi phục hay mật khẩu ra log.
- Tài khoản thử chỉ dùng `@dt06.test`. Mọi ghi vào Supabase thật phải hỏi người phụ trách trước.
- Mỗi task một hoặc vài commit nhỏ, Conventional Commits tiếng Anh, không thêm dòng tác giả phụ.

## Sơ đồ file
| File | Trách nhiệm |
|---|---|
| `apps/api/prisma/migrations/20261205000000_admin_role/migration.sql` | Thêm `AD`, `disabled_at` |
| `packages/shared/src/admin.ts` | Kiểu dữ liệu dùng chung API ↔ web cho màn Admin |
| `apps/api/src/admin/auth-admin.gateway.ts` | Bọc Supabase Auth admin: tạo user, sinh link, khoá / mở |
| `apps/api/src/admin/password-link.service.ts` | Sinh link + gửi email; giới hạn tần suất quên mật khẩu |
| `apps/api/src/admin/admin-users.service.ts` | Danh sách, tạo, sửa, khoá, mở khoá, gửi lại link |
| `apps/api/src/admin/user-import.ts` | Đọc và kiểm tra CSV người dùng (hàm thuần) |
| `apps/api/src/admin/admin-users.controller.ts` | Endpoint `/admin/...`, chỉ AD |
| `apps/api/src/admin/password-link.controller.ts` | `POST /auth/password-link` công khai |
| `apps/web/src/layouts/AdminLayout.tsx` | Khung trang Admin |
| `apps/web/src/pages/admin/UsersPage.tsx` | Bảng người dùng + hành động |
| `apps/web/src/pages/admin/UserFormModal.tsx` | Form tạo / sửa |
| `apps/web/src/pages/admin/ImportUsersModal.tsx` | Tải CSV, xem trước, xác nhận |
| `apps/web/src/pages/SetPasswordPage.tsx` | Đặt mật khẩu từ link |
| `apps/web/src/pages/ForgotPasswordForm.tsx` | Form quên mật khẩu trong trang đăng nhập |

## Bắt đầu
```bash
git fetch origin
git checkout -b feature/admin-users origin/dev
```
Bật CSDL test (`docker compose --profile test up -d testdb`) trước khi chạy `test:db`. Dừng dev server trước mỗi lần `prisma generate`.

---

### Task 1: Vai trò AD, khoá tài khoản, Admin mẫu

**Files:**
- Create: `apps/api/prisma/migrations/20261205000000_admin_role/migration.sql`
- Modify: `apps/api/prisma/schema.prisma` (enum `UserRole`, model `User`)
- Modify: `packages/shared/src/status.ts:4-5,33-36`, `packages/shared/src/errors.ts`
- Modify: `apps/api/src/auth/auth.types.ts`, `apps/api/src/users/users.service.ts`, `apps/api/src/auth/supabase-jwt.guard.ts`
- Modify: `apps/api/src/audit/audit.ts:3`
- Modify: `apps/api/prisma/seed.ts:17-28`
- Modify: `apps/web/src/auth/roles.ts`
- Test: `apps/api/test/auth.e2e-spec.ts`, `apps/api/test/db/smart-library-schema.db-spec.ts`, `apps/web/src/auth/roles.spec.ts` (tạo mới)

**Interfaces:**
- Produces: `UserRole.AD = 'AD'`; `USER_ROLE_LABEL.AD = 'Quản trị viên'`; `ErrorCode.AUTH_ACCOUNT_DISABLED`, `USER_NOT_FOUND`, `USER_EMAIL_DUPLICATE`, `USER_STUDENT_CODE_DUPLICATE`, `USER_CANNOT_DISABLE_SELF`, `USER_IMPORT_INVALID`, `MAJOR_NOT_FOUND`; `AuditEntity` có `'User'`; `homePathFor('AD') === '/admin'`; `UsersService.findAuthUser` trả thêm `disabled: boolean`.

- [ ] **Step 1: Test e2e – tài khoản bị khoá bị từ chối**

Thêm vào `apps/api/test/auth.e2e-spec.ts` (dùng `createTestApp`, `authHeader` sẵn có):

```ts
it('rejects a disabled account with 403 AUTH_ACCOUNT_DISABLED', async () => {
  const { app, prisma } = await createTestApp();
  prisma.user.findUnique.mockResolvedValue({
    id: 'u-1', email: 'sv.x@dt06.test', fullName: 'X', role: 'SV', studentCode: 'SVX', disabledAt: new Date(),
  });
  const res = await request(app.getHttpServer()).get('/auth/me').set(await authHeader('u-1'));
  expect(res.status).toBe(403);
  expect(res.body.code).toBe('AUTH_ACCOUNT_DISABLED');
  expect(res.body.message).toBe('Tài khoản đã bị khoá, vui lòng liên hệ thư viện');
  await app.close();
});
```

Thêm vào `smart-library-schema.db-spec.ts`:

```ts
it('accepts the AD role and a disabled date on users', async () => {
  const admin = await prisma.user.create({
    data: { id: randomUUID(), email: `ad-${randomUUID().slice(0, 6)}@dt06.test`, fullName: 'Admin', role: 'AD', disabledAt: new Date('2026-12-05') },
  });
  expect(admin).toMatchObject({ role: 'AD', disabledAt: new Date('2026-12-05') });
});
```

Tạo `apps/web/src/auth/roles.spec.ts`:

```ts
import { homePathFor } from './roles';
it('sends each role to its own area', () => {
  expect(homePathFor('SV')).toBe('/student');
  expect(homePathFor('NV')).toBe('/staff');
  expect(homePathFor('AD')).toBe('/admin');
});
```

- [ ] **Step 2: Chạy cho đỏ**

Run: `pnpm --filter @dt06/api test -- auth.e2e` → FAIL (trả 200). `pnpm --filter @dt06/api test:db -- smart-library-schema` → FAIL (`AD` không hợp lệ). `pnpm --filter @dt06/web exec vitest run roles` → FAIL.

- [ ] **Step 3: Migration và schema**

`migration.sql`:

```sql
-- Vai trò Quản trị viên và khoá tài khoản. Chỉ thêm.
ALTER TYPE "UserRole" ADD VALUE 'AD';
ALTER TABLE "users" ADD COLUMN "disabled_at" TIMESTAMPTZ(6);
```

`schema.prisma`: enum `UserRole { SV NV AD }`; trong `User` thêm

```prisma
  /// Thời điểm Admin khoá tài khoản; NULL = đang hoạt động.
  disabledAt  DateTime? @map("disabled_at") @db.Timestamptz(6)
```

Chạy `prisma generate` (dừng dev server trước, nếu không Windows khoá file engine).

- [ ] **Step 4: Shared**

`status.ts`: `export const UserRole = { SV: 'SV', NV: 'NV', AD: 'AD' } as const;` và thêm `AD: 'Quản trị viên'` vào `USER_ROLE_LABEL`.
`errors.ts`, trước `} as const;`:

```ts
  // Tài khoản (AD-01…AD-06, TK-01)
  AUTH_ACCOUNT_DISABLED: 'AUTH_ACCOUNT_DISABLED',
  USER_NOT_FOUND: 'USER_NOT_FOUND',
  USER_EMAIL_DUPLICATE: 'USER_EMAIL_DUPLICATE',
  USER_STUDENT_CODE_DUPLICATE: 'USER_STUDENT_CODE_DUPLICATE',
  USER_CANNOT_DISABLE_SELF: 'USER_CANNOT_DISABLE_SELF',
  USER_IMPORT_INVALID: 'USER_IMPORT_INVALID',
  MAJOR_NOT_FOUND: 'MAJOR_NOT_FOUND',
```

Chạy `pnpm --filter @dt06/shared build`.

- [ ] **Step 5: Guard**

`auth.types.ts`: thêm `disabled?: boolean;` vào `AuthUser` (tuỳ chọn để không phải sửa mọi fixture test cũ).
`users.service.ts` `findAuthUser`: trả thêm `disabled: user.disabledAt !== null`.
`supabase-jwt.guard.ts`, ngay sau khối `if (!user)`:

```ts
    if (user.disabled) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.AUTH_ACCOUNT_DISABLED, 'Tài khoản đã bị khoá, vui lòng liên hệ thư viện');
    }
```

`/auth/me` không được trả `disabled` cho web: trong `auth.controller.ts` đổi thân `me` thành `const { disabled: _disabled, ...profile } = user; return profile;`.

- [ ] **Step 6: Audit, seed, web**

`audit.ts`: `export type AuditEntity = 'Copy' | 'BorrowRequest' | 'Loan' | 'User';`
`seed.ts`: kiểu `role: 'SV' | 'NV' | 'AD'`, thêm dòng `{ email: 'admin@dt06.test', fullName: 'Quản trị viên', role: 'AD', studentCode: null },`.
`roles.ts`:

```ts
/** Trang chủ theo vai trò: SV → /student, NV → /staff, AD → /admin. */
export function homePathFor(role: UserRole): string {
  return role === 'NV' ? '/staff' : role === 'AD' ? '/admin' : '/student';
}
```

- [ ] **Step 7: Chạy cho xanh**

Run: ba lệnh ở Step 2 → PASS. `pnpm --filter @dt06/api test` (enum-parity tự kiểm `AD` khớp Prisma) → PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/api/prisma apps/api/src packages/shared apps/api/test apps/web/src/auth
git commit -m "feat(auth): add admin role and block disabled accounts"
```

---

### Task 2: Cổng Supabase Auth admin và gửi link đặt mật khẩu

**Files:**
- Create: `apps/api/src/admin/auth-admin.gateway.ts`, `apps/api/src/admin/password-link.service.ts`, `apps/api/src/admin/password-link.controller.ts`, `apps/api/src/admin/admin.module.ts`
- Modify: `apps/api/src/app.module.ts` (import `AdminModule`), `.env.example` (thêm `WEB_URL`)
- Test: `apps/api/src/admin/password-link.service.spec.ts`, `apps/api/test/password-link.e2e-spec.ts`

**Interfaces:**
- Produces:
  - `AUTH_ADMIN` (token inject) và `interface AuthAdminGateway { createUser(email: string, fullName: string): Promise<string>; recoveryLink(email: string): Promise<string>; setBanned(id: string, banned: boolean): Promise<void>; }` — `createUser` trả id Supabase; ném `EmailTakenError` nếu email đã có trên Auth.
  - `PasswordLinkService.send(user: { email: string; fullName: string }): Promise<void>` — ném lỗi nếu sinh link / gửi mail hỏng.
  - `PasswordLinkService.requestReset(email: string): Promise<void>` — không bao giờ ném; im lặng khi email không có, bị khoá, hoặc trong 60 giây.
  - `PASSWORD_LINK_SENT_MESSAGE = 'Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.'` (đặt trong `packages/shared/src/admin.ts`, tạo ở bước này).

- [ ] **Step 1: Test đơn vị `PasswordLinkService`**

```ts
import { PasswordLinkService } from './password-link.service';

const gateway = { createUser: jest.fn(), recoveryLink: jest.fn().mockResolvedValue('https://sb.test/verify?token=abc'), setBanned: jest.fn() };
const mail = { send: jest.fn().mockResolvedValue({ messageId: 'm1' }) };
const prisma = { user: { findUnique: jest.fn() } };
const make = (now = () => 0) => new PasswordLinkService(gateway as never, mail as never, prisma as never, now);

beforeEach(() => jest.clearAllMocks());

it('mails the recovery link with the name of the user', async () => {
  await make().send({ email: 'sv.x@dt06.test', fullName: 'Nguyễn X' });
  expect(gateway.recoveryLink).toHaveBeenCalledWith('sv.x@dt06.test');
  const msg = mail.send.mock.calls[0][0];
  expect(msg).toMatchObject({ to: 'sv.x@dt06.test', subject: 'Đặt mật khẩu tài khoản thư viện' });
  expect(msg.text).toContain('Nguyễn X');
  expect(msg.text).toContain('https://sb.test/verify?token=abc');
});

it('sends a reset only to an active account, at most once a minute per email', async () => {
  let t = 0;
  const svc = make(() => t);
  prisma.user.findUnique.mockResolvedValue({ email: 'sv.x@dt06.test', fullName: 'X', disabledAt: null });
  await svc.requestReset(' SV.X@dt06.test ');
  t = 30_000;
  await svc.requestReset('sv.x@dt06.test');
  expect(mail.send).toHaveBeenCalledTimes(1);
  t = 61_000;
  await svc.requestReset('sv.x@dt06.test');
  expect(mail.send).toHaveBeenCalledTimes(2);
});

it('stays silent for unknown or disabled emails and when sending fails', async () => {
  prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ email: 'a@dt06.test', fullName: 'A', disabledAt: new Date() });
  await make().requestReset('none@dt06.test');
  await make().requestReset('a@dt06.test');
  expect(mail.send).not.toHaveBeenCalled();
  prisma.user.findUnique.mockResolvedValue({ email: 'b@dt06.test', fullName: 'B', disabledAt: null });
  gateway.recoveryLink.mockRejectedValueOnce(new Error('down'));
  await expect(make().requestReset('b@dt06.test')).resolves.toBeUndefined();
});
```

Test e2e `apps/api/test/password-link.e2e-spec.ts`:

```ts
import request from 'supertest';
import { PASSWORD_LINK_SENT_MESSAGE } from '@dt06/shared';
import { PasswordLinkService } from '../src/admin/password-link.service';
import { createTestApp } from './create-test-app';

it('POST /auth/password-link is public and always answers the same', async () => {
  const { app } = await createTestApp();
  const reset = jest.spyOn(app.get(PasswordLinkService), 'requestReset').mockResolvedValue();
  for (const email of ['sv.a@dt06.test', 'khong-co@dt06.test']) {
    const res = await request(app.getHttpServer()).post('/auth/password-link').send({ email });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ message: PASSWORD_LINK_SENT_MESSAGE });
  }
  expect(reset).toHaveBeenCalledTimes(2);
  const bad = await request(app.getHttpServer()).post('/auth/password-link').send({ email: 'không phải email' });
  expect(bad.status).toBe(400);
  await app.close();
});
```

- [ ] **Step 2: Chạy cho đỏ**

Run: `pnpm --filter @dt06/api test -- password-link` → FAIL (module chưa có).

- [ ] **Step 3: `packages/shared/src/admin.ts` (phần đầu) và export**

```ts
/** TK-01: câu trả lời duy nhất của "Quên mật khẩu", không lộ email nào có trong hệ thống. */
export const PASSWORD_LINK_SENT_MESSAGE = 'Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.';
/** TK-02: độ dài tối thiểu mật khẩu. */
export const PASSWORD_MIN_LENGTH = 8;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
```

Thêm `export * from './admin';` vào `packages/shared/src/index.ts`; build shared.

- [ ] **Step 4: `auth-admin.gateway.ts`**

```ts
import { Injectable } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const AUTH_ADMIN = Symbol('AUTH_ADMIN');

export class EmailTakenError extends Error {}

export interface AuthAdminGateway {
  /** Tạo người dùng Supabase Auth đã xác nhận email, chưa có mật khẩu; trả id. */
  createUser(email: string, fullName: string): Promise<string>;
  /** Link khôi phục một lần, dẫn về `${WEB_URL}/set-password`. */
  recoveryLink(email: string): Promise<string>;
  setBanned(id: string, banned: boolean): Promise<void>;
}

/** Duy nhất nơi dùng khoá service role. Tạo client khi cần để test và môi trường thiếu khoá vẫn khởi động được. */
@Injectable()
export class SupabaseAuthAdminGateway implements AuthAdminGateway {
  private client: SupabaseClient | null = null;

  private admin() {
    if (!this.client) {
      const url = process.env.SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new Error('Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY');
      this.client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    }
    return this.client.auth.admin;
  }

  async createUser(email: string, fullName: string): Promise<string> {
    const { data, error } = await this.admin().createUser({ email, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error) throw error.code === 'email_exists' ? new EmailTakenError(email) : error;
    return data.user.id;
  }

  async recoveryLink(email: string): Promise<string> {
    const redirectTo = `${process.env.WEB_URL || 'http://localhost:5173'}/set-password`;
    const { data, error } = await this.admin().generateLink({ type: 'recovery', email, options: { redirectTo } });
    if (error) throw error;
    return data.properties.action_link;
  }

  async setBanned(id: string, banned: boolean): Promise<void> {
    const { error } = await this.admin().updateUserById(id, { ban_duration: banned ? '876000h' : 'none' });
    if (error) throw error;
  }
}
```

- [ ] **Step 5: `password-link.service.ts`**

```ts
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AUTH_ADMIN, type AuthAdminGateway } from './auth-admin.gateway';

const RESET_COOLDOWN_MS = 60_000;

@Injectable()
export class PasswordLinkService {
  private readonly logger = new Logger(PasswordLinkService.name);
  private readonly lastReset = new Map<string, number>();

  constructor(
    @Inject(AUTH_ADMIN) private readonly gateway: AuthAdminGateway,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
    @Optional() @Inject('NOW') private readonly now: () => number = Date.now,
  ) {}

  /** AD-02, AD-03, AD-06: gửi link đặt mật khẩu. Không ghi link vào log. */
  async send(user: { email: string; fullName: string }): Promise<void> {
    const link = await this.gateway.recoveryLink(user.email);
    await this.mail.send({
      to: user.email,
      subject: 'Đặt mật khẩu tài khoản thư viện',
      text:
        `Chào ${user.fullName},\n\nBấm link sau để đặt mật khẩu tài khoản thư viện ĐT06:\n${link}\n\n` +
        'Link chỉ dùng được một lần và sẽ hết hạn. Hết hạn thì vào trang đăng nhập, chọn "Quên mật khẩu?" để nhận link mới.\n' +
        'Nếu bạn không yêu cầu, hãy bỏ qua email này.',
    });
  }

  /** TK-01: không bao giờ ném lỗi, để kết quả không lộ email nào có trong hệ thống. */
  async requestReset(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const at = this.now();
    if (at - (this.lastReset.get(email) ?? -Infinity) < RESET_COOLDOWN_MS) return;
    this.lastReset.set(email, at);
    try {
      const user = await this.prisma.user.findUnique({ where: { email }, select: { email: true, fullName: true, disabledAt: true } });
      if (!user || user.disabledAt) return;
      await this.send(user);
    } catch (err) {
      this.logger.warn(`Không gửi được link đặt lại mật khẩu: ${(err as Error).message}`);
    }
  }
}
```

Ghi chú: email trong bảng `users` của seed đều chữ thường; email do Admin tạo cũng được lưu chữ thường (Task 3).

- [ ] **Step 6: Controller công khai và module**

`password-link.controller.ts`:

```ts
import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { EMAIL_PATTERN, ErrorCode, PASSWORD_LINK_SENT_MESSAGE } from '@dt06/shared';
import { Public } from '../auth/auth.decorators';
import { AppException } from '../common/app.exception';
import { PasswordLinkService } from './password-link.service';

@Controller('auth')
export class PasswordLinkController {
  constructor(private readonly links: PasswordLinkService) {}

  /** TK-01: POST /auth/password-link { email } – công khai, luôn trả cùng một câu. */
  @Public()
  @Post('password-link')
  @HttpCode(HttpStatus.OK)
  async request(@Body() body: { email?: unknown }) {
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    if (!EMAIL_PATTERN.test(email) || email.length > 200) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Email không hợp lệ');
    }
    await this.links.requestReset(email);
    return { message: PASSWORD_LINK_SENT_MESSAGE };
  }
}
```

`admin.module.ts` (Task 3, 4 bổ sung controller / provider):

```ts
import { Module } from '@nestjs/common';
import { AUTH_ADMIN, SupabaseAuthAdminGateway } from './auth-admin.gateway';
import { PasswordLinkController } from './password-link.controller';
import { PasswordLinkService } from './password-link.service';

@Module({
  controllers: [PasswordLinkController],
  providers: [{ provide: AUTH_ADMIN, useClass: SupabaseAuthAdminGateway }, PasswordLinkService],
})
export class AdminModule {}
```

Thêm `AdminModule` vào `imports` của `app.module.ts`. `.env.example`, cạnh nhóm SMTP:

```
# Địa chỉ web dùng trong link đặt mật khẩu (thêm `${WEB_URL}/set-password` vào Supabase → Authentication → URL Configuration → Redirect URLs)
WEB_URL=http://localhost:5173
```

- [ ] **Step 7: Chạy cho xanh** — `pnpm --filter @dt06/api test -- password-link` → PASS.

- [ ] **Step 8: Commit**

```bash
git add apps/api/src/admin apps/api/src/app.module.ts apps/api/test/password-link.e2e-spec.ts packages/shared .env.example
git commit -m "feat(auth): send password links by email and add forgot-password endpoint"
```

---

### Task 3: API quản lý người dùng (AD-01, AD-02, AD-04, AD-05, AD-06)

**Files:**
- Create: `apps/api/src/admin/admin-users.service.ts`, `apps/api/src/admin/admin-users.controller.ts`, `apps/api/test/db/admin-users.db-spec.ts`, `apps/api/test/admin-users.e2e-spec.ts`
- Modify: `packages/shared/src/admin.ts`, `apps/api/src/admin/admin.module.ts`

**Interfaces:**
- Consumes: `AUTH_ADMIN`, `AuthAdminGateway`, `EmailTakenError`, `PasswordLinkService.send`, `writeAudit`, các `ErrorCode` của Task 1.
- Produces (thêm vào `packages/shared/src/admin.ts`):

```ts
import type { UserRole } from './status';

export type ManagedRole = 'SV' | 'NV';
export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentCode: string | null;
  major: { code: string; name: string } | null;
  disabled: boolean;
  createdAt: string;
}
export interface AdminUserQuery { q?: string; role?: UserRole; major?: string; status?: 'active' | 'disabled'; page?: number }
export interface AdminUserList { items: AdminUserRow[]; total: number; page: number; pageSize: number }
export interface CreateUserInput { email: string; fullName: string; role: ManagedRole; studentCode?: string | null; majorCode?: string | null }
export interface UpdateUserInput { fullName?: string; studentCode?: string | null; majorCode?: string | null }
/** Kết quả tạo: `mailSent = false` khi tài khoản đã tạo nhưng gửi link lỗi (Admin bấm Gửi lại link). */
export interface CreateUserResult { user: AdminUserRow; mailSent: boolean }
export interface MajorOption { code: string; name: string }
export const ADMIN_PAGE_SIZE = 20;
```

- `AdminUsersService`: `list(query): Promise<AdminUserList>`, `majors(): Promise<MajorOption[]>`, `create(input, actorId): Promise<CreateUserResult>`, `createProfile(input, actorId, tx?)` (dùng chung với Task 4), `update(id, input, actorId): Promise<AdminUserRow>`, `setDisabled(id, disabled, actorId): Promise<AdminUserRow>`, `resendLink(id, actorId): Promise<void>`.
- Endpoint (mọi route `@Roles(UserRole.AD)`): `GET /admin/users`, `GET /admin/majors`, `POST /admin/users`, `PATCH /admin/users/:id`, `POST /admin/users/:id/disable`, `POST /admin/users/:id/enable`, `POST /admin/users/:id/password-link`.

- [ ] **Step 1: Test CSDL**

```ts
import { randomUUID } from 'node:crypto';
import { AdminUsersService } from '../../src/admin/admin-users.service';
import { EmailTakenError } from '../../src/admin/auth-admin.gateway';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createStudent, createTestPrisma, resetDb } from './db-helpers';

describe('AD – quản lý tài khoản (CSDL thật)', () => {
  let prisma: PrismaService;
  let service: AdminUsersService;
  const gateway = { createUser: jest.fn(), recoveryLink: jest.fn(), setBanned: jest.fn() };
  const links = { send: jest.fn() };
  let adminId: string;

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
    jest.clearAllMocks();
    gateway.createUser.mockImplementation(async () => randomUUID());
    links.send.mockResolvedValue(undefined);
    service = new AdminUsersService(prisma, gateway as never, links as never);
    adminId = (await prisma.user.create({ data: { id: randomUUID(), email: 'admin@dt06.test', fullName: 'Admin', role: 'AD' } })).id;
    await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
  });
  afterAll(() => prisma.$disconnect());

  it('creates a student with major, lower-cases the email, mails the link and logs it', async () => {
    const { user, mailSent } = await service.create(
      { email: ' SV.New@dt06.test ', fullName: 'Sinh viên Mới', role: 'SV', studentCode: 'SE9001', majorCode: 'SE' },
      adminId,
    );
    expect(mailSent).toBe(true);
    expect(user).toMatchObject({ email: 'sv.new@dt06.test', role: 'SV', studentCode: 'SE9001', major: { code: 'SE' }, disabled: false });
    expect(gateway.createUser).toHaveBeenCalledWith('sv.new@dt06.test', 'Sinh viên Mới');
    expect(links.send).toHaveBeenCalledWith({ email: 'sv.new@dt06.test', fullName: 'Sinh viên Mới' });
    const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: user.id } });
    expect(log).toMatchObject({ entityType: 'User', action: 'USER_CREATED', actorType: 'USER', actorId: adminId });
  });

  it('keeps the account when the mail fails and reports mailSent = false', async () => {
    links.send.mockRejectedValueOnce(new Error('smtp down'));
    const { mailSent } = await service.create({ email: 'nv.new@dt06.test', fullName: 'NV', role: 'NV' }, adminId);
    expect(mailSent).toBe(false);
    expect(await prisma.user.count({ where: { email: 'nv.new@dt06.test' } })).toBe(1);
  });

  it.each([
    ['a student without code', { email: 'a@dt06.test', fullName: 'A', role: 'SV' }, 'BAD_REQUEST'],
    ['an unknown major', { email: 'b@dt06.test', fullName: 'B', role: 'SV', studentCode: 'X1', majorCode: 'ZZ' }, 'MAJOR_NOT_FOUND'],
    ['a staff with a major', { email: 'c@dt06.test', fullName: 'C', role: 'NV', majorCode: 'SE' }, 'BAD_REQUEST'],
    ['the AD role', { email: 'd@dt06.test', fullName: 'D', role: 'AD' }, 'BAD_REQUEST'],
  ])('rejects %s before touching Supabase', async (_c, input, code) => {
    await expect(service.create(input as never, adminId)).rejects.toMatchObject({ response: { code } });
    expect(gateway.createUser).not.toHaveBeenCalled();
  });

  it('rejects a duplicate email or student code', async () => {
    const sv = await createStudent(prisma, 'Cũ');
    await expect(service.create({ email: sv.email, fullName: 'X', role: 'SV', studentCode: 'NEW1' }, adminId)).rejects.toMatchObject({
      response: { code: 'USER_EMAIL_DUPLICATE' },
    });
    await expect(service.create({ email: 'x@dt06.test', fullName: 'X', role: 'SV', studentCode: sv.studentCode }, adminId)).rejects.toMatchObject({
      response: { code: 'USER_STUDENT_CODE_DUPLICATE' },
    });
    gateway.createUser.mockRejectedValueOnce(new EmailTakenError('y@dt06.test'));
    await expect(service.create({ email: 'y@dt06.test', fullName: 'Y', role: 'NV' }, adminId)).rejects.toMatchObject({
      response: { code: 'USER_EMAIL_DUPLICATE' },
    });
  });

  it('lists, searches without accents and filters by role, major and status', async () => {
    await service.create({ email: 'tran.binh@dt06.test', fullName: 'Trần Bình', role: 'SV', studentCode: 'SE1', majorCode: 'SE' }, adminId);
    await service.create({ email: 'nv.2@dt06.test', fullName: 'Lê Thủ Thư', role: 'NV' }, adminId);
    expect((await service.list({ q: 'tran binh' })).items.map((u) => u.email)).toEqual(['tran.binh@dt06.test']);
    expect((await service.list({ q: 'SE1' })).total).toBe(1);
    expect((await service.list({ role: 'NV' })).items.map((u) => u.email)).toEqual(['nv.2@dt06.test']);
    expect((await service.list({ major: 'SE' })).total).toBe(1);
    expect((await service.list({ status: 'disabled' })).total).toBe(0);
    expect((await service.list({})).total).toBe(3);
  });

  it('updates name, code and major; clears the major with null', async () => {
    const { user } = await service.create({ email: 'u@dt06.test', fullName: 'U', role: 'SV', studentCode: 'U1' }, adminId);
    expect(await service.update(user.id, { fullName: 'U Mới', majorCode: 'SE' }, adminId)).toMatchObject({ fullName: 'U Mới', major: { code: 'SE' } });
    expect((await service.update(user.id, { majorCode: null }, adminId)).major).toBeNull();
  });

  it('disables and enables on both sides, but never the admin themselves', async () => {
    const { user } = await service.create({ email: 'k@dt06.test', fullName: 'K', role: 'SV', studentCode: 'K1' }, adminId);
    expect((await service.setDisabled(user.id, true, adminId)).disabled).toBe(true);
    expect(gateway.setBanned).toHaveBeenLastCalledWith(user.id, true);
    expect((await service.setDisabled(user.id, false, adminId)).disabled).toBe(false);
    expect(gateway.setBanned).toHaveBeenLastCalledWith(user.id, false);
    await expect(service.setDisabled(adminId, true, adminId)).rejects.toMatchObject({ response: { code: 'USER_CANNOT_DISABLE_SELF' } });
  });

  it('resends the link to an active account only', async () => {
    const { user } = await service.create({ email: 'r@dt06.test', fullName: 'R', role: 'NV' }, adminId);
    links.send.mockClear();
    await service.resendLink(user.id, adminId);
    expect(links.send).toHaveBeenCalledTimes(1);
    await service.setDisabled(user.id, true, adminId);
    await expect(service.resendLink(user.id, adminId)).rejects.toMatchObject({ response: { code: 'AUTH_ACCOUNT_DISABLED' } });
    await expect(service.resendLink(randomUUID(), adminId)).rejects.toMatchObject({ response: { code: 'USER_NOT_FOUND' } });
  });
});
```

Test e2e phân quyền `apps/api/test/admin-users.e2e-spec.ts`:

```ts
import request from 'supertest';
import { authHeader } from './jwt';
import { createTestApp } from './create-test-app';
import { AdminUsersService } from '../src/admin/admin-users.service';

const profile = (role: string) => ({ id: 'u-1', email: 'x@dt06.test', fullName: 'X', role, studentCode: null, disabledAt: null });

it.each(['SV', 'NV'])('forbids %s from every admin route', async (role) => {
  const { app, prisma } = await createTestApp();
  prisma.user.findUnique.mockResolvedValue(profile(role));
  const h = await authHeader('u-1');
  const server = app.getHttpServer();
  for (const res of [
    await request(server).get('/admin/users').set(h),
    await request(server).post('/admin/users').set(h).send({}),
    await request(server).post('/admin/users/00000000-0000-0000-0000-000000000001/disable').set(h),
    await request(server).post('/admin/users/import/preview').set(h).send({ csv: '' }),
  ]) expect(res.status).toBe(403);
  await app.close();
});

it('lets an admin list users and validates the uuid', async () => {
  const { app, prisma } = await createTestApp();
  prisma.user.findUnique.mockResolvedValue(profile('AD'));
  jest.spyOn(app.get(AdminUsersService), 'list').mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 });
  const h = await authHeader('u-1');
  expect((await request(app.getHttpServer()).get('/admin/users?role=SV').set(h)).status).toBe(200);
  expect((await request(app.getHttpServer()).post('/admin/users/khong-phai-uuid/disable').set(h)).status).toBe(400);
  await app.close();
});
```

- [ ] **Step 2: Chạy cho đỏ** — `pnpm --filter @dt06/api test:db -- admin-users` và `pnpm --filter @dt06/api test -- admin-users` → FAIL.

- [ ] **Step 3: `admin-users.service.ts`**

```ts
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ADMIN_PAGE_SIZE, EMAIL_PATTERN, ErrorCode,
  type AdminUserList, type AdminUserQuery, type AdminUserRow, type CreateUserInput, type CreateUserResult,
  type MajorOption, type UpdateUserInput,
} from '@dt06/shared';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { AUTH_ADMIN, EmailTakenError, type AuthAdminGateway } from './auth-admin.gateway';
import { PasswordLinkService } from './password-link.service';

const bad = (message: string) => new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message);
const notFound = () => new AppException(HttpStatus.NOT_FOUND, ErrorCode.USER_NOT_FOUND, 'Không tìm thấy tài khoản');
const emailTaken = () => new AppException(HttpStatus.CONFLICT, ErrorCode.USER_EMAIL_DUPLICATE, 'Email đã có tài khoản');
const codeTaken = () => new AppException(HttpStatus.CONFLICT, ErrorCode.USER_STUDENT_CODE_DUPLICATE, 'Mã sinh viên đã có tài khoản');

const SELECT = {
  id: true, email: true, fullName: true, role: true, studentCode: true, disabledAt: true, createdAt: true,
  major: { select: { code: true, name: true } },
} satisfies Prisma.UserSelect;
type Row = Prisma.UserGetPayload<{ select: typeof SELECT }>;
const toRow = ({ disabledAt, createdAt, ...u }: Row): AdminUserRow => ({ ...u, disabled: disabledAt !== null, createdAt: createdAt.toISOString() });

/** Dữ liệu đã chuẩn hoá, dùng chung cho tạo từng tài khoản và nhập CSV. */
export interface NewUser { email: string; fullName: string; role: 'SV' | 'NV'; studentCode: string | null; majorId: string | null }

@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUTH_ADMIN) private readonly gateway: AuthAdminGateway,
    private readonly links: PasswordLinkService,
  ) {}

  /** AD-01. Tìm không dấu theo tên (unaccent đã bật ở migration extensions), email, mã SV. */
  async list(query: AdminUserQuery): Promise<AdminUserList> {
    const page = Math.max(1, query.page ?? 1);
    const q = query.q?.trim();
    const ids = q
      ? (await this.prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM users WHERE unaccent(lower(full_name)) LIKE unaccent(lower(${`%${q}%`}))
            OR lower(email) LIKE lower(${`%${q}%`}) OR lower(coalesce(student_code, '')) LIKE lower(${`%${q}%`})`).map((r) => r.id)
      : undefined;
    const where: Prisma.UserWhereInput = {
      ...(ids && { id: { in: ids } }),
      ...(query.role && { role: query.role }),
      ...(query.major && { major: { code: query.major } }),
      ...(query.status && { disabledAt: query.status === 'disabled' ? { not: null } : null }),
    };
    const [total, rows] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({ where, select: SELECT, orderBy: [{ role: 'asc' }, { fullName: 'asc' }], skip: (page - 1) * ADMIN_PAGE_SIZE, take: ADMIN_PAGE_SIZE }),
    ]);
    return { items: rows.map(toRow), total, page, pageSize: ADMIN_PAGE_SIZE };
  }

  majors(): Promise<MajorOption[]> {
    return this.prisma.major.findMany({ select: { code: true, name: true }, orderBy: { code: 'asc' } });
  }

  /** Chuẩn hoá và kiểm tra một tài khoản mới; không ghi gì. */
  async normalize(input: CreateUserInput): Promise<NewUser> {
    const email = String(input.email ?? '').trim().toLowerCase();
    const fullName = String(input.fullName ?? '').trim();
    const studentCode = input.studentCode ? String(input.studentCode).trim() : null;
    if (!EMAIL_PATTERN.test(email) || email.length > 200) throw bad('Email không hợp lệ');
    if (!fullName || fullName.length > 120) throw bad('Họ tên phải có từ 1 đến 120 ký tự');
    if (input.role !== 'SV' && input.role !== 'NV') throw bad('Vai trò chỉ được là SV hoặc NV');
    if (input.role === 'SV' && !studentCode) throw bad('Sinh viên phải có mã sinh viên');
    if (input.role === 'NV' && (studentCode || input.majorCode)) throw bad('Nhân viên không có mã sinh viên hay ngành');
    const majorId = await this.majorIdOf(input.majorCode);
    if (await this.prisma.user.findUnique({ where: { email }, select: { id: true } })) throw emailTaken();
    if (studentCode && (await this.prisma.user.findUnique({ where: { studentCode }, select: { id: true } }))) throw codeTaken();
    return { email, fullName, role: input.role, studentCode, majorId };
  }

  /** Tạo trên Supabase Auth rồi tạo hồ sơ cùng id; ghi nhật ký. Không gửi mail. */
  async createProfile(user: NewUser, actorId: string, action = 'USER_CREATED'): Promise<Row> {
    let id: string;
    try {
      id = await this.gateway.createUser(user.email, user.fullName);
    } catch (err) {
      if (err instanceof EmailTakenError) throw emailTaken();
      throw err;
    }
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.user.create({ data: { id, ...user }, select: SELECT });
      await writeAudit(tx, { entityType: 'User', entityId: id, action, actorId, metadata: { role: user.role } });
      return row;
    });
  }

  /** AD-02. */
  async create(input: CreateUserInput, actorId: string): Promise<CreateUserResult> {
    const row = await this.createProfile(await this.normalize(input), actorId);
    return { user: toRow(row), mailSent: await this.trySend(row) };
  }

  /** Gửi link; lỗi thì ghi log (không kèm link) và trả false. */
  async trySend(row: { email: string; fullName: string }): Promise<boolean> {
    try {
      await this.links.send({ email: row.email, fullName: row.fullName });
      return true;
    } catch (err) {
      this.logger.warn(`Không gửi được link đặt mật khẩu cho ${row.email}: ${(err as Error).message}`);
      return false;
    }
  }

  /** AD-04. */
  async update(id: string, input: UpdateUserInput, actorId: string): Promise<AdminUserRow> {
    const current = await this.prisma.user.findUnique({ where: { id }, select: { role: true, studentCode: true } });
    if (!current) throw notFound();
    const data: Prisma.UserUncheckedUpdateInput = {};
    if (input.fullName !== undefined) {
      const fullName = String(input.fullName).trim();
      if (!fullName || fullName.length > 120) throw bad('Họ tên phải có từ 1 đến 120 ký tự');
      data.fullName = fullName;
    }
    if (current.role === 'SV') {
      if (input.studentCode !== undefined) {
        const code = String(input.studentCode ?? '').trim();
        if (!code) throw bad('Sinh viên phải có mã sinh viên');
        const other = await this.prisma.user.findUnique({ where: { studentCode: code }, select: { id: true } });
        if (other && other.id !== id) throw codeTaken();
        data.studentCode = code;
      }
      if (input.majorCode !== undefined) data.majorId = await this.majorIdOf(input.majorCode);
    } else if (input.studentCode || input.majorCode) {
      throw bad('Chỉ sinh viên mới có mã sinh viên và ngành');
    }
    return toRow(
      await this.prisma.$transaction(async (tx) => {
        const row = await tx.user.update({ where: { id }, data, select: SELECT });
        await writeAudit(tx, { entityType: 'User', entityId: id, action: 'USER_UPDATED', actorId, metadata: { fields: Object.keys(data) } });
        return row;
      }),
    );
  }

  /** AD-05: khoá ở Supabase Auth trước, rồi mới ghi hồ sơ. */
  async setDisabled(id: string, disabled: boolean, actorId: string): Promise<AdminUserRow> {
    if (id === actorId && disabled) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.USER_CANNOT_DISABLE_SELF, 'Không thể tự khoá tài khoản của mình');
    }
    if (!(await this.prisma.user.findUnique({ where: { id }, select: { id: true } }))) throw notFound();
    await this.gateway.setBanned(id, disabled);
    return toRow(
      await this.prisma.$transaction(async (tx) => {
        const row = await tx.user.update({ where: { id }, data: { disabledAt: disabled ? new Date() : null }, select: SELECT });
        await writeAudit(tx, { entityType: 'User', entityId: id, action: disabled ? 'USER_DISABLED' : 'USER_ENABLED', actorId });
        return row;
      }),
    );
  }

  /** AD-06. */
  async resendLink(id: string, actorId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { email: true, fullName: true, disabledAt: true } });
    if (!user) throw notFound();
    if (user.disabledAt) throw new AppException(HttpStatus.CONFLICT, ErrorCode.AUTH_ACCOUNT_DISABLED, 'Tài khoản đang bị khoá');
    await this.links.send(user);
    await writeAudit(this.prisma, { entityType: 'User', entityId: id, action: 'PASSWORD_LINK_SENT', actorId });
  }

  private async majorIdOf(code: string | null | undefined): Promise<string | null> {
    if (!code) return null;
    const major = await this.prisma.major.findUnique({ where: { code: String(code).trim() }, select: { id: true } });
    if (!major) throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.MAJOR_NOT_FOUND, `Không có ngành ${code}`);
    return major.id;
  }
}
```

Lưu ý: `writeAudit` nhận `Prisma.TransactionClient`; `PrismaService` dùng được ở `resendLink` vì có cùng `auditLog.createMany`. Nếu TypeScript báo lỗi kiểu, đổi tham số của `writeAudit` thành `Pick<Prisma.TransactionClient, 'auditLog'>`.

- [ ] **Step 4: `admin-users.controller.ts`**

```ts
import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { UserRole, type AdminUserQuery, type CreateUserInput, type UpdateUserInput } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AdminUsersService } from './admin-users.service';

const ROLES = new Set<string>(['SV', 'NV', 'AD']);

@Controller('admin')
@Roles(UserRole.AD)
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get('users')
  list(@Query() q: Record<string, string | undefined>) {
    const query: AdminUserQuery = {
      q: q.q?.slice(0, 100),
      role: q.role && ROLES.has(q.role) ? (q.role as UserRole) : undefined,
      major: q.major || undefined,
      status: q.status === 'active' || q.status === 'disabled' ? q.status : undefined,
      page: Number(q.page) > 0 ? Math.floor(Number(q.page)) : 1,
    };
    return this.users.list(query);
  }

  @Get('majors')
  majors() {
    return this.users.majors();
  }

  @Post('users')
  create(@Body() body: CreateUserInput, @CurrentUser() me: AuthUser) {
    return this.users.create(body ?? ({} as CreateUserInput), me.id);
  }

  @Patch('users/:id')
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: UpdateUserInput, @CurrentUser() me: AuthUser) {
    return this.users.update(id, body ?? {}, me.id);
  }

  @Post('users/:id/disable')
  @HttpCode(HttpStatus.OK)
  disable(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() me: AuthUser) {
    return this.users.setDisabled(id, true, me.id);
  }

  @Post('users/:id/enable')
  @HttpCode(HttpStatus.OK)
  enable(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() me: AuthUser) {
    return this.users.setDisabled(id, false, me.id);
  }

  @Post('users/:id/password-link')
  @HttpCode(HttpStatus.OK)
  async resend(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() me: AuthUser) {
    await this.users.resendLink(id, me.id);
    return { sent: true };
  }
}
```

Đăng ký `AdminUsersController` và `AdminUsersService` trong `admin.module.ts`. Kiểm tra `ParseUUIDPipe` trả 400 theo định dạng lỗi chung (catalog và holds đang dùng hằng `UUID` từ `holds.controller` — dùng như họ nếu `ParseUUIDPipe` không trả đúng định dạng).

- [ ] **Step 5: Chạy cho xanh** — hai lệnh ở Step 2 → PASS.

- [ ] **Step 6: Commit**

```bash
git add apps/api/src/admin apps/api/test packages/shared
git commit -m "feat(admin): list, create, edit and disable user accounts"
```

---

### Task 4: Nhập CSV người dùng (AD-03)

**Files:**
- Create: `apps/api/src/admin/user-import.ts`, `apps/api/src/admin/user-import.spec.ts`
- Modify: `apps/api/src/admin/admin-users.service.ts`, `apps/api/src/admin/admin-users.controller.ts`, `packages/shared/src/admin.ts`
- Test: `apps/api/test/db/admin-users.db-spec.ts` (thêm describe)

**Interfaces:**
- Consumes: `AdminUsersService.normalize` / `createProfile` / `trySend`, `NewUser`.
- Produces (shared):

```ts
export const USER_CSV_HEADER = ['email', 'ho_ten', 'vai_tro', 'ma_sv', 'nganh'] as const;
export const USER_IMPORT_MAX_ROWS = 500;
export interface ImportRow { line: number; email: string; fullName: string; role: string; studentCode: string; majorCode: string; errors: string[] }
export interface ImportPreview { rows: ImportRow[]; valid: number; invalid: number; existing: number }
export type ImportOutcome = 'created' | 'skipped' | 'failed';
export interface ImportResultRow { line: number; email: string; outcome: ImportOutcome; mailSent: boolean; message?: string }
export interface ImportResult { rows: ImportResultRow[]; created: number; skipped: number; failed: number }
```

- `parseUserCsv(text: string): ImportRow[]` (thuần, ném `Error` với câu tiếng Việt khi sai tiêu đề hoặc quá 500 dòng).
- `AdminUsersService.previewImport(csv: string): Promise<ImportPreview>` và `importUsers(csv: string, actorId: string): Promise<ImportResult>`.
- Endpoint: `POST /admin/users/import/preview { csv }`, `POST /admin/users/import { csv }` (giới hạn thân 1 MB như mặc định Nest; 500 dòng nằm trong mức đó).

Quy tắc kiểm tra mỗi dòng (gom mọi lỗi, không dừng ở lỗi đầu): email sai; thiếu họ tên; vai trò không phải `SV`/`NV`; SV thiếu mã SV; NV có mã SV hoặc ngành; mã ngành không có; email trùng trong file; mã SV trùng trong file; mã SV đã thuộc tài khoản khác trong database. **Email đã có trong database không phải lỗi**: dòng đó được đếm vào `existing` và bỏ qua khi nhập, để tải lại cùng file là an toàn.

- [ ] **Step 1: Test parser `user-import.spec.ts`**

```ts
import { parseUserCsv } from './user-import';

const H = 'email,ho_ten,vai_tro,ma_sv,nganh';

it('reads rows with quotes, BOM, CRLF and blank lines; trims and lower-cases emails', () => {
  const rows = parseUserCsv(`﻿${H}\r\n SV.A@dt06.test ,"Nguyễn, Văn A",sv,SE001,SE\r\n\r\nnv.b@dt06.test,Lê B,NV,,\r\n`);
  expect(rows).toEqual([
    { line: 2, email: 'sv.a@dt06.test', fullName: 'Nguyễn, Văn A', role: 'SV', studentCode: 'SE001', majorCode: 'SE', errors: [] },
    { line: 4, email: 'nv.b@dt06.test', fullName: 'Lê B', role: 'NV', studentCode: '', majorCode: '', errors: [] },
  ]);
});

it('collects every problem of a row and duplicates inside the file', () => {
  const rows = parseUserCsv(`${H}\nkhong-email,,AD,,\nx@dt06.test,X,SV,,\nnv@dt06.test,N,NV,NV1,SE\nd@dt06.test,D,SV,S1,\nd@dt06.test,D2,SV,S1,`);
  expect(rows[0].errors).toEqual(['Email không hợp lệ', 'Thiếu họ tên', 'Vai trò chỉ được là SV hoặc NV']);
  expect(rows[1].errors).toEqual(['Sinh viên phải có mã sinh viên']);
  expect(rows[2].errors).toEqual(['Nhân viên không có mã sinh viên hay ngành']);
  expect(rows[4].errors).toEqual(['Email trùng dòng 5', 'Mã sinh viên trùng dòng 5']);
});

it.each([
  ['a wrong header', 'mail,ten\na@dt06.test,A', /tiêu đề/],
  ['a wrong column count', `${H}\na@dt06.test,A,SV`, /dòng 2/],
  ['too many rows', `${H}\n${Array.from({ length: 501 }, (_, i) => `u${i}@dt06.test,U,NV,,`).join('\n')}`, /500/],
  ['an empty file', `${H}\n`, /không có dòng/],
])('rejects %s', (_c, csv, message) => {
  expect(() => parseUserCsv(csv)).toThrow(message);
});
```

Ghi chú: sai số cột là lỗi cả file (ném), không phải lỗi dòng, vì cột lệch làm mọi giá trị sau đó sai nghĩa.

- [ ] **Step 2: Test CSDL (thêm vào `admin-users.db-spec.ts`, cùng `beforeEach`)**

```ts
describe('AD-03 – nhập CSV', () => {
  const H = 'email,ho_ten,vai_tro,ma_sv,nganh';

  it('previews database problems and counts existing emails without blocking', async () => {
    const old = await createStudent(prisma, 'Cũ');
    const preview = await service.previewImport(
      `${H}\n${old.email},Cũ,SV,${old.studentCode},\nmoi@dt06.test,Mới,SV,${old.studentCode},\nx@dt06.test,X,SV,X1,ZZ\nok@dt06.test,Ok,SV,OK1,SE`,
    );
    expect(preview).toMatchObject({ valid: 1, invalid: 2, existing: 1 });
    expect(preview.rows[1].errors).toEqual(['Mã sinh viên đã có tài khoản']);
    expect(preview.rows[2].errors).toEqual(['Không có ngành ZZ']);
    expect(gateway.createUser).not.toHaveBeenCalled();
  });

  it('refuses to import a file with errors', async () => {
    await expect(service.importUsers(`${H}\nx@dt06.test,X,SV,,`, adminId)).rejects.toMatchObject({ response: { code: 'USER_IMPORT_INVALID' } });
    expect(gateway.createUser).not.toHaveBeenCalled();
  });

  it('creates new rows, skips existing ones, reports mail failures, and is safe to run again', async () => {
    const csv = `${H}\na@dt06.test,A,SV,A1,SE\nb@dt06.test,B,NV,,`;
    links.send.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('smtp'));
    const first = await service.importUsers(csv, adminId);
    expect(first).toMatchObject({ created: 2, skipped: 0, failed: 0 });
    expect(first.rows.map((r) => r.mailSent)).toEqual([true, false]);
    const again = await service.importUsers(csv, adminId);
    expect(again).toMatchObject({ created: 0, skipped: 2, failed: 0 });
    expect(await prisma.auditLog.count({ where: { action: 'USER_IMPORTED' } })).toBe(2);
  });

  it('keeps going when Supabase rejects one row and reports it', async () => {
    gateway.createUser.mockImplementationOnce(async () => randomUUID()).mockRejectedValueOnce(new Error('rate limit'));
    const result = await service.importUsers(`${H}\nc@dt06.test,C,NV,,\nd@dt06.test,D,NV,,`, adminId);
    expect(result).toMatchObject({ created: 1, failed: 1 });
    expect(result.rows[1]).toMatchObject({ outcome: 'failed', message: 'Không tạo được tài khoản, hãy tải lại file để thử lại' });
  });
});
```

- [ ] **Step 3: Chạy cho đỏ** — `pnpm --filter @dt06/api test -- user-import` và `test:db -- admin-users` → FAIL.

- [ ] **Step 4: `user-import.ts`**

Tái dùng cách tách CSV của `apps/api/prisma/curriculum/curriculum.ts` (`splitCsvLine`): chuyển hàm đó sang `apps/api/src/common/csv.ts`, export, rồi cho cả `curriculum.ts` và `user-import.ts` import (chạy lại test `curriculum-import` sau khi chuyển).

```ts
import { EMAIL_PATTERN, USER_CSV_HEADER, USER_IMPORT_MAX_ROWS, type ImportRow } from '@dt06/shared';
import { splitCsvLine } from '../common/csv';

export function parseUserCsv(text: string): ImportRow[] {
  const lines = text.replace(/^﻿/, '').split(/\r?\n/);
  if (splitCsvLine(lines[0] ?? '').join(',').toLowerCase() !== USER_CSV_HEADER.join(',')) {
    throw new Error(`Dòng tiêu đề phải là ${USER_CSV_HEADER.join(',')}`);
  }
  const rows: ImportRow[] = [];
  lines.forEach((line, i) => {
    if (i === 0 || !line.trim()) return;
    const cells = splitCsvLine(line);
    if (cells.length !== USER_CSV_HEADER.length) throw new Error(`Dòng ${i + 1}: cần ${USER_CSV_HEADER.length} cột, có ${cells.length}`);
    const [email, fullName, role, studentCode, majorCode] = cells;
    rows.push({ line: i + 1, email: email.toLowerCase(), fullName, role: role.toUpperCase(), studentCode, majorCode, errors: [] });
  });
  if (rows.length === 0) throw new Error('File không có dòng dữ liệu nào');
  if (rows.length > USER_IMPORT_MAX_ROWS) throw new Error(`Mỗi lần nhập tối đa ${USER_IMPORT_MAX_ROWS} dòng`);

  const firstEmail = new Map<string, number>();
  const firstCode = new Map<string, number>();
  for (const r of rows) {
    if (!EMAIL_PATTERN.test(r.email) || r.email.length > 200) r.errors.push('Email không hợp lệ');
    if (!r.fullName) r.errors.push('Thiếu họ tên');
    if (r.role !== 'SV' && r.role !== 'NV') r.errors.push('Vai trò chỉ được là SV hoặc NV');
    if (r.role === 'SV' && !r.studentCode) r.errors.push('Sinh viên phải có mã sinh viên');
    if (r.role === 'NV' && (r.studentCode || r.majorCode)) r.errors.push('Nhân viên không có mã sinh viên hay ngành');
    const e = firstEmail.get(r.email);
    if (e !== undefined) r.errors.push(`Email trùng dòng ${e}`);
    else firstEmail.set(r.email, r.line);
    if (r.studentCode) {
      const c = firstCode.get(r.studentCode);
      if (c !== undefined) r.errors.push(`Mã sinh viên trùng dòng ${c}`);
      else firstCode.set(r.studentCode, r.line);
    }
  }
  return rows;
}
```

- [ ] **Step 5: Service và endpoint**

Thêm vào `AdminUsersService`:

```ts
  /** AD-03 bước 1: kiểm tra với database; không ghi gì. Lỗi định dạng file → 400. */
  async previewImport(csv: string): Promise<ImportPreview> {
    let rows: ImportRow[];
    try {
      rows = parseUserCsv(String(csv ?? ''));
    } catch (err) {
      throw bad((err as Error).message);
    }
    const [users, majors] = await Promise.all([
      this.prisma.user.findMany({
        where: { OR: [{ email: { in: rows.map((r) => r.email) } }, { studentCode: { in: rows.map((r) => r.studentCode).filter(Boolean) } }] },
        select: { email: true, studentCode: true },
      }),
      this.prisma.major.findMany({ select: { code: true } }),
    ]);
    const existingEmails = new Set(users.map((u) => u.email));
    const codeOwner = new Map(users.filter((u) => u.studentCode).map((u) => [u.studentCode!, u.email]));
    const majorCodes = new Set(majors.map((m) => m.code));
    let existing = 0;
    for (const r of rows) {
      if (existingEmails.has(r.email)) {
        existing += 1;
        continue;
      }
      if (r.studentCode && codeOwner.has(r.studentCode)) r.errors.push('Mã sinh viên đã có tài khoản');
      if (r.majorCode && !majorCodes.has(r.majorCode)) r.errors.push(`Không có ngành ${r.majorCode}`);
    }
    const invalid = rows.filter((r) => r.errors.length).length;
    return { rows, valid: rows.length - invalid - existing, invalid, existing };
  }

  /** AD-03 bước 2: chỉ chạy khi file sạch; tạo lần lượt, dòng lỗi Supabase không chặn dòng khác. */
  async importUsers(csv: string, actorId: string): Promise<ImportResult> {
    const preview = await this.previewImport(csv);
    if (preview.invalid > 0) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.USER_IMPORT_INVALID, `File còn ${preview.invalid} dòng lỗi, hãy sửa rồi tải lại`);
    }
    const majorIds = new Map((await this.prisma.major.findMany({ select: { id: true, code: true } })).map((m) => [m.code, m.id]));
    const existing = new Set(
      (await this.prisma.user.findMany({ where: { email: { in: preview.rows.map((r) => r.email) } }, select: { email: true } })).map((u) => u.email),
    );
    const rows: ImportResultRow[] = [];
    for (const r of preview.rows) {
      if (existing.has(r.email)) {
        rows.push({ line: r.line, email: r.email, outcome: 'skipped', mailSent: false, message: 'Email đã có tài khoản' });
        continue;
      }
      try {
        const row = await this.createProfile(
          { email: r.email, fullName: r.fullName, role: r.role as 'SV' | 'NV', studentCode: r.studentCode || null, majorId: r.majorCode ? majorIds.get(r.majorCode)! : null },
          actorId,
          'USER_IMPORTED',
        );
        rows.push({ line: r.line, email: r.email, outcome: 'created', mailSent: await this.trySend(row) });
      } catch (err) {
        this.logger.warn(`Nhập dòng ${r.line} lỗi: ${(err as Error).message}`);
        rows.push({ line: r.line, email: r.email, outcome: 'failed', mailSent: false, message: 'Không tạo được tài khoản, hãy tải lại file để thử lại' });
      }
    }
    const count = (o: ImportOutcome) => rows.filter((r) => r.outcome === o).length;
    return { rows, created: count('created'), skipped: count('skipped'), failed: count('failed') };
  }
```

Lưu ý: nếu `createProfile` tạo xong trên Supabase nhưng ghi hồ sơ lỗi, tài khoản Auth bị mồ côi; lần tải lại sẽ gặp `EmailTakenError` và báo `failed`. Ghi rõ điều này trong README (Admin xoá tay trên Dashboard). Không xử lý tự động trong đợt này.

Controller:

```ts
  @Post('users/import/preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() body: { csv?: string }) {
    return this.users.previewImport(body?.csv ?? '');
  }

  @Post('users/import')
  @HttpCode(HttpStatus.OK)
  import(@Body() body: { csv?: string }, @CurrentUser() me: AuthUser) {
    return this.users.importUsers(body?.csv ?? '', me.id);
  }
```

Đặt hai route này **trước** `@Patch('users/:id')` trong class để không va đường dẫn.

- [ ] **Step 6: Chạy cho xanh** — các lệnh Step 3 và `test:db -- curriculum-import` → PASS.

- [ ] **Step 7: Commit**

```bash
git add apps/api/src apps/api/prisma/curriculum apps/api/test packages/shared
git commit -m "feat(admin): import user accounts from CSV with a preview step"
```

---

### Task 5: Giao diện Admin – danh sách, tạo, sửa, khoá, gửi lại link

**Files:**
- Create: `apps/web/src/layouts/AdminLayout.tsx`, `apps/web/src/pages/admin/UsersPage.tsx`, `apps/web/src/pages/admin/UserFormModal.tsx`, `apps/web/src/pages/admin/admin-pages.css`, `apps/web/src/pages/admin/UsersPage.spec.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/components/AccountMenu.tsx` (nếu có nhánh theo vai trò)

**Interfaces:**
- Consumes: `AdminUserList`, `AdminUserRow`, `CreateUserInput`, `UpdateUserInput`, `CreateUserResult`, `MajorOption`, `USER_ROLE_LABEL`; API của Task 3; `api`, `getErrorMessage` từ `lib/api`; `PageHeader`, `ErrorBanner`, `StatusTag`, `ConfirmSheet` sẵn có.
- Produces: route `/admin` (index = `UsersPage`), `AdminLayout` có `AccountMenu` và chỗ cho nút "Nhập CSV" (Task 6 gắn vào).

- [ ] **Step 1: Test `UsersPage.spec.tsx`** (mock `api` như `CatalogPage.spec.tsx`):

```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import type { AdminUserList } from '@dt06/shared';
import { UsersPage } from './UsersPage';

const { get, post, patch } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('../../lib/api', () => ({ api: { get, post, patch }, getErrorMessage: () => 'lỗi mạng' }));

const list: AdminUserList = {
  items: [
    { id: 'u1', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SV001', major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, disabled: false, createdAt: '2026-12-01T00:00:00Z' },
    { id: 'u2', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null, major: null, disabled: true, createdAt: '2026-12-01T00:00:00Z' },
  ],
  total: 2, page: 1, pageSize: 20,
};

beforeEach(() => {
  vi.clearAllMocks();
  get.mockImplementation((url: string) => Promise.resolve({ data: url === '/admin/majors' ? [{ code: 'SE', name: 'Kỹ thuật phần mềm' }] : list }));
});
const renderPage = () => render(<MemoryRouter><UsersPage /></MemoryRouter>);

it('lists users with role, major and status', async () => {
  renderPage();
  const row = (await screen.findByText('Nguyễn Văn A')).closest('tr')!;
  expect(within(row).getByText('SV001')).toBeInTheDocument();
  expect(within(row).getByText('SE')).toBeInTheDocument();
  expect(within(screen.getByText('Phạm Thủ Thư').closest('tr')!).getByText('Đã khoá')).toBeInTheDocument();
});

it('searches and filters through the API', async () => {
  renderPage();
  await screen.findByText('Nguyễn Văn A');
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm người dùng' }), { target: { value: 'nguyen' } });
  await waitFor(() => expect(get).toHaveBeenLastCalledWith('/admin/users', { params: expect.objectContaining({ q: 'nguyen', page: 1 }) }));
});

it('creates a student and tells the admin the link was sent', async () => {
  post.mockResolvedValue({ data: { user: list.items[0], mailSent: true } });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thêm tài khoản' });
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'moi@dt06.test' } });
  fireEvent.change(within(dialog).getByLabelText('Họ tên'), { target: { value: 'Người Mới' } });
  fireEvent.change(within(dialog).getByLabelText('Mã sinh viên'), { target: { value: 'SE9' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo và gửi link' }));
  await waitFor(() =>
    expect(post).toHaveBeenCalledWith('/admin/users', { email: 'moi@dt06.test', fullName: 'Người Mới', role: 'SV', studentCode: 'SE9', majorCode: null }),
  );
  expect(await screen.findByText('Đã tạo tài khoản và gửi link đặt mật khẩu tới moi@dt06.test')).toBeInTheDocument();
});

it('warns when the account was created but the mail failed', async () => {
  post.mockResolvedValue({ data: { user: list.items[0], mailSent: false } });
  renderPage();
  fireEvent.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }));
  const dialog = await screen.findByRole('dialog', { name: 'Thêm tài khoản' });
  fireEvent.click(within(dialog).getByRole('radio', { name: 'Nhân viên' }));
  fireEvent.change(within(dialog).getByLabelText('Email'), { target: { value: 'nv@dt06.test' } });
  fireEvent.change(within(dialog).getByLabelText('Họ tên'), { target: { value: 'NV' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Tạo và gửi link' }));
  expect(await screen.findByText(/chưa gửi được link/)).toBeInTheDocument();
});

it('disables after confirmation and resends the link', async () => {
  post.mockResolvedValue({ data: { ...list.items[0], disabled: true } });
  renderPage();
  const row = (await screen.findByText('Nguyễn Văn A')).closest('tr')!;
  fireEvent.click(within(row).getByRole('button', { name: 'Khoá Nguyễn Văn A' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Khoá tài khoản' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/users/u1/disable'));
  post.mockResolvedValue({ data: { sent: true } });
  fireEvent.click(within(row).getByRole('button', { name: 'Gửi lại link cho Nguyễn Văn A' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/users/u1/password-link'));
});

it('shows an error with retry when the list fails', async () => {
  get.mockRejectedValueOnce(new Error('x'));
  renderPage();
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được danh sách: lỗi mạng');
});
```

- [ ] **Step 2: Chạy cho đỏ** — `pnpm --filter @dt06/web exec vitest run UsersPage` → FAIL.

- [ ] **Step 3: Cài đặt**

`App.tsx` — thêm import và khối route:

```tsx
      <Route element={<ProtectedRoute role="AD" />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<UsersPage />} />
        </Route>
      </Route>
```

`AdminLayout.tsx` — khung tối giản cùng phong cách `StaffLayout` (thanh đầu có `BrandMark`, chữ "Quản trị tài khoản", `AccountMenu`; thân là `<Outlet />`). Không có thanh bên vì chỉ một trang.

```tsx
import { Layout } from 'antd';
import { Outlet } from 'react-router-dom';
import { AccountMenu } from '../components/AccountMenu';
import { BrandMark } from '../components/BrandMark';
import './layouts.css';

/** Khu Quản trị viên (AD-01…AD-06): một trang quản lý tài khoản. */
export function AdminLayout() {
  return (
    <Layout className="admin-shell">
      <Layout.Header className="admin-shell__header">
        <BrandMark />
        <span className="admin-shell__title">Quản trị tài khoản</span>
        <AccountMenu />
      </Layout.Header>
      <Layout.Content className="admin-shell__content">
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
```

Kiểm tra `BrandMark` và `AccountMenu` nhận prop gì (đọc `StaffLayout.tsx`) và truyền giống hệt. Thêm CSS `.admin-shell*` vào `layouts.css` dùng token màu có sẵn (`theme/tokens`), không màu cứng.

`UsersPage.tsx` — các phần:
- `PageHeader title="Tài khoản" description="Tạo tài khoản cho sinh viên, nhân viên. Người dùng tự đặt mật khẩu qua link gửi email."`
- Thanh lọc: `Input.Search` (`role="searchbox"`, `aria-label="Tìm người dùng"`, gọi lại API sau 300 ms), `Select` vai trò (Tất cả / Sinh viên / Nhân viên / Quản trị viên), `Select` ngành (từ `GET /admin/majors`), `Select` trạng thái (Tất cả / Đang hoạt động / Đã khoá). Đổi bộ lọc thì về trang 1.
- Nút `Thêm tài khoản` (mở `UserFormModal` chế độ tạo) và vùng `extraActions` để Task 6 gắn nút "Nhập CSV".
- `Table` antd, `rowKey="id"`, phân trang server (`pagination={{ current: page, pageSize, total }}`), cột: Họ tên, Email, Vai trò (`USER_ROLE_LABEL`), Mã SV (`num`), Ngành (mã, `title` = tên ngành), Trạng thái (`StatusTag kind="success"` "Đang hoạt động" / `kind="error"` "Đã khoá"), Thao tác.
- Cột Thao tác (ẩn với dòng AD): nút Sửa (`aria-label="Sửa {tên}"`), Khoá / Mở khoá (`aria-label="Khoá {tên}"` / `"Mở khoá {tên}"`, Khoá phải qua `ConfirmSheet` với nút xác nhận "Khoá tài khoản" và câu "Người này sẽ không đăng nhập được cho đến khi được mở khoá."), Gửi lại link (`aria-label="Gửi lại link cho {tên}"`, tắt khi đã khoá).
- Thông báo kết quả bằng `message` của antd: tạo thành công "Đã tạo tài khoản và gửi link đặt mật khẩu tới {email}"; `mailSent=false` → `message.warning("Đã tạo tài khoản {email} nhưng chưa gửi được link. Bấm Gửi lại link sau.")`; gửi lại link → "Đã gửi link tới {email}". Lỗi API → `message.error(getErrorMessage(err))`.
- Lỗi tải danh sách → `ErrorBanner message="Không tải được danh sách: {lỗi}" onRetry`.
- Sau mỗi thao tác: thay dòng trong bảng bằng dữ liệu trả về (không tải lại cả trang).

`UserFormModal.tsx` — `Modal` antd, `title` "Thêm tài khoản" hoặc "Sửa tài khoản" (đặt `aria-labelledby` để `getByRole('dialog', { name })` chạy):
- Chế độ tạo: `Radio.Group` vai trò ("Sinh viên" mặc định, "Nhân viên"), Email, Họ tên, (SV) Mã sinh viên bắt buộc, (SV) Ngành tuỳ chọn (`Select` có "Chưa gán ngành"). Nút "Tạo và gửi link".
- Chế độ sửa: không cho đổi email và vai trò (hiện chữ, không ô nhập), sửa Họ tên, (SV) Mã SV, Ngành. Nút "Lưu".
- Gửi body đúng `CreateUserInput` / `UpdateUserInput`; ngành rỗng gửi `null`.
- Lỗi từ API hiện ngay trong modal (`Alert type="error"`), không đóng modal.

- [ ] **Step 4: Chạy cho xanh** — `vitest run UsersPage` → PASS; `pnpm --filter @dt06/web exec tsc --noEmit` sạch.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src
git commit -m "feat(web): add the admin area to manage user accounts"
```

---

### Task 6: Giao diện nhập CSV

**Files:**
- Create: `apps/web/src/pages/admin/ImportUsersModal.tsx`, `apps/web/src/pages/admin/ImportUsersModal.spec.tsx`
- Modify: `apps/web/src/pages/admin/UsersPage.tsx` (nút "Nhập CSV", tải lại danh sách khi nhập xong)

**Interfaces:**
- Consumes: `ImportPreview`, `ImportResult`, `USER_CSV_HEADER`, `USER_IMPORT_MAX_ROWS`; `POST /admin/users/import/preview`, `POST /admin/users/import`.
- Produces: `<ImportUsersModal open onClose onImported />`.

- [ ] **Step 1: Test**

```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { vi } from 'vitest';
import { ImportUsersModal } from './ImportUsersModal';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('../../lib/api', () => ({ api: { post }, getErrorMessage: (e: Error) => e.message }));

const csv = 'email,ho_ten,vai_tro,ma_sv,nganh\na@dt06.test,A,SV,A1,SE\nb@dt06.test,,SV,,';
const file = () => new File([csv], 'sv.csv', { type: 'text/csv' });
const pick = () => fireEvent.change(screen.getByLabelText('Chọn file CSV'), { target: { files: [file()] } });

beforeEach(() => vi.clearAllMocks());

it('previews row errors and blocks the import', async () => {
  post.mockResolvedValueOnce({
    data: {
      rows: [
        { line: 2, email: 'a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'A1', majorCode: 'SE', errors: [] },
        { line: 3, email: 'b@dt06.test', fullName: '', role: 'SV', studentCode: '', majorCode: '', errors: ['Thiếu họ tên', 'Sinh viên phải có mã sinh viên'] },
      ],
      valid: 1, invalid: 1, existing: 0,
    },
  });
  render(<ImportUsersModal open onClose={vi.fn()} onImported={vi.fn()} />);
  pick();
  await waitFor(() => expect(post).toHaveBeenCalledWith('/admin/users/import/preview', { csv }));
  expect(await screen.findByText('Thiếu họ tên; Sinh viên phải có mã sinh viên')).toBeInTheDocument();
  expect(screen.getByText('1 dòng hợp lệ · 1 dòng lỗi · 0 email đã có')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Nhập 1 tài khoản/ })).toBeDisabled();
});

it('imports a clean file and shows the per-row result', async () => {
  post
    .mockResolvedValueOnce({ data: { rows: [{ line: 2, email: 'a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'A1', majorCode: 'SE', errors: [] }], valid: 1, invalid: 0, existing: 0 } })
    .mockResolvedValueOnce({ data: { rows: [{ line: 2, email: 'a@dt06.test', outcome: 'created', mailSent: false }], created: 1, skipped: 0, failed: 0 } });
  const onImported = vi.fn();
  render(<ImportUsersModal open onClose={vi.fn()} onImported={onImported} />);
  pick();
  fireEvent.click(await screen.findByRole('button', { name: 'Nhập 1 tài khoản' }));
  await waitFor(() => expect(post).toHaveBeenLastCalledWith('/admin/users/import', { csv }));
  expect(await screen.findByText('Đã tạo 1 · bỏ qua 0 · lỗi 0')).toBeInTheDocument();
  expect(within(screen.getByText('a@dt06.test').closest('tr')!).getByText('Chưa gửi được link')).toBeInTheDocument();
  expect(onImported).toHaveBeenCalled();
});

it('shows a file-level error from the API', async () => {
  post.mockRejectedValueOnce(new Error('Dòng tiêu đề phải là email,ho_ten,vai_tro,ma_sv,nganh'));
  render(<ImportUsersModal open onClose={vi.fn()} onImported={vi.fn()} />);
  pick();
  expect(await screen.findByRole('alert')).toHaveTextContent('Dòng tiêu đề phải là');
});
```

- [ ] **Step 2: Chạy cho đỏ** — `vitest run ImportUsersModal` → FAIL.

- [ ] **Step 3: Cài đặt `ImportUsersModal.tsx`**

- `Modal` tiêu đề "Nhập tài khoản từ CSV", rộng 880px, `destroyOnHidden` để mở lại là sạch.
- Hướng dẫn: "Cột theo đúng thứ tự: `email,ho_ten,vai_tro,ma_sv,nganh`. Vai trò SV hoặc NV. Tối đa 500 dòng. Email đã có tài khoản sẽ được bỏ qua." Kèm link "Tải file mẫu" tạo bằng `Blob` (`USER_CSV_HEADER` + một dòng ví dụ `sv.moi@dt06.test,Nguyễn Văn Mới,SV,SE190001,SE`).
- `<input type="file" accept=".csv,text/csv" aria-label="Chọn file CSV">` (ô ẩn, nút antd bấm mở). Đọc bằng `await file.text()`; file > 1 MB thì báo "File quá lớn (tối đa 1 MB)" không gửi.
- Bước xem trước: gọi preview; bảng cột Dòng, Email, Họ tên, Vai trò, Mã SV, Ngành, Lỗi (nối bằng "; ", tô `color.error`); dòng email đã có ghi "Đã có, sẽ bỏ qua". Tóm tắt `"{valid} dòng hợp lệ · {invalid} dòng lỗi · {existing} email đã có"`.
- Nút `Nhập {valid} tài khoản` chỉ bật khi `invalid === 0 && valid > 0`; đang nhập thì `loading` và không đóng được modal.
- Bước kết quả: `"Đã tạo {created} · bỏ qua {skipped} · lỗi {failed}"`; bảng Dòng, Email, Kết quả ("Đã tạo" / "Bỏ qua" / "Lỗi" bằng `StatusTag`), Email ("Đã gửi link" / "Chưa gửi được link"), Ghi chú. Gọi `onImported()`.
- Lỗi API (cả lỗi file) → `ErrorBanner` / `Alert role="alert"` trong modal.

`UsersPage.tsx`: thêm nút "Nhập CSV" cạnh "Thêm tài khoản"; `onImported` tải lại trang 1.

- [ ] **Step 4: Chạy cho xanh** — `vitest run ImportUsersModal UsersPage` → PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/pages/admin
git commit -m "feat(web): import user accounts from a CSV file in the admin area"
```

---

### Task 7: Quên mật khẩu và đặt mật khẩu (TK-01, TK-02)

**Files:**
- Create: `apps/web/src/pages/ForgotPasswordForm.tsx`, `apps/web/src/pages/SetPasswordPage.tsx`, `apps/web/src/pages/SetPasswordPage.spec.tsx`
- Modify: `apps/web/src/pages/LoginPage.tsx:18,90-92`, `apps/web/src/pages/LoginPage.spec.tsx`, `apps/web/src/App.tsx`, `apps/web/src/auth/AuthProvider.tsx`, `apps/web/src/auth/auth-context.ts`

**Interfaces:**
- Consumes: `POST /auth/password-link`, `PASSWORD_LINK_SENT_MESSAGE`, `PASSWORD_MIN_LENGTH`, `EMAIL_PATTERN`; `supabase` từ `lib/supabase`.
- Produces: route công khai `/set-password`; `AuthContextValue.recovering: boolean` (true sau sự kiện `PASSWORD_RECOVERY`).

Cách link hoạt động: link Supabase `/verify` chuyển về `/set-password#access_token=…&type=recovery`. `supabase-js` (mặc định `detectSessionInUrl: true`, luồng implicit) đọc hash, lưu phiên và phát `PASSWORD_RECOVERY`. Link sai / hết hạn thì hash có `error_code=otp_expired`.

- [ ] **Step 1: Test**

`LoginPage.spec.tsx` thêm (mock `api.post` như các spec khác):

```tsx
it('sends a password link from the login page and always shows the same answer', async () => {
  post.mockResolvedValue({ data: { message: 'Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.' } });
  renderLogin();
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
  fireEvent.change(screen.getByLabelText('Email nhận link'), { target: { value: 'sv.a@dt06.test' } });
  fireEvent.click(screen.getByRole('button', { name: 'Gửi link' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/auth/password-link', { email: 'sv.a@dt06.test' }));
  expect(await screen.findByText('Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.')).toBeInTheDocument();
});
```

`SetPasswordPage.spec.tsx`:

```tsx
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { SetPasswordPage } from './SetPasswordPage';

const { updateUser, auth } = vi.hoisted(() => ({ updateUser: vi.fn(), auth: { recovering: true, status: 'authenticated', profile: { role: 'SV' } } }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { updateUser } }, SUPABASE_NOT_CONFIGURED: 'x' }));
vi.mock('../auth/auth-context', () => ({ useAuth: () => auth }));

const renderAt = (url = '/set-password') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/set-password" element={<SetPasswordPage />} />
        <Route path="/student" element={<p>Trang SV</p>} />
        <Route path="/login" element={<p>Trang đăng nhập</p>} />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  auth.recovering = true;
});

it('sets a new password and goes home', async () => {
  updateUser.mockResolvedValue({ error: null });
  renderAt();
  fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'matkhau123' } });
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'matkhau123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
  await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: 'matkhau123' }));
  expect(await screen.findByText('Trang SV')).toBeInTheDocument();
});

it('checks length and that both passwords match', async () => {
  renderAt();
  fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'ngan' } });
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'khac' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
  expect(await screen.findByText('Mật khẩu tối thiểu 8 ký tự')).toBeInTheDocument();
  expect(await screen.findByText('Hai mật khẩu chưa khớp')).toBeInTheDocument();
  expect(updateUser).not.toHaveBeenCalled();
});

it('explains an expired link and points to "Quên mật khẩu?"', async () => {
  auth.recovering = false;
  renderAt('/set-password#error=access_denied&error_code=otp_expired');
  expect(await screen.findByText('Link đã hết hạn hoặc đã được dùng')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Về trang đăng nhập để nhận link mới' })).toHaveAttribute('href', '/login');
});
```

- [ ] **Step 2: Chạy cho đỏ** — `vitest run SetPasswordPage LoginPage` → FAIL.

- [ ] **Step 3: Cài đặt**

`auth-context.ts`: thêm `recovering: boolean` vào `AuthContextValue`.
`AuthProvider.tsx`: thêm `const [recovering, setRecovering] = useState(false);`; trong `onAuthStateChange`:

```ts
      if (event === 'PASSWORD_RECOVERY') {
        setRecovering(true);
        loadProfile().catch(() => undefined);
      }
```

đưa `recovering` vào `value`. (Nếu hồ sơ bị khoá, `/auth/me` trả 403, `loadProfile` đặt `anonymous` — trang đặt mật khẩu sẽ báo link không dùng được.)

`SetPasswordPage.tsx`:
- Đọc `window.location.hash` (qua `useLocation().hash`) — có `error_code` → hiện "Link đã hết hạn hoặc đã được dùng" và `Link to="/login"` "Về trang đăng nhập để nhận link mới".
- Chưa `recovering` và chưa lỗi → `FullPageSpin` tối đa 5 giây, quá hạn hiện cùng thông báo hết hạn.
- Form antd (cùng khung với trang đăng nhập, dùng `login.css`): "Mật khẩu mới", "Nhập lại mật khẩu" (`Input.Password`, `autoComplete="new-password"`); luật: `min: PASSWORD_MIN_LENGTH` → "Mật khẩu tối thiểu 8 ký tự", khớp nhau → "Hai mật khẩu chưa khớp".
- Gửi: `supabase.auth.updateUser({ password })`; lỗi `same_password` → "Mật khẩu mới phải khác mật khẩu cũ", lỗi khác → "Không lưu được mật khẩu, vui lòng thử lại". Thành công: `message.success('Đã lưu mật khẩu mới')`, `navigate(homePathFor(profile.role), { replace: true })` (không có profile thì `/login`).
- Không bao giờ ghi mật khẩu vào log hay state ngoài form.

`ForgotPasswordForm.tsx`: form một ô "Email nhận link" (luật `EMAIL_PATTERN`), nút "Gửi link", gọi `api.post('/auth/password-link', { email })`, hiện `PASSWORD_LINK_SENT_MESSAGE` bằng `Alert type="success"`; lỗi mạng hiện `Alert type="error"`. Nút "Quay lại đăng nhập".

`LoginPage.tsx`: sửa chú thích dòng 18 thành "Đăng nhập bằng tài khoản thư viện cấp (không tự đăng ký); quên mật khẩu thì nhận link qua email." Thay đoạn dòng 90-92 bằng nút liên kết `Quên mật khẩu?` (`type="link"`) bật `ForgotPasswordForm` thay chỗ form đăng nhập, và câu "Tài khoản do thư viện cấp."

`App.tsx`: `<Route path="/set-password" element={<SetPasswordPage />} />` cạnh `/login`.

- [ ] **Step 4: Chạy cho xanh** — `vitest run SetPasswordPage LoginPage` → PASS; cả bộ web `pnpm --filter @dt06/web test` → PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src
git commit -m "feat(web): add forgot-password and set-password pages"
```

---

### Task 8: Tài liệu, kiểm tra toàn bộ, thử thật trên máy, gộp

**Files:**
- Modify: `docs/srs.md` (mục 3, dòng 62, thêm AD-01…AD-06, TK-01, TK-02), `README.md`, `docs/superpowers/specs/2026-12-04-admin-users-design.md` (không đổi nội dung, chỉ để commit cùng)

- [ ] **Step 1: SRS**

Bảng mục 3 thêm dòng: `| Quản trị viên (AD) | Tạo, nhập CSV, sửa, khoá / mở khoá tài khoản SV và NV; gửi link đặt mật khẩu. |`
Thay dòng 62 bằng: "Không có tự đăng ký. Quản trị viên tạo tài khoản (từng người hoặc nhập CSV); người dùng tự đặt mật khẩu qua link gửi email và dùng "Quên mật khẩu" khi cần. Đăng nhập bằng email và mật khẩu."
Thêm mục chức năng AD-01…AD-06, TK-01, TK-02 theo đúng bảng trong thiết kế, mỗi mục có tiêu chí chấp nhận lấy từ các test ở Task 2–7.

- [ ] **Step 2: README**

Thêm: tài khoản mẫu `admin@dt06.test`; biến `WEB_URL`; việc phải làm trên Supabase Dashboard (Redirect URLs); thư đi Mailpit cho đến khi có SMTP thật; mẫu CSV; ghi chú tài khoản Auth mồ côi khi nhập lỗi giữa chừng.

- [ ] **Step 3: Kiểm tra toàn bộ**

Run: `pnpm lint`, `pnpm test`, `pnpm --filter @dt06/api test:db`, `pnpm build` → tất cả xanh.

- [ ] **Step 4: Thử thật trên máy (không đụng Supabase thật)**

Database: tạo `dt06_admin_demo` trong container `dt06-testdb`, `prisma migrate deploy`, seed tài khoản bằng SQL (không qua Supabase Auth). Supabase Auth: cần một dự án Auth để thử luồng link — dùng dự án Supabase cục bộ đang chạy trong Docker (`supabase_*_mini-win`) **chỉ khi người phụ trách đồng ý**; nếu không, chỉ thử giao diện Admin với `AUTH_ADMIN` là bản giả và kiểm tra thư trong Mailpit.
Kịch bản: đăng nhập Admin → tạo SV → thấy thư trong Mailpit (http://localhost:8025) → mở link → đặt mật khẩu → đăng nhập SV; khoá SV → SV bị đá ra với "Tài khoản đã bị khoá"; nhập CSV 3 dòng có 1 dòng lỗi → không cho nhập → sửa file → nhập → tải lại cùng file → 3 dòng bỏ qua; "Quên mật khẩu?" với email không tồn tại → cùng câu trả lời, không có thư. Kiểm tra màn hình 375px và 1280px.

- [ ] **Step 5: Commit tài liệu, gộp, push**

```bash
git add docs README.md
git commit -m "docs: describe the admin actor and password links"
git fetch origin
git checkout --detach origin/dev
git merge --no-ff feature/admin-users -m "Merge branch 'feature/admin-users' into dev"
git log -5 --format=full
git push origin HEAD:dev
git branch -d feature/admin-users
```

Chỉ push khi người phụ trách đồng ý: code mới cần migration `20261205000000_admin_role` trên Supabase thật (`users.disabled_at` được đọc ở mọi request), nên thứ tự đúng là migrate trước rồi mới push / chạy code mới.

- [ ] **Step 6: Bàn giao cho người phụ trách (không tự làm)**

1. Đồng ý chạy `pnpm db:migrate` trên Supabase thật, rồi seed để tạo `admin@dt06.test`.
2. Thêm `${WEB_URL}/set-password` vào Supabase → Authentication → URL Configuration → Redirect URLs.
3. (Tuỳ chọn) cung cấp SMTP thật để thư đến hộp thư thật.
4. Báo nhóm: actor mới trong SRS, `git pull` + `pnpm install` sau khi gộp.
