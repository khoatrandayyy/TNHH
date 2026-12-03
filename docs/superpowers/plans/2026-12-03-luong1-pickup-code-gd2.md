# Luồng 1: Mã nhận sách (GĐ1) + Dữ liệu nền + Gợi ý trước kỳ (#24 → #26) Implementation Plan

**Thứ tự:** Phần 0 (mã nhận sách, sửa luồng bàn giao GĐ1) → Phần A (#24) → Phần B (#26). Mỗi phần một nhánh, merge xong mới sang phần sau.

**Goal (Phần 0):** Mỗi lượt *Được giữ* có mã nhận 4 số kèm mã vạch; NV quét / gõ mã ở màn Bàn giao, xem thẻ rồi nhấn Enter để bàn giao, để không còn chuyện đưa sách mà quên bấm. Spec: `docs/superpowers/specs/2026-12-03-pickup-code-design.md` (đã duyệt).

**Goal (Phần A–B):** Thêm lược đồ và dữ liệu mẫu cho Thư viện thông minh (môn học, tiên quyết, lộ trình – bảng điểm, liên kết môn – học liệu, link bản mềm, đếm lượt hỏi chatbot), rồi dựng khối "Chuẩn bị cho kỳ tới" trên trang chủ SV theo BR-15.

**Architecture:** Một migration Prisma chỉ *thêm* bảng/cột (không sửa bảng GĐ1), bật RLS như các bảng cũ. Dữ liệu GĐ2 nạp bằng hàm `seedSmartLibrary(prisma)` trong file riêng `prisma/seed-gd2.ts` (idempotent, test được trên CSDL Docker). Gợi ý là module NestJS mới `recommendations` tính theo luật (không AI), dùng lại `RequestsService.titleStates` để loại đầu sách SV đang chờ / đang giữ / đang mượn. Giao diện là component `NextTermBlock` cắm vào trang `/student` qua slot `intro` của `SearchPage`.

**Tech Stack:** NestJS 11, Prisma 6.19 (PostgreSQL), Jest (projects unit / e2e / db), React 19 + Vite + antd 5, Vitest + Testing Library.

**Spec:** Phần 0: `docs/superpowers/specs/2026-12-03-pickup-code-design.md` + SRS MVP (`docs/srs.md`: BR-05, BR-10, NV-02, SV-03, SV-04). Phần A–B: `srs-tong-hop.md` v1.0 (không nằm trong repo, chủ dự án giữ) (§1.4 thuật ngữ, §2.2 E1–E2, §5 mô hình dữ liệu, §6.2 BR-14/BR-15, §7.4 TM-02, §10 bước 7). Issue: #24, #26. Kế hoạch tổng GĐ2: `docs/superpowers/plans/2026-12-03-dt06-smart-library-gd2.md`.

## Hướng dẫn cho người thực thi (đọc trước khi làm)

**Môi trường**
- Repo: monorepo pnpm (Windows). Mọi lệnh trong plan viết cho Bash (Git Bash); chạy từ gốc repo trừ khi bước ghi `cd`.
- Bật Docker Desktop, rồi bật CSDL test **một lần** trước mọi lệnh `test:db` hay `prisma migrate diff`: `docker compose --profile test up -d testdb` (Postgres ở `localhost:54329`, không bao giờ trỏ tới Supabase).
- **API đọc `@dt06/shared` từ `packages/shared/dist`** (web thì đọc thẳng `src`). Sau mỗi lần sửa file trong `packages/shared/src`, chạy `pnpm --filter @dt06/shared build` trước khi chạy test / build API, nếu không API sẽ báo thiếu kiểu hoặc hằng mới.
- Sau khi sửa `schema.prisma`: `pnpm --filter @dt06/api exec prisma generate`.
- Test: `pnpm --filter @dt06/api test` (unit + e2e, mock), `pnpm --filter @dt06/api test:db -- <tên file>` (CSDL thật), `pnpm --filter @dt06/web test -- <tên file>` (Vitest). Toàn bộ: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`.

**Dừng lại và hỏi chủ dự án trước khi:**
- chạy bất kỳ lệnh nào ghi vào Supabase thật: `pnpm db:migrate`, `pnpm db:seed`, `pnpm db:sync:backup`, `pnpm db:migrate:dev`;
- đăng / sửa gì trên GitHub ngoài `git push` nhánh và `dev` theo quy trình: bình luận, đóng hay tạo issue, PR;
- cần giá trị trong `.env` / khóa API mà chưa có. Không in nội dung `.env` ra màn hình hay vào log;
- kiểm tra giao diện cần đăng nhập: **không tự gõ mật khẩu tài khoản mẫu**, nhờ chủ dự án đăng nhập;
- một bước làm theo plan mà sau 2 lần sửa vẫn đỏ, hoặc plan mâu thuẫn với code: dừng, báo lỗi kèm output, không tự đổi luật nghiệp vụ.

**Cách chạy plan:** làm tuần tự Task 0.1 → 0.5 → 1 → 7, tick checkbox từng bước. Dừng ở cuối mỗi Phần (0.5, 3, 7) để chủ dự án xem trước khi merge / áp DB.

**Không commit** `docs/design/redesign-plan.md` và `docs/design/stitch/` (việc khác, đang chờ). Luôn `git add` đúng đường dẫn plan ghi, không `git add -A`.

**Khi code thật khác plan một chút** (tên biến trong test, thứ tự import, tên hàm render trong spec): theo code thật, giữ nguyên ý của bước. Không sửa kỳ vọng nghiệp vụ của test GĐ1 cũ, chỉ được thêm trường / đổi nhãn như plan ghi.

## Global Constraints

- Không đổi bất kỳ luật nào của MVP GĐ1 (BR-01..BR-13); mọi test GĐ1 phải xanh như cũ (test nào phải sửa chỉ được sửa vì đổi nhãn / thêm trường, không đổi kỳ vọng nghiệp vụ).
- Phần 0: giữ nguyên hạn giữ và BR-10; mã nhận chỉ để nhận diện ở quầy. Mã của lượt đã kết thúc (Đã nhận / Đã hủy / Quá hạn nhận) phải bị xóa và không bao giờ bàn giao được. Không làm "Bàn giao bù". Email chỉ ghi số mã, không hình mã vạch.
- Migration chỉ thêm: không ALTER/DROP cột GĐ1, ngoại trừ thêm cột nullable `titles.soft_copy_url`.
- Mọi bảng mới bật `ROW LEVEL SECURITY`, không policy (giống `20261202000200_rls_search`).
- Bản mềm chỉ là link ngoài `http(s)://`; hệ thống không lưu nội dung (BR-14, E1).
- Gợi ý trước kỳ theo luật, không AI (E2). Ngưỡng ôn mặc định **6.5**, cấu hình được qua `system_configs` (BR-15).
- Bỏ học liệu SV đang mượn / đang chờ / đang được giữ (BR-15, BR-09).
- Lượt hỏi chatbot chỉ lưu số đếm theo ngày, không lưu nội dung (§5).
- Giao diện và thông điệp tiếng Việt; giờ `Asia/Ho_Chi_Minh` (NFR-05).
- Git: mỗi tính năng một nhánh `feature/<mã>` tách từ `dev`; Conventional Commits tiếng Anh; không commit thẳng `dev`/`main`; không force push; trước push chạy `git log -5 --format=full`.
- Commit chỉ mang tác giả git của máy; không thêm dòng đồng tác giả hay ghi công khác trong commit, PR, comment, tài liệu.
- Không đụng việc của đồng nghiệp: nút "Đọc bản mềm" (#25), bản đồ (#27), chatbot (#28), nhãn NV (#29). Luồng 1 chỉ tạo dữ liệu nền cho họ.

## Quyết định đã chốt trong plan (đổi được trước khi làm)

| # | Quyết định | Lý do |
|---|---|---|
| Q1 | Enum theo quy ước code hiện có (PascalCase tiếng Việt như `SanSang`, `DangCho`): `CourseProgressStatus { DaHoc, DangHoc, KyToi, SauNay }`, `MaterialKind { GiaoTrinhChinh, ThamKhao }` | Kế hoạch tổng ghi `DA_HOC`, `CHINH`, nhưng toàn bộ enum GĐ1 dùng PascalCase. Ghi rõ trong PR để @ethan2204 / @khoatrandayyy dùng đúng tên. |
| Q2 | Thêm SV mẫu **D** (`sv.d@dt06.test`, `SV004`, "Phạm Thị D") đúng kịch bản §10 bước 7; SV **B** có môn Đang học "Giải tích 1" (phục vụ TM-05 khi B chờ GT1 ở demo Phần 1); SV **A**, **C** không có lộ trình (trạng thái rỗng) | Không làm lệch demo GĐ1 của A/B/C. |
| Q3 | Thêm 1 đầu sách **0 bản** có link bản mềm (`BTGT2` "Bài tập Giải tích 2") | Demo TM-01 cần một giáo trình hết bản cứng mà không phải tạo lượt mượn giả. |
| Q4 | Không làm `CurriculumService.getStudentGraphData` | Thuộc bản đồ (#27, @ethan2204). Luồng 1 chỉ giao bảng + dữ liệu. |
| Q5 | Khối gợi ý chỉ hiện chữ "Có bản mềm", **không** làm nút mở link | Nút "Đọc bản mềm" là phạm vi #25. |

## Bản đồ file

| File | Việc |
|---|---|
| **Phần 0** | |
| `apps/api/prisma/schema.prisma`, `migrations/20261203000000_pickup_code/` | Cột `borrow_requests.pickup_code` (unique, nullable); đổi hạn giữ demo 2 → 5 phút trong DB |
| `packages/shared/src/config.ts`, `pickup-code.ts`, `api.ts`, `index.ts` | `demoHoldDurationMinutes` = 5; `isPickupCode`; `MyRequest.pickupCode`; `HandoverLookup.matchedBy` |
| `apps/api/src/holds/pickup-code.ts` | `newPickupCode(tx)` sinh mã chưa dùng |
| `apps/api/src/holds/hold-ready-notice.ts` | Nội dung thông báo đến lượt (dùng chung, có số mã) |
| `apps/api/src/holds/holds.service.ts`, `release-copy.ts` | Sinh mã khi chuyển sang Được giữ |
| `hold-expiry.service.ts`, `loans.service.ts`, `requests.service.ts` | Xóa mã khi lượt giữ kết thúc; tra bàn giao theo mã; gửi thông báo có mã |
| `apps/api/src/loans/loans.controller.ts` | Nhận `via: "pickupCode"` khi bàn giao |
| `apps/web/src/components/PickupCode.tsx` | Số mã + mã vạch Code 128 (`jsbarcode`) |
| `MyRequestsPage.tsx`, `NotificationsPage.tsx`, `HandoverPage.tsx` | Hiện mã; NV quét mã → thẻ → Enter |
| Test Phần 0 | `test/db/pickup-code.db-spec.ts`, `PickupCode.spec.tsx`, cập nhật `MyRequestsPage.spec.tsx`, `NotificationsPage.spec.tsx`, `HandoverPage.spec.tsx` |
| **Phần A–B** | |
| `apps/api/prisma/schema.prisma` | +2 enum, +5 model, +`Title.softCopyUrl`, quan hệ ngược ở `User`, `Title` |
| `apps/api/prisma/migrations/20261203000100_smart_library_gd2/migration.sql` | Sinh bằng `prisma migrate diff` + RLS |
| `apps/api/prisma/seed-gd2.ts` | Dữ liệu mẫu GĐ2 + `seedSmartLibrary(prisma)` |
| `apps/api/prisma/seed.ts` | Thêm SV D; gọi `seedSmartLibrary` |
| `apps/api/tsconfig.json`, `apps/api/package.json` | Đưa `prisma/seed-gd2.ts` vào typecheck và lint |
| `apps/api/test/db/db-helpers.ts` | `resetDb` xóa cả bảng GĐ2 |
| `packages/shared/src/config.ts` | Khóa `reviewScoreThreshold` = 6.5 |
| `packages/shared/src/smart-library.ts`, `index.ts` | Kiểu dùng chung GĐ2 |
| `apps/api/src/system-config/system-config.service.ts` | `reviewScoreThreshold()` |
| `apps/api/src/recommendations/*` | Module, service (BR-15), controller `GET /recommendations/next-term` |
| `apps/api/src/app.module.ts` | Đăng ký `RecommendationsModule` |
| `apps/web/src/components/student/NextTermBlock.tsx` | Khối "Chuẩn bị cho kỳ tới" |
| `apps/web/src/pages/student/SearchPage.tsx` | Slot `intro` (hiện khi chưa gõ từ khóa) |
| `apps/web/src/pages/student/StudentSearchPage.tsx` | Truyền `NextTermBlock` vào `intro` |
| Test | `test/db/smart-library-schema.db-spec.ts`, `test/db/seed-gd2.db-spec.ts`, `test/db/recommendations.db-spec.ts`, `test/recommendations.e2e-spec.ts`, `NextTermBlock.spec.tsx`, cập nhật `StudentSearchPage.spec.tsx` |

---

## Phần 0: Mã nhận sách trên nhánh `feature/pickup-code`

Bối cảnh cho người làm: lượt giữ chuyển sang *Được giữ* ở đúng 2 chỗ: `HoldsService.assign` (NV-01 chọn bản) và `releaseCopy` (hệ thống tự giữ cho người đầu hàng khi trả / hết hạn / hủy). Lượt giữ kết thúc ở 3 chỗ: `LoansService.handover` (Đã nhận), `RequestsService.cancel` (Đã hủy), `HoldExpiryService.expireOne` (Quá hạn nhận); cả 3 đã đặt `activeKey: null`, mã nhận xóa cùng chỗ đó. Thông báo đến lượt hiện được soạn ở 2 nơi (`RequestsService.notifyHeld`, `HoldExpiryService.notifyAfterCommit`); Phần 0 gom về một hàm.

### Task 0.1: Sinh, hiện và xóa mã nhận (backend)

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (model `BorrowRequest`)
- Create: `apps/api/prisma/migrations/20261203000000_pickup_code/migration.sql`
- Modify: `packages/shared/src/config.ts`, `packages/shared/src/api.ts`; Create: `packages/shared/src/pickup-code.ts`; Modify: `packages/shared/src/index.ts`
- Create: `apps/api/src/holds/pickup-code.ts`, `apps/api/src/holds/hold-ready-notice.ts`
- Modify: `apps/api/src/holds/release-copy.ts`, `holds.service.ts`, `hold-expiry.service.ts`, `apps/api/src/loans/loans.service.ts`, `apps/api/src/requests/requests.service.ts`
- Test: `apps/api/test/db/pickup-code.db-spec.ts`

**Interfaces:**
- Produces: cột `BorrowRequest.pickupCode: string | null`; `isPickupCode(value: string): boolean` (`@dt06/shared`); `MyRequest.pickupCode: string | null`; `newPickupCode(tx: Prisma.TransactionClient): Promise<string>`; `holdReadyNotice(h: HeldInfo, pickupLocation?: string): NotifyInput`; `ReleaseResult` nhánh `held` có thêm `pickupCode: string`; payload thông báo `HOLD_READY` = `{ requestId, holdExpiresAt, pickupCode }`.

- [x] **Step 1: Tạo nhánh, commit tài liệu**

```bash
cd repo
git checkout dev && git pull origin dev
git checkout -b feature/pickup-code
git add docs/superpowers/specs/2026-12-03-pickup-code-design.md docs/superpowers/plans/2026-12-03-luong1-pickup-code-gd2.md
git commit -m "docs: add pickup code design and stream 1 plan"
```

- [x] **Step 2: Viết test DB (sẽ hỏng)** — `apps/api/test/db/pickup-code.db-spec.ts`

```ts
import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { HoldExpiryService } from '../../src/holds/hold-expiry.service';
import { HoldsService } from '../../src/holds/holds.service';
import { LoansService } from '../../src/loans/loans.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStaff, createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('Mã nhận sách – sinh, hiện và xóa (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  let expiry: HoldExpiryService;
  const sent: NotifyInput[] = [];
  let nv: AuthUser, a: AuthUser, b: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    const notifier = { notify: async (n: NotifyInput) => void sent.push(n) };
    requests = new RequestsService(prisma, config, notifier);
    holds = new HoldsService(prisma, config, requests);
    loans = new LoansService(prisma, config, requests);
    expiry = new HoldExpiryService(prisma, config, notifier);
  });
  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    nv = await createStaff(prisma);
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });
  afterAll(() => prisma.$disconnect());

  /** Đầu sách GT 1 bản (GT-001), giữ cho A qua NV-01. */
  async function heldForA() {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await holds.assign(nv, ra.id, 'GT-001');
    return { gt, requestId: ra.id };
  }
  const codeOf = async (id: string) => (await prisma.borrowRequest.findUniqueOrThrow({ where: { id } })).pickupCode;

  it('gives a held request a 4-digit code that the student sees and that the notice carries', async () => {
    const { requestId } = await heldForA();
    const code = await codeOf(requestId);
    expect(code).toMatch(/^\d{4}$/);
    const [mine] = (await requests.overview(a.id)).requests;
    expect(mine.pickupCode).toBe(code);
    const notice = sent.find((n) => n.type === 'HOLD_READY')!;
    expect(notice.body).toContain(`Mã nhận sách: ${code}`);
    expect(notice.payload).toMatchObject({ requestId, pickupCode: code });
  });

  it('clears the code once the copy is handed over', async () => {
    const { requestId } = await heldForA();
    await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' });
    expect(await codeOf(requestId)).toBeNull();
    expect((await requests.overview(a.id)).requests[0].pickupCode).toBeNull();
  });

  it('clears the code when the hold expires and gives the next student a new code', async () => {
    const { gt, requestId } = await heldForA();
    const rb = (await requests.create(b, gt.id)).request;
    sent.length = 0;
    await prisma.borrowRequest.update({ where: { id: requestId }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await expiry.processExpiredHolds();

    expect(await prisma.borrowRequest.findUniqueOrThrow({ where: { id: requestId } })).toMatchObject({ status: 'QuaHanNhan', pickupCode: null });
    const codeB = await codeOf(rb.id);
    expect(codeB).toMatch(/^\d{4}$/);
    const notice = sent.find((n) => n.type === 'HOLD_READY' && n.userId === b.id)!;
    expect(notice.payload).toMatchObject({ requestId: rb.id, pickupCode: codeB });
  });

  it('clears the code when the student cancels the hold', async () => {
    const { requestId } = await heldForA();
    await requests.cancel(a, requestId);
    expect(await codeOf(requestId)).toBeNull();
  });

  it('refuses the same code on two active holds', async () => {
    const { requestId } = await heldForA();
    const gt2 = await createTitle(prisma, 'GH', 'Giải tích hàm', 1);
    const rb = (await requests.create(b, gt2.id)).request;
    await expect(
      prisma.borrowRequest.update({ where: { id: rb.id }, data: { pickupCode: await codeOf(requestId) } }),
    ).rejects.toThrow();
  });
});
```

- [x] **Step 3: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/api test:db -- pickup-code`
Expected: FAIL, lỗi TypeScript `'pickupCode' does not exist`.

- [x] **Step 4: Schema + migration**

`schema.prisma`, trong `model BorrowRequest`, ngay sau dòng `activeKey`:

```prisma
  /// Mã nhận sách 4 số (NV-02): có khi Được giữ, NULL khi lượt giữ kết thúc → unique chỉ chặn trùng giữa các lượt đang giữ.
  pickupCode    String?             @unique @map("pickup_code")
```

`apps/api/prisma/migrations/20261203000000_pickup_code/migration.sql`:

```sql
-- Mã nhận sách (NV-02): 4 số, chỉ có khi lượt Được giữ còn hiệu lực.
ALTER TABLE "borrow_requests" ADD COLUMN "pickup_code" TEXT;
CREATE UNIQUE INDEX "borrow_requests_pickup_code_key" ON "borrow_requests"("pickup_code");

-- Hạn giữ khi demo: 2 → 5 phút (bỏ qua nếu nhóm đã tự chỉnh giá trị khác 2).
UPDATE "system_configs" SET "value" = '5'::jsonb WHERE "key" = 'demoHoldDurationMinutes' AND "value" = '2'::jsonb;
```

Kiểm tra migration khớp schema:

```bash
docker compose --profile test up -d testdb
cd apps/api
pnpm exec prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "postgresql://dt06:dt06@localhost:54329/dt06_test" --exit-code
pnpm exec prisma generate
cd ../..
```

Expected: `No difference detected.` Nếu Prisma báo khác tên index, sửa tên index trong migration theo đúng tên Prisma in ra.

- [x] **Step 5: Shared**

`packages/shared/src/config.ts`: đổi `demoHoldDurationMinutes` thành `{ value: 5, description: 'Hạn giữ khi bật chế độ demo (phút)' }`.

Tạo `packages/shared/src/pickup-code.ts`:

```ts
/** Mã nhận sách: đúng 4 chữ số (NV-02). */
export const PICKUP_CODE_PATTERN = /^\d{4}$/;

export function isPickupCode(value: string): boolean {
  return PICKUP_CODE_PATTERN.test(value.trim());
}
```

`packages/shared/src/index.ts`: thêm `export * from './pickup-code';` (giữ thứ tự chữ cái).

`packages/shared/src/api.ts`, trong `interface MyRequest`, sau `holdExpiresAt`:

```ts
  /** Mã nhận sách 4 số; chỉ khi Được giữ (NV-02). */
  pickupCode: string | null;
```

Build lại shared để API thấy thay đổi: `pnpm --filter @dt06/shared build`.

- [x] **Step 6: Sinh mã và soạn thông báo**

Tạo `apps/api/src/holds/pickup-code.ts`:

```ts
import { randomInt } from 'node:crypto';
import type { Prisma } from '@prisma/client';

/**
 * Mã nhận sách 4 số chưa thuộc lượt giữ nào (cột unique, lượt kết thúc thì về NULL).
 * Gọi trong transaction đang chuyển yêu cầu sang Được giữ.
 */
export async function newPickupCode(tx: Prisma.TransactionClient): Promise<string> {
  for (let attempt = 0; attempt < 20; attempt++) {
    const code = String(randomInt(1000, 10_000));
    const taken = await tx.borrowRequest.findUnique({ where: { pickupCode: code }, select: { id: true } });
    if (!taken) return code;
  }
  throw new Error('Không sinh được mã nhận sách mới');
}
```

Tạo `apps/api/src/holds/hold-ready-notice.ts`:

```ts
import { APP_TIMEZONE, NotificationType, type NotifyInput } from '@dt06/shared';

export interface HeldInfo {
  requestId: string;
  userId: string;
  titleName: string;
  holdExpiresAt: Date;
  pickupCode: string;
}

/** SV-04: thông báo "đến lượt" (trong app + email), kèm mã nhận sách. Email chỉ ghi số mã. */
export function holdReadyNotice(h: HeldInfo, pickupLocation?: string): NotifyInput {
  const deadline = h.holdExpiresAt.toLocaleString('vi-VN', { timeZone: APP_TIMEZONE });
  const place = pickupLocation ? ` tại ${pickupLocation}` : '';
  return {
    userId: h.userId,
    type: NotificationType.HOLD_READY,
    title: `Đã có bản giữ cho “${h.titleName}”`,
    body: `Mã nhận sách: ${h.pickupCode}. Đến nhận${place} trước ${deadline} và đưa mã này cho thủ thư.`,
    payload: { requestId: h.requestId, holdExpiresAt: h.holdExpiresAt.toISOString(), pickupCode: h.pickupCode },
  };
}
```

- [x] **Step 7: Gắn mã khi giữ bản**

`release-copy.ts`:
- `import { newPickupCode } from './pickup-code';`
- Kiểu: `| { kind: 'held'; requestId: string; userId: string; titleName: string; holdExpiresAt: Date; pickupCode: string }`
- Trước `tx.borrowRequest.update(...)` của nhánh có người chờ: `const pickupCode = await newPickupCode(tx);` và thêm `pickupCode` vào `data`.
- Dòng `return` cuối: thêm `pickupCode`.

`holds.service.ts` (`assign`):
- `import { newPickupCode } from './pickup-code';`
- Trước `tx.borrowRequest.update(...)`: `const pickupCode = await newPickupCode(tx);`, thêm `pickupCode` vào `data`.
- Đổi `return { request: updated, holdExpiresAt };` thành `return { request: updated, holdExpiresAt, pickupCode };`
- Trong lời gọi `this.requests.notifyHeld({...})` thêm `pickupCode: result.pickupCode,`.

- [x] **Step 8: Xóa mã khi lượt giữ kết thúc** — thêm `pickupCode: null` vào `data` ở cả 3 chỗ:
- `hold-expiry.service.ts`: `data: { status: 'QuaHanNhan', closedAt: now, activeKey: null, pickupCode: null }`
- `loans.service.ts` (`handover`): `data: { status: 'DaNhan', closedAt: now, activeKey: null, pickupCode: null }`
- `requests.service.ts` (`cancel`): `data: { status: 'DaHuy', closedAt: new Date(), activeKey: null, pickupCode: null }`

- [x] **Step 9: Dùng chung `holdReadyNotice`; trả mã cho SV**

`requests.service.ts`:
- `import { holdReadyNotice } from '../holds/hold-ready-notice';`
- Thân `notifyHeld` trong `try` đổi thành:

```ts
      await this.notifications.notify(holdReadyNotice(result, await this.config.pickupLocation()));
```

- Trong `toMyRequest`, sau `holdExpiresAt`: `pickupCode: r.status === 'DuocGiu' ? r.pickupCode : null,`
- Bỏ `NotificationType` khỏi import nếu không còn dùng (lint báo).

`hold-expiry.service.ts`, trong `notifyAfterCommit`, thay khối `safeNotify` HOLD_READY bằng:

```ts
    if (outcome.released?.kind === 'held') {
      await this.safeNotify(holdReadyNotice(outcome.released, pickupLocation));
    }
```

kèm `import { holdReadyNotice } from './hold-ready-notice';`.

Test unit `apps/api/src/holds/hold-expiry.service.spec.ts` dùng `tx` giả nên sẽ vỡ; sửa đúng 3 chỗ trong test đầu tiên (`'expires an overdue hold, …'`), không đổi gì khác:
1. Trong `tx.borrowRequest` thêm `findUnique: jest.fn().mockResolvedValue(null),` (cho `newPickupCode`).
2. Kỳ vọng `toHaveBeenNthCalledWith(1, …)` đổi `data` thành `{ status: 'QuaHanNhan', closedAt: now, activeKey: null, pickupCode: null }`.
3. Kỳ vọng thông báo HOLD_READY đổi `payload` thành `{ requestId: 'req-b', holdExpiresAt: nextExpiry.toISOString(), pickupCode: expect.stringMatching(/^\d{4}$/) }`.

Các test DB khác chỉ dùng `expect.objectContaining({ type: 'HOLD_READY' })` / `toMatchObject` nên không phải sửa.

- [x] **Step 10: Chạy test**

Run: `pnpm --filter @dt06/api test:db -- pickup-code`
Expected: 5 passed.

Run: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db`
Expected: xanh hết.

- [x] **Step 11: Commit**

```bash
git add apps/api/prisma packages/shared/src apps/api/src apps/api/test
git commit -m "feat(api): give each held request a pickup code and clear it when the hold ends"
```

---

### Task 0.2: Tra bàn giao bằng mã nhận (backend)

**Files:**
- Modify: `packages/shared/src/api.ts` (`HandoverLookup`)
- Modify: `apps/api/src/loans/loans.service.ts` (`holdsLookup`, `HandoverInput`, `handover`), `apps/api/src/loans/loans.controller.ts`
- Test: `apps/api/test/db/pickup-code.db-spec.ts` (thêm khối `describe` thứ hai), `apps/api/test/db/loans-handover.db-spec.ts` (thêm 1 dòng kỳ vọng)

**Interfaces:**
- Consumes: `isPickupCode` (Task 0.1).
- Produces: `HandoverLookup.matchedBy: 'studentCode' | 'copyBarcode' | 'pickupCode'`; tra bằng mã nhận chỉ trả đúng lượt giữ đó; mã không còn hiệu lực → 404 `HANDOVER_LOOKUP_NOT_FOUND`, message chứa "không còn hiệu lực"; `POST /loans/handover` nhận thêm `via?: 'pickupCode'`, ghi vào `metadata.via` của audit `REQUEST_PICKED_UP`.

- [x] **Step 1: Viết test (sẽ hỏng)** — thêm vào cuối `apps/api/test/db/pickup-code.db-spec.ts`. Đặt khối này **bên trong** `describe` đã có (dùng lại `heldForA`, `codeOf`, `loans`, …), đổi tên `describe` ngoài thành `'Mã nhận sách (CSDL thật)'`; thêm `import { AppException } from '../../src/common/app.exception';` ở đầu file.

```ts
  describe('tra và bàn giao bằng mã nhận', () => {
    it('finds exactly the hold of that code, even when the student has others', async () => {
      const { requestId } = await heldForA();
      const other = await createTitle(prisma, 'VL', 'Vật lý', 1);
      const ro = (await requests.create(a, other.id)).request;
      await holds.assign(nv, ro.id, 'VL-001');

      const found = await loans.holdsLookup((await codeOf(requestId))!);
      expect(found.matchedBy).toBe('pickupCode');
      expect(found.student.id).toBe(a.id);
      expect(found.holds.map((h) => h.requestId)).toEqual([requestId]);
    });

    it('says an old code is no longer valid', async () => {
      const { requestId } = await heldForA();
      const old = (await codeOf(requestId))!;
      await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' });
      const err = await loans.holdsLookup(old).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AppException);
      expect((err as AppException).getResponse()).toMatchObject({ code: 'HANDOVER_LOOKUP_NOT_FOUND' });
      expect(JSON.stringify((err as AppException).getResponse())).toContain('không còn hiệu lực');
    });

    it('records that the handover was confirmed with the pickup code', async () => {
      const { requestId } = await heldForA();
      await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001', via: 'pickupCode' });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: requestId, action: 'REQUEST_PICKED_UP' } });
      expect(log.metadata).toMatchObject({ via: 'pickupCode' });
    });
  });
```

(`AppException` gọi `super({ code, message }, status)`, nên `getResponse()` trả đúng `{ code, message }`.)

Trong `loans-handover.db-spec.ts`, test `'finds the holds by student code (any case) or by the held copy code'`: thêm kỳ vọng `expect(byStudent.matchedBy).toBe('studentCode')` và với kết quả tra theo mã bản `expect(…matchedBy).toBe('copyBarcode')` (dùng đúng tên biến trong test đó).

- [x] **Step 2: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/api test:db -- pickup-code loans-handover`
Expected: FAIL (`matchedBy` chưa có, `via` không thuộc `HandoverInput`).

- [x] **Step 3: Shared** — trong `interface HandoverLookup` (`packages/shared/src/api.ts`) thêm:

```ts
  /** Tra bằng gì. Mã nhận sách → `holds` chỉ gồm đúng lượt giữ của mã đó. */
  matchedBy: 'studentCode' | 'copyBarcode' | 'pickupCode';
```

Rồi `pnpm --filter @dt06/shared build`.

- [x] **Step 4: `holdsLookup`** — `loans.service.ts`, `import { …, isPickupCode } from '@dt06/shared';`. Thay phần từ `const select = …` tới hết câu `if (!student) throw notFound();` bằng:

```ts
    const select = { id: true, fullName: true, studentCode: true, email: true } as const;
    let matchedBy: HandoverLookup['matchedBy'] = 'studentCode';
    let onlyRequestId: string | null = null;
    let student: { id: string; fullName: string; studentCode: string | null; email: string } | null = null;

    if (isPickupCode(q)) {
      const held = await this.prisma.borrowRequest.findUnique({ where: { pickupCode: q }, select: { id: true, status: true, user: { select } } });
      if (!held || held.status !== 'DuocGiu') {
        throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.HANDOVER_LOOKUP_NOT_FOUND, `Mã nhận ${q} không còn hiệu lực hoặc không đúng`);
      }
      student = held.user;
      onlyRequestId = held.id;
      matchedBy = 'pickupCode';
    } else {
      student = await this.prisma.user.findFirst({ where: { role: 'SV', studentCode: { equals: q, mode: 'insensitive' } }, select });
      if (!student) {
        const held = await this.prisma.borrowRequest.findFirst({
          where: { status: 'DuocGiu', copy: { barcode: normalizeBarcode(q) } },
          select: { user: { select } },
        });
        student = held?.user ?? null;
        matchedBy = 'copyBarcode';
      }
    }
    if (!student) throw notFound();
```

Trong `findMany` lấy `holds`, đổi `where` thành `where: { userId: student.id, status: 'DuocGiu', ...(onlyRequestId ? { id: onlyRequestId } : {}) }`. Thêm `matchedBy,` vào object trả về.

- [x] **Step 5: `via` khi bàn giao**

`loans.service.ts`: `HandoverInput` thêm `via?: 'pickupCode';`. Trong `writeAudit` của `handover`, metadata của dòng `REQUEST_PICKED_UP` đổi thành `metadata: { copyId: copy.id, loanId: loan.id, ...(input.via ? { via: input.via } : {}) }`.

`loans.controller.ts` (`handover`):

```ts
    const { requestId, studentId, barcode, via } = (body ?? {}) as { requestId?: unknown; studentId?: unknown; barcode?: unknown; via?: unknown };
    // … giữ 3 dòng kiểm tra cũ …
    if (via !== undefined && via !== 'pickupCode') throw bad('Giá trị via không hợp lệ');
    return this.loans.handover(user, { requestId, studentId, barcode, ...(via === 'pickupCode' ? { via } : {}) });
```

- [x] **Step 6: Chạy test**

Run: `pnpm --filter @dt06/api test:db -- pickup-code loans-handover`
Expected: pass hết (8 test pickup-code + các test handover cũ).

Run: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db`
Expected: xanh.

- [x] **Step 7: Commit**

```bash
git add packages/shared/src/api.ts apps/api/src/loans apps/api/test/db
git commit -m "feat(api): look up a hold by its pickup code at the handover counter"
```

---

### Task 0.3: Hiện mã nhận và mã vạch cho SV (web)

**Files:**
- Modify: `apps/web/package.json` (thêm `jsbarcode`)
- Create: `apps/web/src/components/PickupCode.tsx`, `apps/web/src/components/PickupCode.spec.tsx`
- Modify: `apps/web/src/pages/student/MyRequestsPage.tsx`, `MyRequestsPage.spec.tsx`
- Modify: `apps/web/src/pages/student/NotificationsPage.tsx`, `NotificationsPage.spec.tsx`

**Interfaces:**
- Consumes: `MyRequest.pickupCode`, payload `HOLD_READY.{ requestId, pickupCode }`, `GET /requests/me`.
- Produces: `PickupCode({ code: string; expired?: boolean })` – vùng có `aria-label="Mã nhận sách <code>"`; khi `expired` chỉ hiện chữ "Mã <code> đã hết hiệu lực".

- [x] **Step 1: Cài thư viện**

```bash
pnpm --filter @dt06/web add jsbarcode
```

Nếu TypeScript báo thiếu kiểu cho `jsbarcode`, thêm `pnpm --filter @dt06/web add -D @types/jsbarcode`.

- [x] **Step 2: Viết test component (sẽ hỏng)** — `apps/web/src/components/PickupCode.spec.tsx`

```tsx
import { render, screen } from '@testing-library/react';
import { PickupCode } from './PickupCode';

describe('PickupCode', () => {
  it('shows the 4-digit code with a barcode for the counter', () => {
    const { container } = render(<PickupCode code="4827" />);
    expect(screen.getByLabelText('Mã nhận sách 4827')).toBeInTheDocument();
    expect(screen.getByText('4827')).toBeInTheDocument();
    expect(screen.getByText('Đưa mã này cho thủ thư quét')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('hides the barcode of a code that is no longer valid', () => {
    const { container } = render(<PickupCode code="4827" expired />);
    expect(screen.getByText('Mã 4827 đã hết hiệu lực')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });
});
```

- [x] **Step 3: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/web test -- PickupCode`
Expected: FAIL, `Failed to resolve import "./PickupCode"`.

- [x] **Step 4: Viết `apps/web/src/components/PickupCode.tsx`**

```tsx
import { useEffect, useRef } from 'react';
import { Typography } from 'antd';
import JsBarcode from 'jsbarcode';
import { color } from '../theme/tokens';

/** Mã nhận sách (NV-02): số 4 chữ số + mã vạch Code 128 để thủ thư quét. */
export function PickupCode({ code, expired = false }: { code: string; expired?: boolean }) {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (expired || !svgRef.current) return;
    try {
      JsBarcode(svgRef.current, code, { format: 'CODE128', displayValue: false, height: 48, width: 2, margin: 0, lineColor: color.navy });
    } catch {
      // Không vẽ được mã vạch thì số mã bên dưới vẫn đủ để NV gõ tay.
    }
  }, [code, expired]);

  if (expired) {
    return <Typography.Text type="secondary">Mã {code} đã hết hiệu lực</Typography.Text>;
  }
  return (
    <div role="group" aria-label={`Mã nhận sách ${code}`} style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
      <svg ref={svgRef} aria-hidden="true" />
      <span className="num" style={{ fontSize: 22, fontWeight: 700, letterSpacing: 6, color: color.navy }}>
        {code}
      </span>
      <Typography.Text type="secondary" style={{ fontSize: 13 }}>
        Đưa mã này cho thủ thư quét
      </Typography.Text>
    </div>
  );
}
```

- [x] **Step 5: Chạy test component**

Run: `pnpm --filter @dt06/web test -- PickupCode`
Expected: 2 passed.

- [x] **Step 6: Thẻ đang giữ ở "Yêu cầu của tôi"**

`MyRequestsPage.spec.tsx`: thêm `pickupCode: null` vào hằng `base`; ở dòng yêu cầu `DuocGiu` (id `'h'`) thêm `pickupCode: '4827'`. Thêm test trong `describe`:

```tsx
  it('shows the pickup code and barcode on the held card', async () => {
    renderPage();
    expect(await screen.findByLabelText('Mã nhận sách 4827')).toBeInTheDocument();
  });
```

`MyRequestsPage.tsx`: `import { PickupCode } from '../../components/PickupCode';`. Trong `HeldCard`, ngay trước `</RowCard>`:

```tsx
      {r.pickupCode && (
        <div style={{ marginTop: 12 }}>
          <PickupCode code={r.pickupCode} />
        </div>
      )}
```

- [x] **Step 7: Trang Thông báo** — mã còn hiệu lực thì hiện mã vạch, hết hiệu lực thì báo.

`NotificationsPage.spec.tsx`: thêm mock API ở đầu file (sau các import):

```tsx
const get = vi.fn();
vi.mock('../../lib/api', () => ({ api: { get: (...args: unknown[]) => get(...args) } }));
const overview = (requests: unknown[]) => ({ data: { requests, loans: [], quota: { activeHoldsAndLoans: 0, maxActiveHoldsAndLoans: 3, waiting: 0, maxWaitingRequests: 5 }, pickupLocation: 'Quầy' } });
```

Trong `describe`, thêm `beforeEach(() => get.mockReset().mockResolvedValue(overview([])));` và test:

```tsx
  it('shows the barcode only for a pickup code that is still valid', async () => {
    get.mockResolvedValue(overview([{ id: 'r-live', status: 'DuocGiu', pickupCode: '4827' }]));
    const hold = (id: string, requestId: string, code: string): NotificationItem => ({
      id,
      type: 'HOLD_READY',
      title: `Đã có bản giữ (${code})`,
      body: `Mã nhận sách: ${code}.`,
      payload: { requestId, pickupCode: code },
      readAt: null,
      emailStatus: 'SENT',
      createdAt: '2026-12-03T02:30:00.000Z',
    });
    renderWithCtx({ items: [hold('n-live', 'r-live', '4827'), hold('n-old', 'r-old', '1111')] });
    expect(await screen.findByLabelText('Mã nhận sách 4827')).toBeInTheDocument();
    expect(screen.getByText('Mã 1111 đã hết hiệu lực')).toBeInTheDocument();
  });
```

`NotificationsPage.tsx`:
- Import thêm: `import { useEffect, useState } from 'react';`, `import type { MyRequestsOverview, NotificationItem } from '@dt06/shared';` (gộp với import type hiện có), `import { PickupCode } from '../../components/PickupCode';`, `import { api } from '../../lib/api';`.
- Ngay sau dòng `const { items, … } = useNotifications();` (trước mọi `return` sớm):

```tsx
  // Mã nhận còn hiệu lực = mã của các lượt đang Được giữ (requestId → mã).
  const [activeCodes, setActiveCodes] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let active = true;
    api
      .get<MyRequestsOverview>('/requests/me')
      .then((res) => {
        if (!active) return;
        setActiveCodes(new Map(res.data.requests.filter((r) => r.status === 'DuocGiu' && r.pickupCode).map((r) => [r.id, r.pickupCode!])));
      })
      .catch(() => active && setActiveCodes(new Map()));
    return () => {
      active = false;
    };
  }, [items]);
```

- Thêm hàm ở cấp module (cuối file):

```tsx
/** Mã nhận trong thông báo đến lượt, nếu có. */
function pickupOf(item: NotificationItem): { code: string; requestId: string } | null {
  const p = item.payload;
  return item.type === 'HOLD_READY' && typeof p?.pickupCode === 'string' && typeof p?.requestId === 'string'
    ? { code: p.pickupCode, requestId: p.requestId }
    : null;
}
```

- Trong `items.map`, sau `const unread = !item.readAt;` thêm `const pickup = pickupOf(item);`, và ngay trước nút "Xem yêu cầu":

```tsx
                    {pickup && activeCodes && (
                      <div style={{ margin: '0 0 8px' }}>
                        <PickupCode code={pickup.code} expired={activeCodes.get(pickup.requestId) !== pickup.code} />
                      </div>
                    )}
```

- [x] **Step 8: Chạy test web**

Run: `pnpm --filter @dt06/web test`
Expected: xanh hết, gồm test mới của `PickupCode`, `MyRequestsPage`, `NotificationsPage`.

- [x] **Step 9: Commit**

```bash
git add apps/web/package.json pnpm-lock.yaml apps/web/src/components/PickupCode.tsx apps/web/src/components/PickupCode.spec.tsx apps/web/src/pages/student
git commit -m "feat(web): show the pickup code with a barcode on held cards and notifications"
```

---

### Task 0.4: Quét mã → thẻ → Enter ở màn Bàn giao (web)

**Files:**
- Modify: `apps/web/src/pages/staff/HandoverPage.tsx`, `HandoverPage.spec.tsx`
- Modify: `apps/web/src/layouts/nav.tsx` (mô tả mục Bàn giao)
- Modify: `apps/web/src/pages/staff/ReturnsPage.tsx`, `ReturnsPage.spec.tsx` (dòng nhắc Enter)

**Interfaces:**
- Consumes: `HandoverLookup.matchedBy`, `POST /loans/handover` với `via: 'pickupCode'` (Task 0.2).

- [x] **Step 1: Sửa test (sẽ hỏng)** — `HandoverPage.spec.tsx`
- Hằng `lookup`: thêm `matchedBy: 'studentCode' as const`.
- Hàm `scan`: đổi tên ô thành `'Mã nhận sách, mã sinh viên hoặc mã bản sao'`.
- Thêm test:

```tsx
  it('after a pickup-code scan shows which copy to take and focuses the hand-over button for Enter', async () => {
    get.mockResolvedValue({ data: { ...lookup, holds: [lookup.holds[0]], matchedBy: 'pickupCode' } });
    post.mockResolvedValue({
      data: { loanId: 'l1', requestId: 'r1', copyBarcode: 'GT1-003', dueAt: lookup.dueAtIfNow, student, title: lookup.holds[0].title },
    });
    renderPage();
    await scan('4827');

    expect(await screen.findByText('Mã 4827 khớp – lấy bản GT1-003 trên kệ giữ rồi nhấn Enter')).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: /Bàn giao 1 cuốn/ });
    await waitFor(() => expect(confirm).toHaveFocus());

    fireEvent.click(confirm); // Enter trên nút đang focus = bấm nút
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/loans/handover', { requestId: 'r1', studentId: 'a', barcode: 'GT1-003', via: 'pickupCode' }),
    );
  });
```

- [x] **Step 2: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/web test -- HandoverPage ReturnsPage`
Expected: FAIL (không tìm thấy ô có tên mới).

- [x] **Step 3: Sửa `HandoverPage.tsx`**
- Import: `import { useEffect, useRef, useState } from 'react';` và thêm `Alert` vào import `antd`.
- Sau `const inputRef = …`: `const confirmRef = useRef<HTMLButtonElement>(null);`
- Sau khai báo state, thêm:

```tsx
  // Quét mã nhận → đưa focus sang nút Bàn giao để NV lấy sách rồi chỉ cần nhấn Enter.
  useEffect(() => {
    if (lookup?.matchedBy === 'pickupCode') confirmRef.current?.focus();
  }, [lookup]);
```

- Trong `handOver`, body `api.post` thêm `...(lookup.matchedBy === 'pickupCode' ? { via: 'pickupCode' } : {})`.
- `PageHeader` description: `"Quét mã nhận sách trên điện thoại sinh viên, thẻ sinh viên hoặc mã bản sao."`
- `Input.Search`: `aria-label` và `placeholder` = `"Mã nhận sách, mã sinh viên hoặc mã bản sao"`.
- Trong `Card`, ngay sau khối tên / email SV:

```tsx
            {lookup.matchedBy === 'pickupCode' && lookup.holds[0] && (
              <Alert
                type="success"
                showIcon
                style={{ marginTop: 12 }}
                message={`Mã ${query.trim()} khớp – lấy bản ${lookup.holds[0].copyBarcode} trên kệ giữ rồi nhấn Enter`}
              />
            )}
```

- Nút bàn giao: thêm `ref={confirmRef}`.

`nav.tsx`: mô tả mục `handover` đổi thành `'Quét mã nhận sách, thẻ sinh viên hoặc mã bản sao trên kệ giữ.'`

**Màn Ghi nhận trả** (`apps/web/src/pages/staff/ReturnsPage.tsx`) đã có "Enter lần hai trên cùng mã = Ghi nhận trả" nhưng không nói cho NV biết. Trong `ReturnsPage.spec.tsx`, test `'previews the borrower, due date and overdue flag before recording (BR-11)'` thêm kỳ vọng:

```tsx
    expect(screen.getByText('Nhấn Enter lần nữa để ghi nhận trả')).toBeInTheDocument();
```

Trong `ReturnsPage.tsx`, đổi khối nút của thẻ xem trước thành:

```tsx
            <Flex justify="flex-end" align="center" gap={16} wrap style={{ marginTop: 16 }}>
              <Typography.Text type="secondary">Nhấn Enter lần nữa để ghi nhận trả</Typography.Text>
              <Button type="primary" loading={busy} onClick={() => void record()}>
                Ghi nhận trả
              </Button>
            </Flex>
```

- [x] **Step 4: Chạy test**

Run: `pnpm --filter @dt06/web test -- HandoverPage ReturnsPage`
Expected: pass hết (test cũ + test mới).

- [x] **Step 5: Chạy toàn bộ + build**

Run: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`
Expected: xanh.

- [ ] **Step 6: Kiểm tra bằng mắt** — `pnpm dev`, bật chế độ demo. Nhờ chủ tài khoản đăng nhập (không tự gõ mật khẩu seed):
1. SV A gửi yêu cầu "Giải tích 1"; NV giữ bản → SV A thấy mã + mã vạch ở "Yêu cầu của tôi" và ở trang Thông báo; email trong Mailpit có dòng "Mã nhận sách: XXXX".
2. NV vào Bàn giao, gõ mã → hiện "Mã XXXX khớp – lấy bản GT1-001 …", nút Bàn giao sáng focus → nhấn Enter → toast bàn giao, ô tìm trống lại.
3. Gõ lại mã cũ → "Mã nhận XXXX không còn hiệu lực hoặc không đúng". Trang Thông báo của A ghi "Mã XXXX đã hết hiệu lực".
4. Lượt giữ thứ hai để hết hạn 5 phút → người kế tiếp nhận mã mới.

- [x] **Step 7: Commit**

```bash
git add apps/web/src/pages/staff/HandoverPage.tsx apps/web/src/pages/staff/HandoverPage.spec.tsx apps/web/src/pages/staff/ReturnsPage.tsx apps/web/src/pages/staff/ReturnsPage.spec.tsx apps/web/src/layouts/nav.tsx
git commit -m "feat(web): hand over by scanning the pickup code and pressing Enter"
```

---

### Task 0.5: Hoàn tất Phần 0

- [x] **Step 1: Đồng bộ, chạy lại**

```bash
git pull origin dev
pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build
```

- [ ] **Step 2: Kiểm tác giả, push, merge, xóa nhánh**

```bash
git log -5 --format=full
git push -u origin feature/pickup-code
git checkout dev && git pull origin dev
git merge --no-ff feature/pickup-code -m "Merge branch 'feature/pickup-code' into dev"
git log -5 --format=full
git push origin dev
git branch -d feature/pickup-code && git push origin --delete feature/pickup-code
```

- [ ] **Step 3: Áp migration lên Supabase chính** (hỏi chủ dự án trước; báo nhóm vì DB dùng chung): `pnpm db:migrate` → `1 migration applied` (`20261203000000_pickup_code`). Lượt *Được giữ* đang có sẵn trước migration sẽ chưa có mã; NV vẫn tra được bằng mã SV / mã bản như cũ.

- [ ] **Step 4: Báo đồng nghiệp** — Phần 0 sửa vào code NV-01..NV-03 (`holds`, `loans`, `HandoverPage`) của @ethan2204 / @khoatrandayyy: báo trước khi merge kèm link spec; tạo issue trên board nếu chủ dự án đồng ý.

---

## Phần A: #24 trên nhánh `feature/gd2-data`

### Task 1: Lược đồ GĐ2, migration và khóa cấu hình

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20261203000100_smart_library_gd2/migration.sql`
- Modify: `apps/api/test/db/db-helpers.ts`
- Modify: `packages/shared/src/config.ts`
- Create: `packages/shared/src/smart-library.ts`; Modify: `packages/shared/src/index.ts`
- Modify: `apps/api/src/system-config/system-config.service.ts`
- Test: `apps/api/test/db/smart-library-schema.db-spec.ts`

**Interfaces:**
- Produces: Prisma models `Course`, `CoursePrerequisite`, `StudentCourseProgress`, `CourseMaterial`, `ChatDailyUsage`; `Title.softCopyUrl: string | null`; `CONFIG_KEYS.reviewScoreThreshold`; `SystemConfigService.reviewScoreThreshold(config?): Promise<number>`; types `CourseProgressStatus`, `MaterialKind` trong `@dt06/shared`.

- [ ] **Step 1: Tạo nhánh**

```bash
cd repo
git checkout dev && git pull origin dev
git checkout -b feature/gd2-data
```

- [ ] **Step 2: Viết test lược đồ (sẽ hỏng)** — `apps/api/test/db/smart-library-schema.db-spec.ts`

```ts
import type { PrismaService } from '../../src/prisma/prisma.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('GĐ2 – lược đồ dữ liệu nền (CSDL thật)', () => {
  let prisma: PrismaService;

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDb(prisma);
  });
  afterAll(() => prisma.$disconnect());

  it('stores courses, prerequisites, progress, materials, chat usage and a soft-copy link', async () => {
    const sv = await createStudent(prisma, 'D');
    const title = await createTitle(prisma, 'GT2', 'Giải tích 2', 1);
    await prisma.title.update({ where: { id: title.id }, data: { softCopyUrl: 'https://example.org/gt2' } });
    const gt1 = await prisma.course.create({ data: { code: 'MA101', name: 'Giải tích 1' } });
    const gt2 = await prisma.course.create({ data: { code: 'MA102', name: 'Giải tích 2' } });
    await prisma.coursePrerequisite.create({ data: { courseId: gt2.id, prerequisiteId: gt1.id } });
    await prisma.studentCourseProgress.createMany({
      data: [
        { userId: sv.id, courseId: gt1.id, term: '2025-1', status: 'DaHoc', score: 5 },
        { userId: sv.id, courseId: gt2.id, term: '2026-2', status: 'KyToi' },
      ],
    });
    await prisma.courseMaterial.create({ data: { courseId: gt2.id, titleId: title.id, kind: 'GiaoTrinhChinh' } });
    await prisma.chatDailyUsage.create({ data: { userId: sv.id, day: new Date('2026-12-03'), count: 1 } });

    const loaded = await prisma.course.findUniqueOrThrow({
      where: { id: gt2.id },
      include: { prerequisites: true, materials: { include: { title: true } } },
    });
    expect(loaded.prerequisites.map((p) => p.prerequisiteId)).toEqual([gt1.id]);
    expect(loaded.materials[0]).toMatchObject({ kind: 'GiaoTrinhChinh', title: { softCopyUrl: 'https://example.org/gt2' } });
  });

  it('rejects a duplicate progress row for the same student and course', async () => {
    const [p] = await prisma.studentCourseProgress.findMany({ take: 1 });
    await expect(
      prisma.studentCourseProgress.create({ data: { userId: p.userId, courseId: p.courseId, term: '2026-1', status: 'DangHoc' } }),
    ).rejects.toThrow();
  });

  it('enables row level security on every new table', async () => {
    const rows = await prisma.$queryRaw<{ relname: string; relrowsecurity: boolean }[]>`
      SELECT relname, relrowsecurity FROM pg_class
      WHERE relname IN ('courses', 'course_prerequisites', 'student_course_progress', 'course_materials', 'chat_daily_usage')`;
    expect(rows).toHaveLength(5);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it('reads the review threshold (BR-15) with 6.5 as default and honours an override', async () => {
    const config = new SystemConfigService(prisma);
    expect(await config.reviewScoreThreshold()).toBe(6.5);
    await prisma.systemConfig.create({ data: { key: 'reviewScoreThreshold', value: 5 } });
    expect(await config.reviewScoreThreshold()).toBe(5);
  });
});
```

- [ ] **Step 3: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/api test:db -- smart-library-schema`
Expected: FAIL, lỗi TypeScript `Property 'course' does not exist on type 'PrismaService'`.

- [ ] **Step 4: Sửa `schema.prisma`**

Thêm hai enum sau `enum ReminderKind`:

```prisma
/// GĐ2 – tình trạng một môn trong lộ trình của SV (SRS §1.4)
enum CourseProgressStatus {
  DaHoc
  DangHoc
  KyToi
  SauNay
}

/// GĐ2 – vai trò của đầu sách với môn học (SRS §5)
enum MaterialKind {
  GiaoTrinhChinh
  ThamKhao
}
```

Trong `model User`, thêm sau `notifications Notification[]`:

```prisma
  courseProgress StudentCourseProgress[]
  chatUsage      ChatDailyUsage[]
```

Trong `model Title`, thêm sau dòng `author`:

```prisma
  /// GĐ2 – link bản mềm bên ngoài (BR-14); hệ thống không lưu nội dung.
  softCopyUrl String?  @map("soft_copy_url")
```

và sau `requests BorrowRequest[]`:

```prisma
  courseMaterials CourseMaterial[]
```

Thêm cuối file:

```prisma
/// GĐ2 – môn học trong chương trình đào tạo (nạp sẵn, không có màn nhập liệu).
model Course {
  id        String   @id @default(uuid()) @db.Uuid
  code      String   @unique
  name      String
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  /// Các môn phải học trước môn này.
  prerequisites CoursePrerequisite[]    @relation("CourseRequires")
  /// Các môn nhận môn này làm tiên quyết.
  requiredBy    CoursePrerequisite[]    @relation("PrerequisiteOf")
  progress      StudentCourseProgress[]
  materials     CourseMaterial[]

  @@map("courses")
}

/// GĐ2 – quan hệ tiên quyết: muốn học `course` phải học `prerequisite` trước.
model CoursePrerequisite {
  courseId       String @map("course_id") @db.Uuid
  prerequisiteId String @map("prerequisite_id") @db.Uuid

  course       Course @relation("CourseRequires", fields: [courseId], references: [id])
  prerequisite Course @relation("PrerequisiteOf", fields: [prerequisiteId], references: [id])

  @@id([courseId, prerequisiteId])
  @@index([prerequisiteId])
  @@map("course_prerequisites")
}

/// GĐ2 – lộ trình và bảng điểm: mỗi SV một dòng cho mỗi môn.
model StudentCourseProgress {
  id        String               @id @default(uuid()) @db.Uuid
  userId    String               @map("user_id") @db.Uuid
  courseId  String               @map("course_id") @db.Uuid
  /// Kỳ học, VD "2026-2".
  term      String
  status    CourseProgressStatus
  /// Điểm tổng kết thang 10, chỉ có khi DaHoc.
  score     Float?
  createdAt DateTime             @default(now()) @map("created_at") @db.Timestamptz(6)
  updatedAt DateTime             @updatedAt @map("updated_at") @db.Timestamptz(6)

  user   User   @relation(fields: [userId], references: [id])
  course Course @relation(fields: [courseId], references: [id])

  @@unique([userId, courseId])
  @@index([userId, status])
  @@map("student_course_progress")
}

/// GĐ2 – đầu sách dùng cho môn nào (giáo trình chính / tham khảo).
model CourseMaterial {
  courseId String       @map("course_id") @db.Uuid
  titleId  String       @map("title_id") @db.Uuid
  kind     MaterialKind

  course Course @relation(fields: [courseId], references: [id])
  title  Title  @relation(fields: [titleId], references: [id])

  @@id([courseId, titleId])
  @@index([titleId])
  @@map("course_materials")
}

/// GĐ2 – số câu hỏi chatbot của SV trong một ngày (BR-18). Chỉ đếm, không lưu nội dung.
model ChatDailyUsage {
  userId    String   @map("user_id") @db.Uuid
  /// Ngày theo giờ Việt Nam.
  day       DateTime @db.Date
  count     Int      @default(0)
  updatedAt DateTime @updatedAt @map("updated_at") @db.Timestamptz(6)

  user User @relation(fields: [userId], references: [id])

  @@id([userId, day])
  @@map("chat_daily_usage")
}
```

- [ ] **Step 5: Sinh migration từ schema, thêm RLS**

Bật CSDL test (dùng làm shadow DB; nó sẽ bị xóa trắng và `test:db` tự áp lại migration):

```bash
docker compose --profile test up -d testdb
mkdir -p apps/api/prisma/migrations/20261203000100_smart_library_gd2
cd apps/api
pnpm exec prisma migrate diff \
  --from-migrations prisma/migrations \
  --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "postgresql://dt06:dt06@localhost:54329/dt06_test" \
  --script > prisma/migrations/20261203000100_smart_library_gd2/migration.sql
cd ../..
```

Mở file vừa sinh, kiểm tra chỉ có `CREATE TYPE`, `CREATE TABLE`, `CREATE INDEX`, `ADD CONSTRAINT ... FOREIGN KEY` và đúng một `ALTER TABLE "titles" ADD COLUMN "soft_copy_url" TEXT`. Nếu có `DROP` hoặc `ALTER` bảng GĐ1 khác: dừng lại, so lại schema. Thêm ở đầu file một dòng chú thích và ở cuối file:

```sql
-- GĐ2 – Thư viện thông minh (#24): chỉ thêm bảng / cột, không đổi bảng GĐ1.
```

```sql
-- RLS cho mọi bảng GĐ2: không policy → anon/authenticated của Supabase không đọc/ghi qua REST.
ALTER TABLE public.courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_prerequisites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_course_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_materials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.chat_daily_usage ENABLE ROW LEVEL SECURITY;
```

Kiểm tra không còn lệch giữa migration và schema (lệnh này cũng dùng CSDL test làm shadow):

```bash
cd apps/api
pnpm exec prisma migrate diff --from-migrations prisma/migrations --to-schema-datamodel prisma/schema.prisma \
  --shadow-database-url "postgresql://dt06:dt06@localhost:54329/dt06_test" --exit-code
pnpm exec prisma generate
cd ../..
```

Expected: `No difference detected.`, exit code 0.

- [ ] **Step 6: `resetDb` xóa cả bảng GĐ2** — `apps/api/test/db/db-helpers.ts`

```ts
export async function resetDb(prisma: PrismaService): Promise<void> {
  await prisma.$executeRawUnsafe(
    'TRUNCATE chat_daily_usage, student_course_progress, course_materials, course_prerequisites, courses, ' +
      'audit_logs, reminder_logs, notifications, loans, borrow_requests, copies, titles, system_configs, users CASCADE',
  );
}
```

- [ ] **Step 7: Khóa cấu hình và kiểu dùng chung**

`packages/shared/src/config.ts`: thêm vào `CONFIG_KEYS` (sau `pickupLocation`):

```ts
  reviewScoreThreshold: 'reviewScoreThreshold',
```

và vào `DEFAULT_SYSTEM_CONFIG`:

```ts
  reviewScoreThreshold: { value: 6.5, description: 'Môn tiên quyết điểm dưới ngưỡng này được gợi ý "Nên ôn" (BR-15, GĐ2)' },
```

Tạo `packages/shared/src/smart-library.ts`:

```ts
// Kiểu dùng chung cho Thư viện thông minh (GĐ2).

/** Tình trạng một môn trong lộ trình của SV (SRS §1.4). */
export type CourseProgressStatus = 'DaHoc' | 'DangHoc' | 'KyToi' | 'SauNay';

/** Vai trò của đầu sách với môn học (SRS §5). */
export type MaterialKind = 'GiaoTrinhChinh' | 'ThamKhao';
```

`packages/shared/src/index.ts`: thêm `export * from './smart-library';` (giữ thứ tự chữ cái). Rồi `pnpm --filter @dt06/shared build`.

`apps/api/src/system-config/system-config.service.ts`: thêm sau `pickupLocation`:

```ts
  /** Ngưỡng điểm môn tiên quyết cần ôn (BR-15). */
  async reviewScoreThreshold(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.reviewScoreThreshold);
  }
```

- [ ] **Step 8: Chạy test mới và toàn bộ test**

Run: `pnpm --filter @dt06/api test:db -- smart-library-schema`
Expected: 4 passed.

Run: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`
Expected: tất cả xanh, số test GĐ1 không giảm.

- [ ] **Step 9: Commit**

```bash
git add apps/api/prisma/schema.prisma apps/api/prisma/migrations/20261203000100_smart_library_gd2 \
  apps/api/test/db/db-helpers.ts apps/api/test/db/smart-library-schema.db-spec.ts \
  apps/api/src/system-config/system-config.service.ts packages/shared/src
git commit -m "feat(db): add smart library schema for courses, progress, materials and soft copies"
```

---

### Task 2: Dữ liệu mẫu GĐ2 (`seed-gd2.ts`)

**Files:**
- Create: `apps/api/prisma/seed-gd2.ts`
- Modify: `apps/api/prisma/seed.ts`
- Modify: `apps/api/tsconfig.json`, `apps/api/package.json` (lint)
- Test: `apps/api/test/db/seed-gd2.db-spec.ts`

**Interfaces:**
- Consumes: models của Task 1; đầu sách `GT1`, `GT2` do `seedCatalog()` tạo trước.
- Produces: `seedSmartLibrary(prisma: PrismaClient): Promise<SmartLibrarySeedSummary>`; SV mẫu `sv.d@dt06.test` / `SV004`.

- [ ] **Step 1: Viết test seed (sẽ hỏng)** — `apps/api/test/db/seed-gd2.db-spec.ts`

```ts
import { randomUUID } from 'node:crypto';
import { seedSmartLibrary } from '../../prisma/seed-gd2';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createTestPrisma, createTitle, resetDb } from './db-helpers';

async function studentWithCode(prisma: PrismaService, studentCode: string) {
  return prisma.user.create({
    data: { id: randomUUID(), email: `${studentCode.toLowerCase()}@dt06.test`, fullName: studentCode, role: 'SV', studentCode },
  });
}

describe('GĐ2 – seed dữ liệu nền (CSDL thật)', () => {
  let prisma: PrismaService;
  let svD: { id: string };
  let svB: { id: string };

  beforeAll(async () => {
    prisma = createTestPrisma();
    await resetDb(prisma);
    svB = await studentWithCode(prisma, 'SV002');
    svD = await studentWithCode(prisma, 'SV004');
    await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    await createTitle(prisma, 'GT2', 'Giải tích 2', 3);
    await seedSmartLibrary(prisma);
  });
  afterAll(() => prisma.$disconnect());

  it('loads about 30 courses with prerequisites', async () => {
    expect(await prisma.course.count()).toBeGreaterThanOrEqual(30);
    const gt2 = await prisma.course.findFirstOrThrow({
      where: { name: 'Giải tích 2' },
      include: { prerequisites: { include: { prerequisite: true } } },
    });
    expect(gt2.prerequisites.map((p) => p.prerequisite.name)).toContain('Giải tích 1');
  });

  it('gives demo student D all four progress states and a weak prerequisite under 6.5', async () => {
    const rows = await prisma.studentCourseProgress.findMany({ where: { userId: svD.id }, include: { course: true } });
    expect(new Set(rows.map((r) => r.status))).toEqual(new Set(['DaHoc', 'DangHoc', 'KyToi', 'SauNay']));
    expect(rows.find((r) => r.course.name === 'Xác suất thống kê')).toMatchObject({ status: 'DaHoc', score: 5 });
    expect(rows.find((r) => r.course.name === 'Giải tích 2')?.status).toBe('KyToi');
    expect(rows.filter((r) => r.status !== 'DaHoc').every((r) => r.score === null)).toBe(true);
  });

  it('marks student B as currently studying Giải tích 1 (for TM-05)', async () => {
    const row = await prisma.studentCourseProgress.findFirst({ where: { userId: svB.id, course: { name: 'Giải tích 1' } } });
    expect(row?.status).toBe('DangHoc');
  });

  it('links courses to titles with the main textbook and adds soft-copy links', async () => {
    const gt2 = await prisma.course.findFirstOrThrow({ where: { name: 'Giải tích 2' }, include: { materials: { include: { title: true } } } });
    expect(gt2.materials.find((m) => m.title.code === 'GT2')?.kind).toBe('GiaoTrinhChinh');
    const soft = await prisma.title.findMany({ where: { softCopyUrl: { not: null } } });
    expect(soft.length).toBeGreaterThanOrEqual(3);
    expect(soft.every((t) => t.softCopyUrl!.startsWith('https://'))).toBe(true);
    const noCopies = await prisma.title.findUniqueOrThrow({ where: { code: 'BTGT2' }, include: { copies: true } });
    expect(noCopies.copies).toHaveLength(0);
    expect(noCopies.softCopyUrl).not.toBeNull();
  });

  it('can run again without duplicating anything', async () => {
    const before = await Promise.all([
      prisma.course.count(),
      prisma.coursePrerequisite.count(),
      prisma.courseMaterial.count(),
      prisma.studentCourseProgress.count(),
      prisma.title.count(),
      prisma.copy.count(),
    ]);
    await seedSmartLibrary(prisma);
    const after = await Promise.all([
      prisma.course.count(),
      prisma.coursePrerequisite.count(),
      prisma.courseMaterial.count(),
      prisma.studentCourseProgress.count(),
      prisma.title.count(),
      prisma.copy.count(),
    ]);
    expect(after).toEqual(before);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/api test:db -- seed-gd2`
Expected: FAIL, `Cannot find module '../../prisma/seed-gd2'`.

- [ ] **Step 3: Viết `apps/api/prisma/seed-gd2.ts`**

```ts
/**
 * Dữ liệu nền GĐ2 – Thư viện thông minh (#24, SRS §5): chương trình đào tạo 1 ngành (~30 môn có tiên quyết),
 * đầu sách bổ sung, liên kết môn – học liệu, link bản mềm, lộ trình và bảng điểm của SV mẫu.
 * Chạy lại nhiều lần không trùng. Không đụng đầu sách GT1 / GT2 của GĐ1 ngoài việc liên kết môn.
 */
import { PrismaClient, type CourseProgressStatus, type MaterialKind } from '@prisma/client';
import { formatCopyBarcode } from '@dt06/shared';

const SOFT_COPY_BASE = 'https://example.org/dt06/ban-mem';

/** [mã môn, tên môn, mã các môn tiên quyết] */
const COURSES: [string, string, string[]][] = [
  ['MA101', 'Giải tích 1', []],
  ['MA102', 'Giải tích 2', ['MA101']],
  ['MA103', 'Đại số tuyến tính', []],
  ['MA104', 'Toán rời rạc', []],
  ['MA201', 'Xác suất thống kê', ['MA101']],
  ['IT101', 'Nhập môn lập trình', []],
  ['IT102', 'Lập trình hướng đối tượng', ['IT101']],
  ['IT201', 'Cấu trúc dữ liệu và giải thuật', ['IT102', 'MA104']],
  ['IT202', 'Cơ sở dữ liệu', ['MA104']],
  ['IT203', 'Kiến trúc máy tính', []],
  ['IT204', 'Hệ điều hành', ['IT203']],
  ['IT205', 'Mạng máy tính', ['IT204']],
  ['IT206', 'Thiết kế web', []],
  ['IT301', 'Lập trình web', ['IT102', 'IT202']],
  ['SE201', 'Nhập môn kỹ thuật phần mềm', ['IT102']],
  ['SE301', 'Phân tích yêu cầu phần mềm', ['SE201']],
  ['SE302', 'Thiết kế phần mềm', ['SE301', 'IT201']],
  ['SE303', 'Kiểm thử phần mềm', ['SE201']],
  ['SE304', 'Quản lý dự án phần mềm', ['SE201']],
  ['AI301', 'Nhập môn trí tuệ nhân tạo', ['IT201', 'MA201']],
  ['AI302', 'Học máy', ['AI301', 'MA103']],
  ['AI401', 'Học sâu', ['AI302']],
  ['IT302', 'Internet vạn vật', ['IT101']],
  ['IT303', 'An toàn thông tin', ['IT205']],
  ['IT304', 'Điện toán đám mây', ['IT205']],
  ['IT305', 'Kho dữ liệu', ['IT202']],
  ['PH101', 'Triết học Mác – Lênin', []],
  ['PH102', 'Kinh tế chính trị Mác – Lênin', ['PH101']],
  ['BU101', 'Khởi nghiệp', []],
  ['SE499', 'Đồ án tốt nghiệp', ['SE302', 'SE303', 'SE304']],
];

/** Đầu sách GĐ2 bổ sung: [mã, tên, tác giả, số bản, có bản mềm]. */
const TITLES: [string, string, string | null, number, boolean][] = [
  ['GTOT', 'Giải tích – Ôn tập cơ bản', 'Bộ môn Toán', 2, true],
  ['BTGT2', 'Bài tập Giải tích 2', 'Bộ môn Toán', 0, true],
  ['XSTK', 'Xác suất thống kê', 'Bộ môn Toán', 2, false],
  ['BTXS', 'Bài tập Xác suất thống kê', 'Bộ môn Toán', 1, true],
  ['DSTT', 'Đại số tuyến tính', 'Bộ môn Toán', 2, false],
  ['TRR', 'Toán rời rạc', 'Bộ môn Toán', 2, false],
  ['LTC', 'Nhập môn lập trình C', 'Bộ môn Công nghệ phần mềm', 3, false],
  ['OOP', 'Lập trình hướng đối tượng với Java', 'Bộ môn Công nghệ phần mềm', 2, false],
  ['CTDL', 'Cấu trúc dữ liệu và giải thuật', 'Bộ môn Khoa học máy tính', 2, true],
  ['CSDL', 'Cơ sở dữ liệu', 'Bộ môn Hệ thống thông tin', 2, false],
  ['HDH', 'Hệ điều hành', 'Bộ môn Mạng và hệ thống', 2, false],
  ['MMT', 'Mạng máy tính', 'Bộ môn Mạng và hệ thống', 2, false],
  ['KTPM', 'Kỹ thuật phần mềm', 'Bộ môn Công nghệ phần mềm', 2, false],
  ['TTNT', 'Trí tuệ nhân tạo', 'Bộ môn Khoa học máy tính', 1, false],
  ['HMCB', 'Học máy cơ bản', 'Bộ môn Khoa học máy tính', 1, true],
  ['ATTT', 'An toàn thông tin', 'Bộ môn Mạng và hệ thống', 1, false],
];

/** [mã môn, mã đầu sách, loại]. GT1 / GT2 là đầu sách GĐ1. */
const MATERIALS: [string, string, MaterialKind][] = [
  ['MA101', 'GT1', 'GiaoTrinhChinh'],
  ['MA101', 'GTOT', 'ThamKhao'],
  ['MA102', 'GT2', 'GiaoTrinhChinh'],
  ['MA102', 'BTGT2', 'ThamKhao'],
  ['MA103', 'DSTT', 'GiaoTrinhChinh'],
  ['MA104', 'TRR', 'GiaoTrinhChinh'],
  ['MA201', 'XSTK', 'GiaoTrinhChinh'],
  ['MA201', 'BTXS', 'ThamKhao'],
  ['IT101', 'LTC', 'GiaoTrinhChinh'],
  ['IT102', 'OOP', 'GiaoTrinhChinh'],
  ['IT201', 'CTDL', 'GiaoTrinhChinh'],
  ['IT202', 'CSDL', 'GiaoTrinhChinh'],
  ['IT204', 'HDH', 'GiaoTrinhChinh'],
  ['IT205', 'MMT', 'GiaoTrinhChinh'],
  ['SE201', 'KTPM', 'GiaoTrinhChinh'],
  ['SE301', 'KTPM', 'ThamKhao'],
  ['AI301', 'TTNT', 'GiaoTrinhChinh'],
  ['AI302', 'HMCB', 'GiaoTrinhChinh'],
  ['AI302', 'XSTK', 'ThamKhao'],
  ['AI302', 'DSTT', 'ThamKhao'],
  ['IT303', 'ATTT', 'GiaoTrinhChinh'],
];

/** Lộ trình – bảng điểm theo mã SV: [mã môn, kỳ, tình trạng, điểm]. */
const PROGRESS: Record<string, [string, string, CourseProgressStatus, number | null][]> = {
  // SV D – kịch bản demo §10 bước 7: kỳ tới học Giải tích 2, Xác suất 5.0.
  SV004: [
    ['MA101', '2025-1', 'DaHoc', 7.5],
    ['MA104', '2025-1', 'DaHoc', 8],
    ['IT101', '2025-1', 'DaHoc', 7],
    ['MA201', '2025-2', 'DaHoc', 5],
    ['MA103', '2025-2', 'DaHoc', 6],
    ['IT102', '2025-2', 'DaHoc', 8.5],
    ['IT201', '2026-1', 'DangHoc', null],
    ['IT202', '2026-1', 'DangHoc', null],
    ['MA102', '2026-2', 'KyToi', null],
    ['AI301', '2026-2', 'KyToi', null],
    ['AI302', '2027-1', 'SauNay', null],
    ['AI401', '2027-2', 'SauNay', null],
  ],
  // SV B – đang học Giải tích 1 (nhãn tham khảo TM-05 khi B chờ GT1 ở demo GĐ1).
  SV002: [
    ['IT101', '2025-2', 'DaHoc', 7],
    ['MA101', '2026-1', 'DangHoc', null],
    ['MA102', '2026-2', 'KyToi', null],
  ],
};

export interface SmartLibrarySeedSummary {
  courses: number;
  titles: number;
  materials: number;
  students: number;
}

export async function seedSmartLibrary(prisma: PrismaClient): Promise<SmartLibrarySeedSummary> {
  const courseIds = new Map<string, string>();
  for (const [code, name] of COURSES) {
    const c = await prisma.course.upsert({ where: { code }, update: { name }, create: { code, name }, select: { id: true } });
    courseIds.set(code, c.id);
  }
  await prisma.coursePrerequisite.createMany({
    data: COURSES.flatMap(([code, , prereqs]) =>
      prereqs.map((p) => ({ courseId: courseIds.get(code)!, prerequisiteId: courseIds.get(p)! })),
    ),
    skipDuplicates: true,
  });

  for (const [code, name, author, copies, soft] of TITLES) {
    const softCopyUrl = soft ? `${SOFT_COPY_BASE}/${code.toLowerCase()}` : null;
    const t = await prisma.title.upsert({
      where: { code },
      update: { name, author, softCopyUrl },
      create: { code, name, author, softCopyUrl },
      select: { id: true },
    });
    if (copies > 0) {
      await prisma.copy.createMany({
        data: Array.from({ length: copies }, (_, i) => ({ barcode: formatCopyBarcode(code, i + 1), titleId: t.id })),
        skipDuplicates: true,
      });
    }
  }

  const titleCodes = [...new Set(MATERIALS.map(([, t]) => t))];
  const titles = await prisma.title.findMany({ where: { code: { in: titleCodes } }, select: { id: true, code: true } });
  const titleIds = new Map(titles.map((t) => [t.code, t.id]));
  const materials = MATERIALS.filter(([, t]) => titleIds.has(t)).map(([c, t, kind]) => ({
    courseId: courseIds.get(c)!,
    titleId: titleIds.get(t)!,
    kind,
  }));
  await prisma.courseMaterial.createMany({ data: materials, skipDuplicates: true });

  let students = 0;
  for (const [studentCode, rows] of Object.entries(PROGRESS)) {
    const user = await prisma.user.findUnique({ where: { studentCode }, select: { id: true } });
    if (!user) continue;
    students += 1;
    for (const [course, term, status, score] of rows) {
      const courseId = courseIds.get(course)!;
      await prisma.studentCourseProgress.upsert({
        where: { userId_courseId: { userId: user.id, courseId } },
        update: { term, status, score },
        create: { userId: user.id, courseId, term, status, score },
      });
    }
  }
  return { courses: COURSES.length, titles: TITLES.length, materials: materials.length, students };
}
```

- [ ] **Step 4: Chạy test seed**

Run: `pnpm --filter @dt06/api test:db -- seed-gd2`
Expected: 5 passed.

- [ ] **Step 5: Nối vào `seed.ts`, thêm SV D**

`apps/api/prisma/seed.ts`:

```ts
import { seedSmartLibrary } from './seed-gd2';
```

Thêm vào `ACCOUNTS` (sau SV003):

```ts
  { email: 'sv.d@dt06.test', fullName: 'Phạm Thị D', role: 'SV', studentCode: 'SV004' },
```

Trong `main()`, sau `await seedCatalog();`:

```ts
  const gd2 = await seedSmartLibrary(prisma);
  console.log(`  ✓ GĐ2: ${gd2.courses} môn, ${gd2.titles} đầu sách bổ sung, ${gd2.materials} liên kết môn – học liệu, lộ trình ${gd2.students} SV`);
```

Sửa chú thích đầu file: thêm dòng ` * - GĐ2: môn học, lộ trình SV mẫu, liên kết môn – học liệu, link bản mềm (prisma/seed-gd2.ts)`.

`apps/api/tsconfig.json`: `"include": ["src", "test", "prisma/seed.ts", "prisma/seed-gd2.ts"]`.

`apps/api/package.json`: `"lint": "eslint src test prisma/seed.ts prisma/seed-gd2.ts"`.

- [ ] **Step 6: Chạy toàn bộ**

Run: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`
Expected: xanh hết.

- [ ] **Step 7: Commit**

```bash
git add apps/api/prisma/seed-gd2.ts apps/api/prisma/seed.ts apps/api/tsconfig.json apps/api/package.json apps/api/test/db/seed-gd2.db-spec.ts
git commit -m "feat(db): seed courses, student progress, course materials and soft-copy links"
```

---

### Task 3: Hoàn tất #24 – merge vào `dev`, áp lên Supabase

- [ ] **Step 1: Đồng bộ `dev`, chạy lại**

```bash
git pull origin dev
pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build
```

Có conflict thì tự xử lý (thường ở `schema.prisma`, `seed.ts`), chạy lại cho xanh.

- [ ] **Step 2: Kiểm tác giả, push, merge**

```bash
git log -5 --format=full
git push -u origin feature/gd2-data
git checkout dev && git pull origin dev
git merge --no-ff feature/gd2-data -m "Merge branch 'feature/gd2-data' into dev"
git log -5 --format=full
git push origin dev
git branch -d feature/gd2-data && git push origin --delete feature/gd2-data
```

Expected: không dòng `Co-Authored-By`, tác giả là git user của máy.

- [ ] **Step 3: Áp migration + seed lên Supabase chính** (chỉ người giữ vai trò migrator chạy, báo nhóm trước vì đồng nghiệp dùng chung DB)

```bash
pnpm db:migrate
pnpm db:seed
```

Expected: `1 migration applied` (`20261203000100_smart_library_gd2`); seed in `✓ GĐ2: 30 môn, 16 đầu sách bổ sung, 21 liên kết …, lộ trình 2 SV` và `✓ SV sv.d@dt06.test`.

- [ ] **Step 4: Đóng #24** — bình luận trên issue: tên bảng, enum (Q1), SV D, BTGT2 (Q3); đóng issue.

---

## Phần B: #26 trên nhánh `feature/tm-02-next-term`

### Task 4: `RecommendationsService` – luật BR-15

**Files:**
- Modify: `packages/shared/src/smart-library.ts`
- Create: `apps/api/src/recommendations/recommendations.service.ts`
- Test: `apps/api/test/db/recommendations.db-spec.ts`

**Interfaces:**
- Consumes: `RequestsService.titleStates(userId, titleIds): Promise<Map<string, MyTitleState>>`, `SystemConfigService.reviewScoreThreshold()`.
- Produces: `RecommendationsService.nextTerm(userId: string): Promise<NextTermRecommendations>` và các kiểu:

```ts
export interface NextTermItem {
  title: { id: string; code: string; name: string; author: string | null };
  kind: MaterialKind;
  /** true khi là học liệu của môn tiên quyết điểm dưới ngưỡng ("Nên ôn"). */
  isReview: boolean;
  /** VD "Môn kỳ tới: Giải tích 2". */
  reason: string;
  availableCopies: number;
  totalCopies: number;
  waitingCount: number;
  softCopyUrl: string | null;
}
export interface NextTermGroup {
  course: { id: string; code: string; name: string };
  items: NextTermItem[];
}
export interface NextTermRecommendations {
  /** SV có ít nhất một môn kỳ tới. */
  hasUpcoming: boolean;
  reviewThreshold: number;
  groups: NextTermGroup[];
}
```

- [ ] **Step 1: Tạo nhánh**

```bash
git checkout dev && git pull origin dev
git checkout -b feature/tm-02-next-term
```

- [ ] **Step 2: Thêm kiểu vào `packages/shared/src/smart-library.ts`** (khối `NextTermItem`, `NextTermGroup`, `NextTermRecommendations` ở mục Interfaces ngay trên, nối sau `MaterialKind`; thêm `import type` không cần vì `MaterialKind` cùng file). Rồi `pnpm --filter @dt06/shared build`.

- [ ] **Step 3: Viết test DB (sẽ hỏng)** — `apps/api/test/db/recommendations.db-spec.ts`

```ts
import type { NextTermRecommendations } from '@dt06/shared';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RecommendationsService } from '../../src/recommendations/recommendations.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('TM-02 / BR-15 – gợi ý học liệu trước kỳ (CSDL thật)', () => {
  let prisma: PrismaService;
  let service: RecommendationsService;
  const course = (code: string, name: string) => prisma.course.create({ data: { code, name } });

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
    const config = new SystemConfigService(prisma);
    service = new RecommendationsService(prisma, config, new RequestsService(prisma, config, {} as never));
  });
  afterAll(() => prisma.$disconnect());

  /** SV kỳ tới học Giải tích 2 (tiên quyết Giải tích 1, điểm `gt1Score`) và Trí tuệ nhân tạo (tiên quyết Xác suất 5.0). */
  async function scenario(gt1Score = 7.5) {
    const sv = await createStudent(prisma, 'D');
    const gt1 = await course('MA101', 'Giải tích 1');
    const gt2 = await course('MA102', 'Giải tích 2');
    const xs = await course('MA201', 'Xác suất thống kê');
    const ai = await course('AI301', 'Trí tuệ nhân tạo');
    await prisma.coursePrerequisite.createMany({
      data: [
        { courseId: gt2.id, prerequisiteId: gt1.id },
        { courseId: ai.id, prerequisiteId: xs.id },
      ],
    });
    const tGt1 = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const tGt2 = await createTitle(prisma, 'GT2', 'Giải tích 2', 3);
    const tBt = await createTitle(prisma, 'BTGT2', 'Bài tập Giải tích 2', 0);
    await prisma.title.update({ where: { id: tBt.id }, data: { softCopyUrl: 'https://example.org/btgt2' } });
    const tXs = await createTitle(prisma, 'XSTK', 'Xác suất thống kê', 2);
    const tAi = await createTitle(prisma, 'TTNT', 'Trí tuệ nhân tạo', 1);
    await prisma.courseMaterial.createMany({
      data: [
        { courseId: gt1.id, titleId: tGt1.id, kind: 'GiaoTrinhChinh' },
        { courseId: gt2.id, titleId: tBt.id, kind: 'ThamKhao' },
        { courseId: gt2.id, titleId: tGt2.id, kind: 'GiaoTrinhChinh' },
        { courseId: xs.id, titleId: tXs.id, kind: 'GiaoTrinhChinh' },
        { courseId: ai.id, titleId: tAi.id, kind: 'GiaoTrinhChinh' },
        { courseId: ai.id, titleId: tGt2.id, kind: 'ThamKhao' },
      ],
    });
    await prisma.studentCourseProgress.createMany({
      data: [
        { userId: sv.id, courseId: gt1.id, term: '2025-1', status: 'DaHoc', score: gt1Score },
        { userId: sv.id, courseId: xs.id, term: '2025-2', status: 'DaHoc', score: 5 },
        { userId: sv.id, courseId: gt2.id, term: '2026-2', status: 'KyToi' },
        { userId: sv.id, courseId: ai.id, term: '2026-2', status: 'KyToi' },
      ],
    });
    return { sv, titles: { tGt1, tGt2, tBt, tXs, tAi } };
  }
  const codes = (r: NextTermRecommendations) => r.groups.map((g) => [g.course.name, g.items.map((i) => i.title.code)]);

  it('groups materials by upcoming course with the main textbook first and gives the reason', async () => {
    const { sv } = await scenario();
    const res = await service.nextTerm(sv.id);
    expect(res.hasUpcoming).toBe(true);
    expect(codes(res)).toEqual([
      ['Giải tích 2', ['GT2', 'BTGT2']],
      ['Trí tuệ nhân tạo', ['TTNT', 'XSTK']],
    ]);
    expect(res.groups[0].items[0]).toMatchObject({
      kind: 'GiaoTrinhChinh',
      isReview: false,
      reason: 'Môn kỳ tới: Giải tích 2',
      availableCopies: 3,
      totalCopies: 3,
      waitingCount: 0,
      softCopyUrl: null,
    });
    expect(res.groups[0].items[1]).toMatchObject({ kind: 'ThamKhao', totalCopies: 0, softCopyUrl: 'https://example.org/btgt2' });
  });

  it('suggests review material for a prerequisite scored under 6.5, labelled with the score', async () => {
    const { sv } = await scenario();
    const review = (await service.nextTerm(sv.id)).groups[1].items.find((i) => i.title.code === 'XSTK');
    expect(review).toMatchObject({ isReview: true, reason: 'Nên ôn Xác suất thống kê (điểm 5,0) – tiên quyết của Trí tuệ nhân tạo' });
  });

  it('adds no review material for a prerequisite passed at 6.5 or more', async () => {
    const { sv } = await scenario(6.5);
    const all = (await service.nextTerm(sv.id)).groups.flatMap((g) => g.items);
    expect(all.find((i) => i.title.code === 'GT1')).toBeUndefined();
  });

  it('uses the configured threshold', async () => {
    const { sv } = await scenario(7.5);
    await prisma.systemConfig.create({ data: { key: 'reviewScoreThreshold', value: 8 } });
    const res = await service.nextTerm(sv.id);
    expect(res.reviewThreshold).toBe(8);
    expect(res.groups[0].items.find((i) => i.title.code === 'GT1')).toMatchObject({ isReview: true });
  });

  it('lists a title linked to two upcoming courses only once', async () => {
    const { sv } = await scenario();
    const all = (await service.nextTerm(sv.id)).groups.flatMap((g) => g.items.map((i) => i.title.code));
    expect(all.filter((c) => c === 'GT2')).toHaveLength(1);
  });

  it('leaves out titles the student is waiting for or borrowing', async () => {
    const { sv, titles } = await scenario();
    await prisma.borrowRequest.create({
      data: { userId: sv.id, titleId: titles.tGt2.id, status: 'DangCho', activeKey: `${sv.id}:${titles.tGt2.id}` },
    });
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: titles.tAi.id } });
    await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangMuon' } });
    const done = await prisma.borrowRequest.create({ data: { userId: sv.id, titleId: titles.tAi.id, status: 'DaNhan', copyId: copy.id } });
    await prisma.loan.create({ data: { requestId: done.id, copyId: copy.id, userId: sv.id, dueAt: new Date(Date.now() + 864e5) } });

    const all = (await service.nextTerm(sv.id)).groups.flatMap((g) => g.items.map((i) => i.title.code));
    expect(all).not.toContain('GT2');
    expect(all).not.toContain('TTNT');
  });

  it('reports no upcoming course for a student without a roadmap', async () => {
    const sv = await createStudent(prisma, 'Mới');
    expect(await service.nextTerm(sv.id)).toEqual({ hasUpcoming: false, reviewThreshold: 6.5, groups: [] });
  });
});
```

- [ ] **Step 4: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/api test:db -- recommendations`
Expected: FAIL, `Cannot find module '../../src/recommendations/recommendations.service'`.

- [ ] **Step 5: Viết `apps/api/src/recommendations/recommendations.service.ts`**

```ts
import { Injectable } from '@nestjs/common';
import { Prisma, type MaterialKind } from '@prisma/client';
import type { NextTermGroup, NextTermItem, NextTermRecommendations } from '@dt06/shared';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';

interface CountRow {
  id: string;
  available: bigint;
  total: bigint;
  waiting: bigint;
}

type Material = {
  courseId: string;
  kind: MaterialKind;
  title: { id: string; code: string; name: string; author: string | null; softCopyUrl: string | null };
};

const KIND_ORDER: Record<MaterialKind, number> = { GiaoTrinhChinh: 0, ThamKhao: 1 };
const byKindThenName = (a: Material, b: Material) =>
  KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.title.name.localeCompare(b.title.name, 'vi');
const formatScore = (score: number) => score.toFixed(1).replace('.', ',');

@Injectable()
export class RecommendationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    private readonly requests: RequestsService,
  ) {}

  /**
   * TM-02 / BR-15: (a) học liệu các môn kỳ tới, giáo trình chính trước; (b) học liệu môn tiên quyết
   * SV đạt dưới ngưỡng, nhãn "Nên ôn". Bỏ đầu sách SV đang chờ / được giữ / đang mượn; mỗi đầu sách một lần.
   */
  async nextTerm(userId: string): Promise<NextTermRecommendations> {
    const reviewThreshold = await this.config.reviewScoreThreshold();
    const progress = await this.prisma.studentCourseProgress.findMany({
      where: { userId },
      select: { courseId: true, status: true, score: true, course: { select: { id: true, code: true, name: true } } },
    });
    const upcoming = progress
      .filter((p) => p.status === 'KyToi')
      .sort((a, b) => a.course.name.localeCompare(b.course.name, 'vi'));
    if (upcoming.length === 0) return { hasUpcoming: false, reviewThreshold, groups: [] };

    const weak = new Map(
      progress.filter((p) => p.status === 'DaHoc' && p.score !== null && p.score < reviewThreshold).map((p) => [p.courseId, p]),
    );
    const prereqs = weak.size
      ? await this.prisma.coursePrerequisite.findMany({
          where: { courseId: { in: upcoming.map((u) => u.courseId) }, prerequisiteId: { in: [...weak.keys()] } },
          select: { courseId: true, prerequisiteId: true },
        })
      : [];
    const materials: Material[] = await this.prisma.courseMaterial.findMany({
      where: { courseId: { in: [...upcoming.map((u) => u.courseId), ...prereqs.map((p) => p.prerequisiteId)] } },
      select: { courseId: true, kind: true, title: { select: { id: true, code: true, name: true, author: true, softCopyUrl: true } } },
    });
    const titleIds = [...new Set(materials.map((m) => m.title.id))];
    const [states, counts] = await Promise.all([this.requests.titleStates(userId, titleIds), this.copyCounts(titleIds)]);

    const seen = new Set<string>();
    const groups: NextTermGroup[] = [];
    for (const u of upcoming) {
      const items: NextTermItem[] = [];
      const add = (m: Material, isReview: boolean, reason: string) => {
        const state = states.get(m.title.id);
        if (seen.has(m.title.id) || state?.borrowing || state?.request) return;
        seen.add(m.title.id);
        const { softCopyUrl, ...title } = m.title;
        const c = counts.get(m.title.id);
        items.push({
          title,
          kind: m.kind,
          isReview,
          reason,
          availableCopies: Number(c?.available ?? 0),
          totalCopies: Number(c?.total ?? 0),
          waitingCount: Number(c?.waiting ?? 0),
          softCopyUrl,
        });
      };
      for (const m of materials.filter((x) => x.courseId === u.courseId).sort(byKindThenName)) {
        add(m, false, `Môn kỳ tới: ${u.course.name}`);
      }
      for (const p of prereqs.filter((x) => x.courseId === u.courseId)) {
        const w = weak.get(p.prerequisiteId)!;
        const reason = `Nên ôn ${w.course.name} (điểm ${formatScore(w.score!)}) – tiên quyết của ${u.course.name}`;
        for (const m of materials.filter((x) => x.courseId === p.prerequisiteId).sort(byKindThenName)) add(m, true, reason);
      }
      if (items.length) groups.push({ course: u.course, items });
    }
    return { hasUpcoming: true, reviewThreshold, groups };
  }

  /** Bản có thể giữ ngay (Sẵn sàng + Chờ về kệ, như SV-01), tổng bản, số người Đang chờ. */
  private async copyCounts(titleIds: string[]): Promise<Map<string, CountRow>> {
    if (titleIds.length === 0) return new Map();
    const ids = Prisma.join(titleIds.map((id) => Prisma.sql`${id}::uuid`));
    const rows = await this.prisma.$queryRaw<CountRow[]>`
      SELECT t.id,
        (SELECT count(*) FROM copies c WHERE c.title_id = t.id AND c.status IN ('SanSang', 'ChoVeKe')) AS available,
        (SELECT count(*) FROM copies c WHERE c.title_id = t.id) AS total,
        (SELECT count(*) FROM borrow_requests r WHERE r.title_id = t.id AND r.status = 'DangCho') AS waiting
      FROM titles t WHERE t.id IN (${ids})`;
    return new Map(rows.map((r) => [r.id, r]));
  }
}
```

- [ ] **Step 6: Chạy test**

Run: `pnpm --filter @dt06/api test:db -- recommendations`
Expected: 7 passed.

- [ ] **Step 7: Commit**

```bash
git add packages/shared/src/smart-library.ts apps/api/src/recommendations/recommendations.service.ts apps/api/test/db/recommendations.db-spec.ts
git commit -m "feat(api): compute next-term material suggestions from roadmap and grades (BR-15)"
```

---

### Task 5: API `GET /recommendations/next-term`

**Files:**
- Create: `apps/api/src/recommendations/recommendations.controller.ts`, `recommendations.module.ts`
- Modify: `apps/api/src/app.module.ts`
- Test: `apps/api/test/recommendations.e2e-spec.ts`

**Interfaces:**
- Consumes: `RecommendationsService.nextTerm`.
- Produces: `GET /recommendations/next-term` → `NextTermRecommendations` (chỉ SV; NV → 403 `AUTH_FORBIDDEN_ROLE`).

- [ ] **Step 1: Viết test e2e (sẽ hỏng)** — `apps/api/test/recommendations.e2e-spec.ts`

```ts
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { RecommendationsService } from '../src/recommendations/recommendations.service';
import { createPrismaMock, createTestApp } from './create-test-app';
import { authHeader } from './jwt';

const sv = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.d@dt06.test', fullName: 'Phạm Thị D', role: 'SV', studentCode: 'SV004' };
const nv = { id: '99999999-9999-4999-8999-999999999999', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null };

describe('GET /recommendations/next-term (TM-02) – quyền', () => {
  let app: INestApplication;
  const payload = { hasUpcoming: false, reviewThreshold: 6.5, groups: [] };

  beforeAll(async () => {
    const prisma = createPrismaMock();
    const users = new Map([sv, nv].map((u) => [u.id, u]));
    prisma.user.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => users.get(where.id) ?? null);
    ({ app } = await createTestApp(prisma));
    jest.spyOn(app.get(RecommendationsService), 'nextTerm').mockResolvedValue(payload);
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('requires sign-in', () => http().get('/recommendations/next-term').expect(401));

  it('is for students only (staff → 403)', async () => {
    const res = await http().get('/recommendations/next-term').set(await authHeader(nv.id)).expect(403);
    expect(res.body.code).toBe('AUTH_FORBIDDEN_ROLE');
  });

  it('returns the suggestions of the signed-in student', async () => {
    const res = await http().get('/recommendations/next-term').set(await authHeader(sv.id)).expect(200);
    expect(res.body).toEqual(payload);
    expect(app.get(RecommendationsService).nextTerm).toHaveBeenCalledWith(sv.id);
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/api test:e2e -- recommendations`
Expected: FAIL (`Nest could not find RecommendationsService element` hoặc 404).

- [ ] **Step 3: Controller và module**

`apps/api/src/recommendations/recommendations.controller.ts`:

```ts
import { Controller, Get } from '@nestjs/common';
import { UserRole, type NextTermRecommendations } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { RecommendationsService } from './recommendations.service';

@Controller('recommendations')
@Roles(UserRole.SV)
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationsService) {}

  /** TM-02: khối "Chuẩn bị cho kỳ tới" trên trang chủ SV (BR-15). */
  @Get('next-term')
  nextTerm(@CurrentUser() user: AuthUser): Promise<NextTermRecommendations> {
    return this.recommendations.nextTerm(user.id);
  }
}
```

`apps/api/src/recommendations/recommendations.module.ts`:

```ts
import { Module } from '@nestjs/common';
import { RequestsModule } from '../requests/requests.module';
import { RecommendationsController } from './recommendations.controller';
import { RecommendationsService } from './recommendations.service';

@Module({
  imports: [RequestsModule],
  controllers: [RecommendationsController],
  providers: [RecommendationsService],
  exports: [RecommendationsService],
})
export class RecommendationsModule {}
```

`apps/api/src/app.module.ts`: import `RecommendationsModule` và thêm vào `imports` sau `HistoryLookupModule`.

- [ ] **Step 4: Chạy test**

Run: `pnpm --filter @dt06/api test:e2e -- recommendations`
Expected: 3 passed.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/recommendations apps/api/src/app.module.ts apps/api/test/recommendations.e2e-spec.ts
git commit -m "feat(api): expose next-term suggestions to students"
```

---

### Task 6: Khối "Chuẩn bị cho kỳ tới" trên `/student`

**Files:**
- Create: `apps/web/src/components/student/NextTermBlock.tsx`
- Modify: `apps/web/src/pages/student/SearchPage.tsx` (prop `intro`)
- Modify: `apps/web/src/pages/student/StudentSearchPage.tsx`
- Test: `apps/web/src/components/student/NextTermBlock.spec.tsx`, `apps/web/src/pages/student/StudentSearchPage.spec.tsx`

**Interfaces:**
- Consumes: `GET /recommendations/next-term`; `renderAction(item: TitleSearchItem)` sẵn có trong `StudentSearchPage` (mở modal gửi yêu cầu / xếp hàng).
- Produces: `NextTermBlock({ reloadKey, renderAction })`; `SearchPageProps.intro?: ReactNode` (chỉ hiện khi ô tìm kiếm trống).

- [ ] **Step 1: Viết test component (sẽ hỏng)** — `apps/web/src/components/student/NextTermBlock.spec.tsx`

```tsx
import { render, screen, within } from '@testing-library/react';
import type { NextTermRecommendations, TitleSearchItem } from '@dt06/shared';
import { NextTermBlock } from './NextTermBlock';

const get = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  getErrorMessage: () => 'lỗi',
}));

const item = (code: string, name: string, extra: Partial<NextTermRecommendations['groups'][0]['items'][0]> = {}) => ({
  title: { id: `id-${code}`, code, name, author: null },
  kind: 'GiaoTrinhChinh' as const,
  isReview: false,
  reason: 'Môn kỳ tới: Giải tích 2',
  availableCopies: 2,
  totalCopies: 3,
  waitingCount: 0,
  softCopyUrl: null,
  ...extra,
});

const data: NextTermRecommendations = {
  hasUpcoming: true,
  reviewThreshold: 6.5,
  groups: [
    {
      course: { id: 'c1', code: 'MA102', name: 'Giải tích 2' },
      items: [
        item('GT2', 'Giải tích 2'),
        item('BTGT2', 'Bài tập Giải tích 2', { kind: 'ThamKhao', availableCopies: 0, totalCopies: 0, softCopyUrl: 'https://example.org/x' }),
      ],
    },
    {
      course: { id: 'c2', code: 'AI301', name: 'Trí tuệ nhân tạo' },
      items: [item('XSTK', 'Xác suất thống kê', { isReview: true, reason: 'Nên ôn Xác suất thống kê (điểm 5,0) – tiên quyết của Trí tuệ nhân tạo', waitingCount: 4, availableCopies: 0 })],
    },
  ],
};

describe('NextTermBlock (TM-02)', () => {
  beforeEach(() => get.mockReset());

  it('lists suggestions grouped by course with reasons, status and the request action', async () => {
    get.mockResolvedValue({ data });
    const renderAction = vi.fn((i: TitleSearchItem) => <button>Gửi {i.code}</button>);
    render(<NextTermBlock reloadKey={0} renderAction={renderAction} />);

    expect(await screen.findByRole('heading', { name: 'Chuẩn bị cho kỳ tới' })).toBeInTheDocument();
    const gt2 = screen.getByRole('region', { name: 'Giải tích 2' });
    const rows = within(gt2).getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('Giáo trình chính');
    expect(rows[0]).toHaveTextContent('Môn kỳ tới: Giải tích 2');
    expect(rows[0]).toHaveTextContent('Còn 2/3 bản');
    expect(rows[1]).toHaveTextContent('Tham khảo');
    expect(rows[1]).toHaveTextContent('Hết bản cứng');
    expect(rows[1]).toHaveTextContent('Có bản mềm');
    const ai = screen.getByRole('region', { name: 'Trí tuệ nhân tạo' });
    expect(within(ai).getByText('Nên ôn')).toBeInTheDocument();
    expect(within(ai).getByText(/4 người đang chờ/)).toBeInTheDocument();
    expect(renderAction).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'id-GT2', code: 'GT2', name: 'Giải tích 2', availableCopies: 2, totalCopies: 3, waitingCount: 0 }),
    );
    expect(screen.getByRole('button', { name: 'Gửi XSTK' })).toBeInTheDocument();
  });

  it('says there is no roadmap when the student has no upcoming course', async () => {
    get.mockResolvedValue({ data: { hasUpcoming: false, reviewThreshold: 6.5, groups: [] } });
    render(<NextTermBlock reloadKey={0} renderAction={() => null} />);
    expect(await screen.findByText('Chưa có lộ trình kỳ tới')).toBeInTheDocument();
  });

  it('reloads when reloadKey changes', async () => {
    get.mockResolvedValue({ data });
    const { rerender } = render(<NextTermBlock reloadKey={0} renderAction={() => null} />);
    await screen.findByText('Chuẩn bị cho kỳ tới');
    rerender(<NextTermBlock reloadKey={1} renderAction={() => null} />);
    expect(get).toHaveBeenCalledTimes(2);
    expect(get).toHaveBeenLastCalledWith('/recommendations/next-term');
  });
});
```

- [ ] **Step 2: Chạy test, xác nhận hỏng**

Run: `pnpm --filter @dt06/web test -- NextTermBlock`
Expected: FAIL, `Failed to resolve import "./NextTermBlock"`.

- [ ] **Step 3: Viết `apps/web/src/components/student/NextTermBlock.tsx`**

```tsx
import { useEffect, useState, type ReactNode } from 'react';
import { Button, Card, Flex, Skeleton, Tag, Typography } from 'antd';
import type { NextTermItem, NextTermRecommendations, TitleSearchItem } from '@dt06/shared';
import { api, getErrorMessage } from '../../lib/api';
import { color, radius } from '../../theme/tokens';

export interface NextTermBlockProps {
  /** Đổi giá trị để tải lại (sau khi SV gửi yêu cầu). */
  reloadKey: number;
  /** Nút hành động giống kết quả tìm kiếm (gửi yêu cầu / xếp hàng chờ). */
  renderAction: (item: TitleSearchItem) => ReactNode;
}

const toSearchItem = (i: NextTermItem): TitleSearchItem => ({
  ...i.title,
  availableCopies: i.availableCopies,
  totalCopies: i.totalCopies,
  waitingCount: i.waitingCount,
});

function stockText(i: NextTermItem): string {
  const parts = [i.availableCopies > 0 ? `Còn ${i.availableCopies}/${i.totalCopies} bản` : 'Hết bản cứng'];
  if (i.waitingCount > 0) parts.push(`${i.waitingCount} người đang chờ`);
  if (i.softCopyUrl) parts.push('Có bản mềm');
  return parts.join(' · ');
}

/** TM-02 (BR-15): "Chuẩn bị cho kỳ tới" trên trang chủ SV. */
export function NextTermBlock({ reloadKey, renderAction }: NextTermBlockProps) {
  const [data, setData] = useState<NextTermRecommendations | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    api
      .get<NextTermRecommendations>('/recommendations/next-term')
      .then((res) => {
        if (!active) return;
        setData(res.data);
        setError(null);
      })
      .catch((err) => active && setError(getErrorMessage(err)));
    return () => {
      active = false;
    };
  }, [reloadKey, retry]);

  const card = (children: ReactNode) => (
    <Card style={{ borderRadius: radius.card, borderColor: color.line, marginBottom: 24 }} styles={{ body: { padding: 20 } }}>
      <Typography.Title level={2} style={{ fontSize: 18, marginTop: 0 }}>
        Chuẩn bị cho kỳ tới
      </Typography.Title>
      {children}
    </Card>
  );

  if (error && !data) {
    return card(
      <Flex gap={12} align="center" wrap>
        <Typography.Text type="secondary">Không tải được gợi ý: {error}</Typography.Text>
        <Button size="small" onClick={() => setRetry((n) => n + 1)}>
          Thử lại
        </Button>
      </Flex>,
    );
  }
  if (!data) return card(<Skeleton active paragraph={{ rows: 3 }} />);
  if (!data.hasUpcoming) return card(<Typography.Text type="secondary">Chưa có lộ trình kỳ tới</Typography.Text>);
  if (data.groups.length === 0) {
    return card(<Typography.Text type="secondary">Bạn đã có yêu cầu cho mọi học liệu gợi ý của kỳ tới.</Typography.Text>);
  }

  return card(
    <Flex vertical gap={20}>
      {data.groups.map((g) => (
        <section key={g.course.id} aria-label={g.course.name}>
          <Typography.Text strong style={{ fontSize: 15 }}>
            {g.course.name}
          </Typography.Text>
          <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
            {g.items.map((i) => (
              <li key={i.title.id} style={{ padding: '10px 0', borderTop: `1px solid ${color.line}` }}>
                <Flex gap={12} align="center" justify="space-between" wrap>
                  <div style={{ flex: '1 1 260px', minWidth: 0 }}>
                    <Flex gap={8} align="center" wrap>
                      <Typography.Text strong>{i.title.name}</Typography.Text>
                      <Tag>{i.kind === 'GiaoTrinhChinh' ? 'Giáo trình chính' : 'Tham khảo'}</Tag>
                      {i.isReview && <Tag color="volcano">Nên ôn</Tag>}
                    </Flex>
                    <Typography.Text type="secondary" style={{ display: 'block' }}>
                      {i.reason}
                    </Typography.Text>
                    <Typography.Text type="secondary" className="num" style={{ fontSize: 13 }}>
                      {stockText(i)}
                    </Typography.Text>
                  </div>
                  {renderAction(toSearchItem(i))}
                </Flex>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Flex>,
  );
}
```

- [ ] **Step 4: Chạy test component**

Run: `pnpm --filter @dt06/web test -- NextTermBlock`
Expected: 3 passed.

- [ ] **Step 5: Slot `intro` trong `SearchPage.tsx`**

Thêm vào `SearchPageProps`:

```ts
  /** Nội dung hiện giữa ô tìm kiếm và danh sách khi chưa gõ từ khóa (VD gợi ý trước kỳ – TM-02). */
  intro?: ReactNode;
```

Đổi chữ ký thành `export function SearchPage({ renderAction, aside, intro, reloadKey = 0 }: SearchPageProps)` và chèn ngay sau dòng `{error && <Alert … />}`:

```tsx
      {!query && intro}
```

- [ ] **Step 6: Gắn vào `StudentSearchPage.tsx`**

```tsx
import { NextTermBlock } from '../../components/student/NextTermBlock';
```

Đổi dòng `return`:

```tsx
  return (
    <SearchPage
      renderAction={renderAction}
      aside={aside}
      reloadKey={reloadKey}
      intro={<NextTermBlock reloadKey={reloadKey} renderAction={renderAction} />}
    />
  );
```

- [ ] **Step 7: Cập nhật mock trong `StudentSearchPage.spec.tsx`**

Trong `renderPage()`, thay `get.mockImplementation` bằng:

```ts
  get.mockImplementation(async (url: string) => {
    if (url === '/requests/quota') return { data: quota };
    if (url === '/recommendations/next-term') return { data: { hasUpcoming: false, reviewThreshold: 6.5, groups: [] } };
    return { data: { query: '', total: items.length, items } };
  });
```

Thêm test:

```tsx
  it('shows the next-term block on the home page before any search', async () => {
    renderPage();
    expect(await screen.findByText('Chưa có lộ trình kỳ tới')).toBeInTheDocument();
  });
```

- [ ] **Step 8: Chạy toàn bộ**

Run: `pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build`
Expected: xanh hết (các test StudentSearchPage cũ vẫn đúng).

- [ ] **Step 9: Kiểm tra bằng mắt** — `pnpm dev`, nhờ chủ tài khoản đăng nhập `sv.d@dt06.test` ở `/student`: thấy 2 nhóm "Giải tích 2", "Nhập môn trí tuệ nhân tạo"; dòng Xác suất có "Nên ôn" và lý do "điểm 5,0"; "Bài tập Giải tích 2" ghi "Hết bản cứng · Có bản mềm"; bấm "Gửi yêu cầu" trên GT2 → toast, GT2 biến khỏi khối. Đăng nhập `sv.a@dt06.test` → "Chưa có lộ trình kỳ tới". Gõ "giai tich" → khối ẩn, chỉ còn kết quả.

- [ ] **Step 10: Commit**

```bash
git add apps/web/src/components/student apps/web/src/pages/student/SearchPage.tsx apps/web/src/pages/student/StudentSearchPage.tsx apps/web/src/pages/student/StudentSearchPage.spec.tsx
git commit -m "feat(web): show next-term suggestions on the student home page (TM-02)"
```

---

### Task 7: Hoàn tất #26 và bàn giao Luồng 2

- [ ] **Step 1: Đồng bộ và chạy lại**

```bash
git pull origin dev
pnpm lint && pnpm test && pnpm --filter @dt06/api test:db && pnpm build
```

- [ ] **Step 2: Push, merge, xóa nhánh**

```bash
git log -5 --format=full
git push -u origin feature/tm-02-next-term
git checkout dev && git pull origin dev
git merge --no-ff feature/tm-02-next-term -m "Merge branch 'feature/tm-02-next-term' into dev"
git log -5 --format=full
git push origin dev
git branch -d feature/tm-02-next-term && git push origin --delete feature/tm-02-next-term
```

- [ ] **Step 3: Đóng #26, bàn giao** — bình luận trên #26 (và #27 cho @ethan2204): Luồng 1 đã ở `dev`; tên bảng / enum; `GET /recommendations/next-term`; dữ liệu SV D cho demo §10 bước 7–8; `CurriculumService` chưa có (Q4). Đóng #26, tick #24/#26 trong epic #30.

---

## Self-review

- **Phủ spec mã nhận:** mã 4 số khi Được giữ ở cả NV-01 và `releaseCopy` → Task 0.1 test 1, 3; xóa khi Đã nhận / Quá hạn nhận / Đã hủy → Task 0.1 test 2–4; người kế tiếp có mã mới → test 3; email chỉ số mã, payload có mã → test 1 + `holdReadyNotice`; số + mã vạch ở "Yêu cầu của tôi" và trang Thông báo, thông báo cũ ghi "đã hết hiệu lực" → Task 0.3; một ô quét / gõ, thẻ khớp, Enter → Task 0.2 + 0.4; mã cũ báo không còn hiệu lực → Task 0.2 test 2; nhật ký `via` → Task 0.2 test 3; hạn giữ demo 5 phút → Task 0.1 Step 4–5. Không có "Bàn giao bù", không bỏ hạn giữ (Global Constraints).
- **Thứ tự migration:** `20261203000000_pickup_code` (Phần 0) trước `20261203000100_smart_library_gd2` (Phần A).
- **Phủ spec:** #24 tiêu chí 1 → Task 1 (5 bảng + `soft_copy_url`); tiêu chí 2 → Task 2 (30 môn, tiên quyết, SV B/D, liên kết, bản mềm); tiêu chí 3 → bước "chạy toàn bộ" ở Task 1, 2, 3. #26: khối nhóm theo môn + giáo trình chính trước → Task 4 test 1, Task 6; "Nên ôn" < 6.5 cấu hình được → Task 4 test 2–4, Task 1 khóa cấu hình; lý do + tình trạng bản cứng / hàng chờ / bản mềm + nút gửi yêu cầu + loại trừ đang mượn / đang chờ → Task 4 test 1, 6, Task 6; "Chưa có lộ trình kỳ tới" → Task 4 test 7, Task 6 test 2.
- **Tên nhất quán:** `seedSmartLibrary`, `reviewScoreThreshold`, `nextTerm`, `NextTermRecommendations/Group/Item`, `intro` dùng giống nhau ở mọi task.
- **Rủi ro:** `prisma migrate diff` có thể sinh khác thứ tự câu lệnh, chỉ cần bước `--exit-code` báo không lệch. Áp migration lên Supabase dùng chung là việc ngoài máy, báo nhóm trước.
