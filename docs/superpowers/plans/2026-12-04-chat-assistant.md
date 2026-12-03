# Trợ lý học liệu dạng bong bóng chat – Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Thay trang "Hỏi trợ lý" bằng bong bóng chat chạy theo kịch bản trên dữ liệu thật (kỳ tới theo khung ngành, mỗi môn một giáo trình, 3 cuốn mỗi lần, tóm tắt, số bản còn, đặt sách), chỉ gọi AI khi không hiểu câu SV gõ hoặc khi một cuốn chưa có tóm tắt.

**Architecture:** Thêm `users.current_semester` và cột tóm tắt trên `titles`. `RecommendationsService.upcomingCourses()` là nguồn "môn kỳ tới" dùng chung cho trang Gợi ý kỳ tới và trợ lý. Module `chat` đổi thành các endpoint dữ liệu (`context`, `next-term`, `books/:id`, `search`, `understand`); luật nhận ý định chạy trước, AI (qua `LlmProvider` chuyển sang module `llm`) chỉ trả JSON ý định khi luật không khớp, và viết tóm tắt một lần cho mỗi cuốn rồi lưu vào `titles.summary`. Kịch bản hội thoại là hàm thuần ở web (`assistant/script.ts`), giao diện là bong bóng nổi trong `StudentLayout`.

**Tech Stack:** NestJS 11, Prisma 6.19, PostgreSQL (Supabase), React 19 + antd 5 + Vite, Vitest, Jest, Gemini REST.

**Spec:** `docs/superpowers/specs/2026-12-04-chat-assistant-design.md`

## Global Constraints

- Mỗi môn chỉ đề xuất một giáo trình chính; mỗi lần hiện 3 cuốn của 3 môn.
- Kỳ tới = kỳ hiện tại + 1 trong khung ngành; thiếu ngành hoặc kỳ thì dùng dòng "Kỳ tới" cũ.
- Chào, hỏi han, câu hỏi ngược, đề xuất, số bản, tóm tắt đã lưu: 0 token. AI chỉ để nhận ý định (trả JSON) và viết tóm tắt lần đầu cho cuốn chưa có (lưu lại, không viết lại).
- Chỉ lượt có gọi AI mới trừ hạn mức 20 câu/ngày; AI lỗi / quá hạn → 503 thân thiện và hoàn lượt.
- Không gửi họ tên, mã SV, email, điểm ra AI (BR-18); chỉ tên sách / tên môn. API key chỉ ở backend.
- Câu ngoài luồng: `CHAT_OUT_OF_SCOPE_ANSWER`.
- Tóm tắt do AI viết gắn nhãn "Tóm tắt do AI tạo, thư viện chưa kiểm tra"; không có màn hình NV sửa / duyệt.
- Chỉ thêm cột / bảng, không xoá dữ liệu cũ. Commit Conventional Commits tiếng Anh, không nhắc AI / Claude, không dòng Co-Authored-By.
- Tài khoản thử dùng `@dt06.test`. Không ghi Supabase thật khi chưa được người phụ trách đồng ý.

## Bắt đầu

Chỉ bắt đầu khi `feature/admin-users` đã gộp vào `dev` và người phụ trách đã báo `ethan2204`.

```powershell
git checkout dev; git pull origin dev
git checkout -b feature/chat-assistant
pnpm install
docker start dt06-testdb
```
Spec và plan này đang nằm chưa commit trong worktree; commit chúng ở Task 1.

## Cấu trúc file

| File | Trách nhiệm |
|---|---|
| `apps/api/prisma/migrations/20261206000000_assistant/migration.sql` | Cột kỳ hiện tại, cột tóm tắt |
| `apps/api/prisma/seed-assistant-demo.ts` | Sách demo theo mã môn, gán ngành / kỳ cho SV mẫu, tóm tắt mẫu (thư viện viết) |
| `packages/shared/src/assistant.ts` | Kiểu và hằng số của trợ lý, tóm tắt |
| `apps/api/src/recommendations/recommendations.service.ts` | `upcomingCourses()`, `copyCounts()` công khai |
| `apps/api/src/llm/*` | `LlmProvider` (classify, draftSummary), Gemini, `withTimeout`, `LlmModule` |
| `apps/api/src/chat/chat-text.ts` | Luật nhận ý định, che PII, bỏ dấu |
| `apps/api/src/chat/chat.service.ts`, `chat.controller.ts` | Endpoint dữ liệu của trợ lý, hạn mức |
| `apps/api/src/admin/*` | Kỳ hiện tại trong form và CSV |
| `apps/web/src/assistant/script.ts` | Kịch bản hội thoại (hàm thuần) |
| `apps/web/src/assistant/useAssistant.ts` | Trạng thái, gọi API, lưu sessionStorage |
| `apps/web/src/assistant/AssistantBubble.tsx`, `assistant.css` | Bong bóng và khung chat |

---

### Task 1: Dữ liệu – migration, kiểu dùng chung, seed sách demo

**Files:**
- Create: `apps/api/prisma/migrations/20261206000000_assistant/migration.sql`, `apps/api/prisma/seed-assistant-demo.ts`, `packages/shared/src/assistant.ts`, `apps/api/test/db/seed-assistant-demo.db-spec.ts`
- Modify: `apps/api/prisma/schema.prisma` (User, Title), `apps/api/prisma/seed.ts` (gọi seed demo), `packages/shared/src/index.ts`, ``scripts/sync-supabase-backup.mjs` (bỏ `currentSemester`), `apps/api/test/db/smart-library-schema.db-spec.ts`

**Interfaces:**
- Produces: cột Prisma `User.currentSemester: number | null`, `Title.summary: string | null`, `Title.summaryAiDrafted: boolean`, `Title.summaryUpdatedAt: Date | null`; `seedAssistantDemo(prisma): Promise<{ titles: number; links: number; skippedCourses: string[]; students: number; progress: number }>`; các kiểu trong `assistant.ts` (dưới).

- [ ] **Step 1: Kiểu dùng chung** – tạo `packages/shared/src/assistant.ts`, thêm `export * from './assistant';` vào `index.ts`:

```ts
/** Số sách (mỗi sách một môn) mỗi lần trợ lý đề xuất. */
export const ASSISTANT_PAGE_SIZE = 3;
export const SEMESTER_MIN = 0;
export const SEMESTER_MAX = 9;
export const SUMMARY_MAX_LENGTH = 1500;
export const AI_SUMMARY_LABEL = 'Tóm tắt do AI tạo, thư viện chưa kiểm tra';

export type AssistantIntent = 'next-term' | 'more' | 'find' | 'summary' | 'choose' | 'greet' | 'out-of-scope';
export const ASSISTANT_INTENTS: readonly AssistantIntent[] = ['next-term', 'more', 'find', 'summary', 'choose', 'greet', 'out-of-scope'];

export interface AssistantContext {
  major: { code: string; name: string } | null;
  currentSemester: number | null;
  dailyLimit: number;
  remainingToday: number;
}
/** Quan hệ hiện tại của SV với đầu sách. */
export interface MyBookState { status: 'DangCho' | 'DuocGiu' | 'DangMuon'; position: number | null }
export interface AssistantBook {
  titleId: string;
  code: string;
  name: string;
  author: string | null;
  /** Môn mà sách được đề xuất cho; null khi tìm tự do không gắn môn. */
  course: { code: string; name: string } | null;
  isElective: boolean;
  availableCopies: number;
  totalCopies: number;
  waitingCount: number;
  mine: MyBookState | null;
}
export interface AssistantBookDetail extends AssistantBook {
  summary: string | null;
  summaryAiDrafted: boolean;
}
export interface NextTermPicks {
  source: 'curriculum' | 'progress' | 'none';
  /** Kỳ tới trong khung (kỳ hiện tại + 1); null khi không dùng khung. */
  semester: number | null;
  books: AssistantBook[];
  /** Số môn kỳ tới chưa có giáo trình chính. */
  coursesWithoutBook: number;
  /** offset cho "Xem 3 môn tiếp"; null khi hết. */
  nextOffset: number | null;
}
export interface UnderstandInput { message: string; candidates: string[] }
export interface UnderstandResult {
  intent: AssistantIntent;
  titleId: string | null;
  query: string | null;
  usedAi: boolean;
  remainingToday: number;
}
```

Trong `packages/shared/src/admin.ts`: `AdminUserRow` thêm `currentSemester: number | null`; `CreateUserInput` và `UpdateUserInput` thêm `currentSemester?: number | null`; `ImportRow` thêm `currentSemester: string`; thêm `export const USER_CSV_HEADER_WITH_SEMESTER = [...USER_CSV_HEADER, 'ky_hien_tai'] as const;`.
Giữ `ChatCitation`, `ChatAnswer`, `ChatQuota` trong `smart-library.ts` tới Task 6 để build luôn xanh.

- [ ] **Step 2: Migration + schema**

```sql
-- Kỳ hiện tại của SV trong khung ngành (0 = kỳ dự bị); NULL = chưa khai.
ALTER TABLE "users" ADD COLUMN "current_semester" INTEGER;
ALTER TABLE "users" ADD CONSTRAINT "users_current_semester_range" CHECK ("current_semester" BETWEEN 0 AND 9);

-- Tóm tắt đầu sách: thư viện viết, hoặc AI viết lần đầu có SV hỏi rồi lưu lại.
ALTER TABLE "titles" ADD COLUMN "summary" TEXT;
ALTER TABLE "titles" ADD COLUMN "summary_ai_drafted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "titles" ADD COLUMN "summary_updated_at" TIMESTAMPTZ(6);
```
`schema.prisma`, model `User`: `currentSemester Int? @map("current_semester")` (comment: `/// Kỳ hiện tại trong khung ngành, 0–9.`). Model `Title`:
```prisma
  /// Tóm tắt; NULL = chưa có (AI viết khi có SV hỏi lần đầu).
  summary          String?   
  summaryAiDrafted Boolean   @default(false) @map("summary_ai_drafted")
  summaryUpdatedAt DateTime? @map("summary_updated_at") @db.Timestamptz(6)
```
Run: `pnpm --filter @dt06/api exec prisma generate` (dừng dev server trước nếu báo EPERM), chạy `pnpm --filter @dt06/api test:db -- smart-library-schema` để migration được áp vào CSDL test, rồi `pnpm --filter @dt06/api exec prisma migrate diff --from-url postgresql://dt06:dt06@localhost:54329/dt06_test --to-schema-datamodel prisma/schema.prisma --script` → rỗng (Prisma không mô tả CHECK nên không báo nó).

`scripts/sync-supabase-backup.mjs`: `source.user.findMany({ omit: { majorId: true, currentSemester: true } })` (kỳ không có nghĩa khi không có ngành).

- [ ] **Step 3: Test seed demo (fail)** – `apps/api/test/db/seed-assistant-demo.db-spec.ts`:

```ts
import { randomUUID } from 'node:crypto';
import { seedAssistantDemo } from '../../prisma/seed-assistant-demo';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createTestPrisma, resetDb } from './db-helpers';

describe('Seed sách demo cho trợ lý (CSDL thật)', () => {
  let prisma: PrismaService;

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
    const se = await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
    await prisma.major.create({ data: { code: 'SS', name: 'Truyền thông đa phương tiện' } });
    for (const [code, name, semester, position] of [['JPD113', 'Elementary Japanese 1- A1.1', 3, 19], ['CSD201', 'Data Structures and Algorithms', 3, 17]] as const) {
      const c = await prisma.course.create({ data: { code, name } });
      await prisma.curriculumCourse.create({ data: { majorId: se.id, courseId: c.id, semester, position } });
    }
    await prisma.title.create({ data: { code: 'CTDL', name: 'Cấu trúc dữ liệu và giải thuật' } });
    await prisma.user.create({ data: { id: randomUUID(), email: 'sv.a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'SV001' } });
  });
  afterAll(() => prisma.$disconnect());

  it('links one main textbook per existing course, skips missing courses and is idempotent', async () => {
    const first = await seedAssistantDemo(prisma);
    const second = await seedAssistantDemo(prisma);
    expect(second).toEqual({ ...first, students: 0 });
    expect(first.skippedCourses).toEqual(expect.arrayContaining(['DBI202', 'CHN113']));
    const links = await prisma.courseMaterial.findMany({ select: { kind: true, course: { select: { code: true } }, title: { select: { code: true } } } });
    expect(links.map((l) => `${l.course.code}:${l.title.code}:${l.kind}`).sort()).toEqual(['CSD201:CTDL:GiaoTrinhChinh', 'JPD113:MINNA1:GiaoTrinhChinh']);
    expect(await prisma.copy.count({ where: { title: { code: 'MINNA1' } } })).toBe(1);
  });

  it('sets the demo student major and semester only when not set, and seeds a summary only when empty', async () => {
    await seedAssistantDemo(prisma);
    const a = await prisma.user.findUniqueOrThrow({ where: { email: 'sv.a@dt06.test' }, select: { currentSemester: true, major: { select: { code: true } } } });
    expect(a).toEqual({ currentSemester: 2, major: { code: 'SE' } });
    await prisma.user.update({ where: { email: 'sv.a@dt06.test' }, data: { currentSemester: 5 } });
    await prisma.title.update({ where: { code: 'MINNA1' }, data: { summary: 'Bản NV sửa' } });
    await seedAssistantDemo(prisma);
    expect((await prisma.user.findUniqueOrThrow({ where: { email: 'sv.a@dt06.test' } })).currentSemester).toBe(5);
    expect((await prisma.title.findUniqueOrThrow({ where: { code: 'MINNA1' } })).summary).toBe('Bản NV sửa');
  });
});
```
Run: `pnpm --filter @dt06/api test:db -- seed-assistant-demo` → FAIL (module not found).

- [ ] **Step 4: Seed** – `apps/api/prisma/seed-assistant-demo.ts`:

```ts
/**
 * Dữ liệu demo cho trợ lý: mỗi môn một giáo trình chính, đủ để kỳ 3 SE và kỳ 4 SS hiện 3 cuốn.
 * Môn lấy theo mã đã có (do script nhập khung tạo); môn chưa có thì bỏ qua. Không ghi khung chương trình.
 * Chạy lại không trùng, không ghi đè kỳ của SV hay tóm tắt NV đã sửa.
 */
import type { PrismaClient } from '@prisma/client';
import { formatCopyBarcode } from '@dt06/shared';

/** [mã, tên, tác giả, số bản, tóm tắt mẫu] – đầu sách mới; CTDL, CSDL là đầu sách GĐ2 có sẵn. */
const TITLES: [string, string, string, number, string][] = [
  ['MINNA1', 'Minna no Nihongo Sơ cấp 1 – Bản tiếng Việt', '3A Corporation', 1,
    'Giáo trình tiếng Nhật sơ cấp phổ biến cho người mới bắt đầu, gồm 25 bài đầu với hội thoại, từ vựng và ngữ pháp cơ bản.\n\nPhù hợp để học bảng chữ Hiragana, Katakana và giao tiếp hằng ngày ở trình độ A1.'],
  ['MINNA2', 'Minna no Nihongo Sơ cấp 2 – Bản tiếng Việt', '3A Corporation', 2,
    'Phần tiếp theo của Minna no Nihongo Sơ cấp 1, mở rộng ngữ pháp và từ vựng sơ cấp qua các bài hội thoại tình huống.\n\nDành cho người đã học xong phần 1, chuẩn bị lên trình độ A2.'],
  ['HANNGU1', 'Giáo trình Hán ngữ – Quyển 1', 'Dương Ký Châu', 1,
    'Giáo trình tiếng Trung nhập môn: phát âm pinyin, thanh điệu, chữ Hán cơ bản và các mẫu câu giao tiếp đơn giản.\n\nPhù hợp người mới học, mỗi bài có hội thoại ngắn và bài tập luyện.'],
  ['HANNGU2', 'Giáo trình Hán ngữ – Quyển 2', 'Dương Ký Châu', 2,
    'Tiếp nối Quyển 1, tăng dần lượng từ vựng và cấu trúc câu, luyện đọc hiểu và hội thoại theo chủ đề đời sống.'],
  ['TTDN', 'Truyền thông doanh nghiệp', 'Bộ môn Truyền thông', 2,
    'Giới thiệu vai trò của truyền thông trong doanh nghiệp: truyền thông nội bộ, quan hệ công chúng và xây dựng hình ảnh tổ chức.\n\nCó các tình huống thực tế để luyện lập kế hoạch truyền thông.'],
  ['KHTT', 'Lập kế hoạch truyền thông', 'Bộ môn Truyền thông', 2,
    'Hướng dẫn các bước lập kế hoạch truyền thông: phân tích bối cảnh, xác định công chúng, thông điệp, kênh và ngân sách.\n\nPhù hợp làm tài liệu chính cho môn Media Planning.'],
];

/** [mã môn, mã đầu sách] – đều là giáo trình chính. */
const LINKS: [string, string][] = [
  ['CSD201', 'CTDL'], ['DBI202', 'CSDL'], ['JPD113', 'MINNA1'], ['JPD123', 'MINNA2'],
  ['CCO201', 'TTDN'], ['CHN113', 'HANNGU1'], ['MPL201', 'KHTT'], ['CHN123', 'HANNGU2'],
];

/** [email, mã ngành, kỳ hiện tại] – SV mẫu không dùng trong demo "Nên ôn" của sv.d. */
const STUDENTS: [string, string, number][] = [
  ['sv.a@dt06.test', 'SE', 2],
  ['sv.c@dt06.test', 'SS', 3],
];

export interface AssistantDemoSummary { titles: number; links: number; skippedCourses: string[]; students: number }

export async function seedAssistantDemo(prisma: PrismaClient): Promise<AssistantDemoSummary> {
  for (const [code, name, author, copies, summary] of TITLES) {
    const t = await prisma.title.upsert({ where: { code }, update: { name, author }, create: { code, name, author }, select: { id: true } });
    await prisma.title.updateMany({ where: { id: t.id, summary: null }, data: { summary, summaryAiDrafted: false, summaryUpdatedAt: new Date() } });
    await prisma.copy.createMany({
      data: Array.from({ length: copies }, (_, i) => ({ barcode: formatCopyBarcode(code, i + 1), titleId: t.id })),
      skipDuplicates: true,
    });
  }
  const courses = new Map((await prisma.course.findMany({ where: { code: { in: LINKS.map(([c]) => c) } }, select: { id: true, code: true } })).map((c) => [c.code, c.id]));
  const titles = new Map((await prisma.title.findMany({ where: { code: { in: LINKS.map(([, t]) => t) } }, select: { id: true, code: true } })).map((t) => [t.code, t.id]));
  const usable = LINKS.filter(([c, t]) => courses.has(c) && titles.has(t));
  await prisma.courseMaterial.createMany({
    data: usable.map(([c, t]) => ({ courseId: courses.get(c)!, titleId: titles.get(t)!, kind: 'GiaoTrinhChinh' as const })),
    skipDuplicates: true,
  });
  let students = 0;
  for (const [email, majorCode, semester] of STUDENTS) {
    const major = await prisma.major.findUnique({ where: { code: majorCode }, select: { id: true } });
    if (!major) continue;
    const { count } = await prisma.user.updateMany({ where: { email, currentSemester: null }, data: { majorId: major.id, currentSemester: semester } });
    students += count;
  }
  return { titles: TITLES.length, links: usable.length, skippedCourses: LINKS.filter(([c]) => !courses.has(c)).map(([c]) => c), students };
}
```
`seed.ts` – sau dòng `seedSmartLibrary`:
```ts
  const demo = await seedAssistantDemo(prisma);
  console.log(`  ✓ Trợ lý: ${demo.titles} đầu sách demo, ${demo.links} liên kết môn – giáo trình, gán kỳ ${demo.students} SV`);
  if (demo.skippedCourses.length) console.log(`    (chưa có môn ${demo.skippedCourses.join(', ')} – chạy db:import-curriculum trước)`);
```
và `import { seedAssistantDemo } from './seed-assistant-demo';`. Thêm `prisma/seed-assistant-demo.ts` vào script `lint` của `apps/api/package.json` (cạnh `prisma/seed-gd2.ts`).

`smart-library-schema.db-spec.ts`: thêm test
```ts
  it('rejects a current semester outside 0–9', async () => {
    const sv = await createStudent(prisma);
    await expect(prisma.user.update({ where: { id: sv.id }, data: { currentSemester: 10 } })).rejects.toThrow(/users_current_semester_range/);
  });
```

**Bổ sung (đã duyệt): bảng điểm giả cho tài khoản demo** trong `seed-assistant-demo.ts`: `sv.a` (SE) kỳ 1–2, `sv.c` (SS) kỳ 1–3 đều "Đã học", PRO192 5.2 và IPR102 5.5 để demo "Nên ôn", thêm liên kết PRO192 → OOP (giáo trình chính). Chỉ thêm cho SV đúng ngành demo, bỏ qua môn chưa có, `createMany` + `skipDuplicates`; kết quả trả thêm `progress` (số dòng đã chèn) và in ở `seed.ts`; test db phủ: có chèn, không ghi đè, chạy lại chèn 0.

- [ ] **Step 5: Chạy** `pnpm --filter @dt06/shared build`, `pnpm --filter @dt06/api test:db -- seed-assistant-demo smart-library-schema`, `pnpm lint` → PASS.

- [ ] **Step 6: Commit**
```bash
git add docs/superpowers/specs/2026-12-04-chat-assistant-design.md docs/superpowers/plans/2026-12-04-chat-assistant.md
git commit -m "docs: add chat assistant design and plan"
git add packages/shared apps/api/prisma apps/api/test/db apps/api/package.json scripts/sync-supabase-backup.mjs
git commit -m "feat(db): store the current semester and approved title summaries"
```

---

### Task 2: Môn kỳ tới theo khung ngành

**Files:**
- Modify: `apps/api/src/recommendations/recommendations.service.ts`
- Test: `apps/api/test/db/recommendations.db-spec.ts` (thêm describe mới)

**Interfaces:**
- Consumes: `User.currentSemester`, `CurriculumCourse.position/isElectiveGroup`.
- Produces:
```ts
export interface UpcomingCourse { id: string; code: string; name: string; isElective: boolean }
export interface UpcomingCourses { source: 'curriculum' | 'progress' | 'none'; semester: number | null; courses: UpcomingCourse[] }
RecommendationsService.upcomingCourses(userId: string): Promise<UpcomingCourses>
RecommendationsService.copyCounts(titleIds: string[]): Promise<Map<string, { id: string; available: bigint; total: bigint; waiting: bigint }>>  // đổi private → public
```

- [ ] **Step 1: Test (fail)** – cuối `recommendations.db-spec.ts`:

```ts
describe('Môn kỳ tới theo khung ngành', () => {
  let prisma: PrismaService;
  let service: RecommendationsService;

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
    service = new RecommendationsService(prisma, new SystemConfigService(prisma), new RequestsService(prisma, {} as never, {} as never));
  });
  afterAll(() => prisma.$disconnect());

  async function curriculum() {
    const se = await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
    const add = async (code: string, semester: number, position: number, isElectiveGroup = false) => {
      const c = await prisma.course.create({ data: { code, name: `Môn ${code}` } });
      await prisma.curriculumCourse.create({ data: { majorId: se.id, courseId: c.id, semester, position, isElectiveGroup } });
      return c;
    };
    return { se, dbi: await add('DBI202', 3, 18), csd: await add('CSD201', 3, 17), jpd: await add('JPD113', 3, 19, true), prf: await add('PRF192', 2, 10) };
  }

  it('uses current semester + 1 in curriculum order and drops courses already studied or in progress', async () => {
    const { se, csd, dbi } = await curriculum();
    const sv = await createStudent(prisma);
    await prisma.user.update({ where: { id: sv.id }, data: { majorId: se.id, currentSemester: 2 } });
    await prisma.studentCourseProgress.create({ data: { userId: sv.id, courseId: dbi.id, term: '2026-1', status: 'DangHoc' } });
    const up = await service.upcomingCourses(sv.id);
    expect(up).toMatchObject({ source: 'curriculum', semester: 3 });
    expect(up.courses.map((c) => [c.code, c.isElective])).toEqual([['CSD201', false], ['JPD113', true]]);
    expect(up.courses[0].id).toBe(csd.id);
  });

  it('falls back to "Kỳ tới" progress rows without a semester, and to none without either', async () => {
    const { prf } = await curriculum();
    const sv = await createStudent(prisma);
    expect(await service.upcomingCourses(sv.id)).toEqual({ source: 'none', semester: null, courses: [] });
    await prisma.studentCourseProgress.create({ data: { userId: sv.id, courseId: prf.id, term: '2026-2', status: 'KyToi' } });
    expect(await service.upcomingCourses(sv.id)).toMatchObject({ source: 'progress', semester: null, courses: [{ code: 'PRF192' }] });
  });

  it('feeds the next-term page from the curriculum too', async () => {
    const { se, csd } = await curriculum();
    const t = await createTitle(prisma, 'CTDL', 'Cấu trúc dữ liệu', 1);
    await prisma.courseMaterial.create({ data: { courseId: csd.id, titleId: t.id, kind: 'GiaoTrinhChinh' } });
    const sv = await createStudent(prisma);
    await prisma.user.update({ where: { id: sv.id }, data: { majorId: se.id, currentSemester: 2 } });
    const page = await service.nextTerm(sv.id);
    expect(page.hasUpcoming).toBe(true);
    expect(page.groups.map((g) => g.course.code)).toEqual(['CSD201']);
  });
});
```
Kiểm tra đầu file đã import `createTitle`, `RequestsService`, `SystemConfigService`; cách khởi tạo `RequestsService` phải khớp với `beforeEach` sẵn có trong file – chép đúng dòng khởi tạo đó thay cho dòng trên nếu khác.
Run: `pnpm --filter @dt06/api test:db -- recommendations.db` → FAIL (`upcomingCourses is not a function`).

- [ ] **Step 2: Cài đặt** – trong `RecommendationsService`:

```ts
export interface UpcomingCourse { id: string; code: string; name: string; isElective: boolean }
export interface UpcomingCourses { source: 'curriculum' | 'progress' | 'none'; semester: number | null; courses: UpcomingCourse[] }

  /**
   * Môn kỳ tới của SV. Có ngành + kỳ hiện tại: các môn kỳ (hiện tại + 1) trong khung, theo thứ tự khung,
   * bỏ môn đã học / đang học. Không thì dùng dòng lộ trình "Kỳ tới" (xếp theo tên).
   */
  async upcomingCourses(userId: string): Promise<UpcomingCourses> {
    const [user, progress] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { majorId: true, currentSemester: true } }),
      this.prisma.studentCourseProgress.findMany({
        where: { userId },
        select: { courseId: true, status: true, course: { select: { id: true, code: true, name: true } } },
      }),
    ]);
    if (user?.majorId && user.currentSemester !== null) {
      const semester = user.currentSemester + 1;
      const taken = new Set(progress.filter((p) => p.status === 'DaHoc' || p.status === 'DangHoc').map((p) => p.courseId));
      const rows = await this.prisma.curriculumCourse.findMany({
        where: { majorId: user.majorId, semester },
        orderBy: { position: 'asc' },
        select: { isElectiveGroup: true, course: { select: { id: true, code: true, name: true } } },
      });
      return {
        source: 'curriculum',
        semester,
        courses: rows.filter((r) => !taken.has(r.course.id)).map((r) => ({ ...r.course, isElective: r.isElectiveGroup })),
      };
    }
    const courses = progress
      .filter((p) => p.status === 'KyToi')
      .map((p) => ({ ...p.course, isElective: false }))
      .sort((a, b) => a.name.localeCompare(b.name, 'vi'));
    return { source: courses.length ? 'progress' : 'none', semester: null, courses };
  }
```
Trong `nextTerm`: giữ truy vấn `progress` (cần điểm cho "Nên ôn"), thay khối `upcoming`:
```ts
    const { courses: upcoming } = await this.upcomingCourses(userId);
    if (upcoming.length === 0) return { hasUpcoming: false, reviewThreshold, groups: [] };
```
và trong phần còn lại đổi `u.courseId` → `u.id`, `upcoming.map((u) => u.courseId)` → `upcoming.map((u) => u.id)`, `u.course.name` → `u.name`, `groups.push({ course: u.course, items })` → `groups.push({ course: { id: u.id, code: u.code, name: u.name }, items })`. Đổi `private async copyCounts` thành `async copyCounts` và export `CountRow`.

- [ ] **Step 3: Chạy** `pnpm --filter @dt06/api test:db -- recommendations` và `pnpm --filter @dt06/api test -- recommendations` → PASS (test cũ của trang Gợi ý kỳ tới vẫn xanh vì đi đường "progress").

- [ ] **Step 4: Commit** `git commit -am "feat(recommendations): pick next-term courses from the major curriculum"`

---

### Task 3: Kỳ hiện tại trong quản lý tài khoản

**Files:**
- Modify: `apps/api/src/admin/admin-users.service.ts`, `apps/api/src/admin/user-import.ts`, `apps/web/src/pages/admin/UserFormModal.tsx`, `apps/web/src/pages/admin/UsersPage.tsx`, `apps/web/src/pages/admin/ImportUsersModal.tsx` (file mẫu)
- Test: `apps/api/test/db/admin-users.db-spec.ts`, `apps/api/src/admin/user-import.spec.ts`, `apps/web/src/pages/admin/UsersPage.spec.tsx`

**Interfaces:**
- Consumes: `CreateUserInput.currentSemester`, `UpdateUserInput.currentSemester`, `AdminUserRow.currentSemester`, `ImportRow.currentSemester`, `USER_CSV_HEADER_WITH_SEMESTER`, `SEMESTER_MIN/MAX`.
- Produces: `parseSemester(raw: unknown): number | null` (export từ `admin-users.service.ts`, ném `bad(...)` khi sai).

- [ ] **Step 1: Test (fail)**

`admin-users.db-spec.ts`:
```ts
  it('stores the current semester of a student with a major, and rejects it without a major or out of range', async () => {
    const { user } = await service.create({ email: 'k@dt06.test', fullName: 'K', role: 'SV', studentCode: 'K1', majorCode: 'SE', currentSemester: 2 }, adminId);
    expect(user.currentSemester).toBe(2);
    await expect(service.create({ email: 'l@dt06.test', fullName: 'L', role: 'SV', studentCode: 'L1', currentSemester: 2 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    await expect(service.update(user.id, { currentSemester: 10 }, adminId)).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    expect((await service.update(user.id, { currentSemester: 3 }, adminId)).currentSemester).toBe(3);
    expect((await service.update(user.id, { majorCode: null }, adminId)).currentSemester).toBeNull();
  });
```
`user-import.spec.ts`:
```ts
  it('accepts an optional ky_hien_tai column and validates it', () => {
    const rows = parseUserCsv('email,ho_ten,vai_tro,ma_sv,nganh,ky_hien_tai\na@dt06.test,A,SV,A1,SE,2\nb@dt06.test,B,SV,B1,,3\nc@dt06.test,C,SV,C1,SE,12\n');
    expect(rows.map((r) => [r.currentSemester, r.errors])).toEqual([
      ['2', []],
      ['3', ['Cần có ngành để đặt kỳ hiện tại']],
      ['12', ['Kỳ hiện tại phải từ 0 đến 9']],
    ]);
    expect(parseUserCsv('email,ho_ten,vai_tro,ma_sv,nganh\na@dt06.test,A,SV,A1,SE\n')[0].currentSemester).toBe('');
  });
```
Run: `pnpm --filter @dt06/api test -- user-import` → FAIL.

- [ ] **Step 2: API**

`admin-users.service.ts`:
```ts
export function parseSemester(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isInteger(n) || n < SEMESTER_MIN || n > SEMESTER_MAX) throw bad(`Kỳ hiện tại phải từ ${SEMESTER_MIN} đến ${SEMESTER_MAX}`);
  return n;
}
```
- `SELECT` thêm `currentSemester: true`. `NewUser` thêm `currentSemester: number | null`.
- `normalize`: sau `majorId`: `const currentSemester = input.role === 'SV' ? parseSemester(input.currentSemester) : null; if (currentSemester !== null && !majorId) throw bad('Cần chọn ngành trước khi đặt kỳ hiện tại');` và trả `currentSemester`. NV có `currentSemester` khác null → `bad('Nhân viên không có kỳ hiện tại')`.
- `update` (nhánh SV), sau khối `majorCode`:
```ts
      const majorAfter = input.majorCode !== undefined ? (data.majorId as string | null) : current.majorId;
      const semester = input.currentSemester !== undefined ? parseSemester(input.currentSemester) : undefined;
      if (!majorAfter) {
        // Bỏ ngành thì bỏ luôn kỳ; đặt kỳ mà không có ngành là lỗi.
        if (semester !== undefined && semester !== null) throw bad('Cần chọn ngành trước khi đặt kỳ hiện tại');
        if (current.currentSemester !== null || semester !== undefined) data.currentSemester = null;
      } else if (semester !== undefined) {
        data.currentSemester = semester;
      }
```
  và `current` select thêm `majorId: true, currentSemester: true`. Nhánh NV: `input.currentSemester` khác null/undefined → `bad('Chỉ sinh viên mới có kỳ hiện tại')`.
- `importUsers`: truyền `currentSemester: r.currentSemester === '' ? null : Number(r.currentSemester)` vào `createProfile`.

`user-import.ts`: nhận cả hai tiêu đề:
```ts
  const header = splitCsvLine(lines[0] ?? '').join(',').toLowerCase();
  const columns = header === USER_CSV_HEADER_WITH_SEMESTER.join(',') ? USER_CSV_HEADER_WITH_SEMESTER.length
    : header === USER_CSV_HEADER.join(',') ? USER_CSV_HEADER.length : 0;
  if (!columns) throw new Error(`Dòng tiêu đề phải là ${USER_CSV_HEADER.join(',')} (có thể thêm ,ky_hien_tai)`);
```
dùng `columns` thay `USER_CSV_HEADER.length` khi đếm cột; `const [email, fullName, role, studentCode, majorCode, semester = ''] = cells;` → `currentSemester: semester.trim()`. Kiểm tra từng dòng:
```ts
    if (r.currentSemester) {
      const n = Number(r.currentSemester);
      if (!Number.isInteger(n) || n < SEMESTER_MIN || n > SEMESTER_MAX) r.errors.push(`Kỳ hiện tại phải từ ${SEMESTER_MIN} đến ${SEMESTER_MAX}`);
      else if (r.role !== 'SV') r.errors.push('Chỉ sinh viên mới có kỳ hiện tại');
      else if (!r.majorCode) r.errors.push('Cần có ngành để đặt kỳ hiện tại');
    }
```

- [ ] **Step 3: Web**
- `UserFormModal.tsx`: kiểu form thêm `currentSemester?: number | null`; trong khối SV, sau "Ngành":
```tsx
            <Form.Item noStyle dependencies={['majorCode']}>
              {({ getFieldValue }) => (
                <Form.Item name="currentSemester" label="Kỳ hiện tại" extra="0 = kỳ dự bị. Cần chọn ngành trước.">
                  <InputNumber min={SEMESTER_MIN} max={SEMESTER_MAX} precision={0} disabled={!getFieldValue('majorCode')} style={{ width: 120 }} />
                </Form.Item>
              )}
            </Form.Item>
```
  `initialValues` khi sửa thêm `currentSemester: user.currentSemester`; body thêm `currentSemester: isStudent && values.majorCode ? (values.currentSemester ?? null) : null`.
- `UsersPage.tsx`: cột Ngành hiển thị `${major.code}${u.currentSemester !== null ? ` · kỳ ${u.currentSemester}` : ''}`.
- `ImportUsersModal.tsx`: file mẫu đổi thành tiêu đề có `ky_hien_tai` và dòng ví dụ `sv.moi@dt06.test,Nguyễn Văn Mới,SV,SV101,SE,2`.
- `UsersPage.spec.tsx`: thêm `currentSemester: 2` vào dòng SV mẫu và `expect(screen.getByText('SE · kỳ 2')).toBeInTheDocument();` trong test "lists users…"; các dòng mẫu khác thêm `currentSemester: null`.

- [ ] **Step 4: Chạy** `pnpm --filter @dt06/api test -- user-import admin`, `pnpm --filter @dt06/api test:db -- admin-users`, `pnpm --filter @dt06/web test -- admin` → PASS.

- [ ] **Step 5: Commit** `git commit -am "feat(admin): set the current semester of students"`

---

### Task 4: Module LLM – nhận ý định và viết tóm tắt

**Files:**
- Create: `apps/api/src/llm/llm.provider.ts`, `apps/api/src/llm/gemini-llm.provider.ts`, `apps/api/src/llm/gemini-llm.provider.spec.ts`, `apps/api/src/llm/with-timeout.ts`, `apps/api/src/llm/llm.module.ts`
- Delete (git mv rồi viết lại): `apps/api/src/chat/llm.provider.ts`, `apps/api/src/chat/gemini-llm.provider.ts`, `apps/api/src/chat/gemini-llm.provider.spec.ts`
- Modify: `apps/api/src/chat/chat.module.ts` (import `LlmModule`, bỏ factory), `apps/api/src/chat/chat.service.ts` (tạm: chỉ đổi đường import cho tới Task 6)

**Interfaces:**
- Produces:
```ts
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');
export interface LlmClassification { intent: AssistantIntent; book: number | null; query: string | null }
export interface LlmBook { name: string; author: string | null; courses: string[] }
export interface LlmProvider {
  /** Ý định của tin nhắn; `books` là tên các sách đang hiện (đánh số từ 1). */
  classify(message: string, books: string[], signal?: AbortSignal): Promise<LlmClassification>;
  /** Tóm tắt 2–3 đoạn, tối đa ~120 từ; được lưu lại và không viết lại. */
  draftSummary(book: LlmBook, signal?: AbortSignal): Promise<string>;
}
export function createLlmProvider(env?: NodeJS.ProcessEnv): LlmProvider;
export function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, timeoutMs: number): Promise<T>;
export const LLM_TIMEOUT_MS = 9_000;
@Module LlmModule { providers/exports: LLM_PROVIDER }
```

Lưu ý: Task 4 đổi interface `LlmProvider`, nên `ChatService.ask` cũ không còn biên dịch. Giữ build xanh bằng cách làm Task 4 và Task 5 liền nhau trong cùng nhánh; ở Task 4 thay thân `ChatService.ask` bằng tạm `throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHAT_AI_UNAVAILABLE, 'Trợ lý đang được nâng cấp')` và đánh dấu `it.skip` các test `ask` trong `chat.db-spec.ts`; Task 5 xoá hẳn.

- [ ] **Step 1: Test (fail)** – `apps/api/src/llm/gemini-llm.provider.spec.ts`:

```ts
import { GeminiLlmProvider } from './gemini-llm.provider';

const reply = (text: string) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) }) as Response;

describe('GeminiLlmProvider', () => {
  it('classifies with a tiny JSON prompt listing only the shown books', async () => {
    const fetchFn = jest.fn().mockResolvedValue(reply('{"intent":"summary","book":2,"query":null}'));
    const llm = new GeminiLlmProvider('key', 'm', fetchFn);
    await expect(llm.classify('cho mình biết cuốn thứ hai nói gì', ['Minna 1', 'Hán ngữ 1'])).resolves.toEqual({ intent: 'summary', book: 2, query: null });
    const body = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(body.generationConfig).toMatchObject({ responseMimeType: 'application/json', maxOutputTokens: 60, temperature: 0 });
    expect(body.systemInstruction.parts[0].text).toContain('2. Hán ngữ 1');
  });

  it('turns broken or unknown answers into out-of-scope and drops a book number out of range', async () => {
    const llm = (text: string) => new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue(reply(text)));
    await expect(llm('không phải json').classify('x', [])).resolves.toEqual({ intent: 'out-of-scope', book: null, query: null });
    await expect(llm('{"intent":"hack","book":1}').classify('x', ['A'])).resolves.toEqual({ intent: 'out-of-scope', book: null, query: null });
    await expect(llm('{"intent":"choose","book":5}').classify('x', ['A'])).resolves.toEqual({ intent: 'choose', book: null, query: null });
  });

  it('drafts a summary from the title, author and courses only', async () => {
    const fetchFn = jest.fn().mockResolvedValue(reply('  Đoạn 1.\n\nĐoạn 2.  '));
    const llm = new GeminiLlmProvider('key', 'm', fetchFn);
    await expect(llm.draftSummary({ name: 'Minna 1', author: '3A', courses: ['Tiếng Nhật 1'] })).resolves.toBe('Đoạn 1.\n\nĐoạn 2.');
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).contents[0].parts[0].text).toBe('Sách: Minna 1 – 3A. Dùng cho môn: Tiếng Nhật 1.');
  });

  it('fails without an API key or on an HTTP error', async () => {
    await expect(new GeminiLlmProvider(undefined).classify('x', [])).rejects.toThrow('GEMINI_API_KEY');
    const llm = new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue({ ok: false, status: 429 } as Response));
    await expect(llm.draftSummary({ name: 'A', author: null, courses: [] })).rejects.toThrow('429');
  });
});
```
Run: `pnpm --filter @dt06/api test -- gemini` → FAIL.

- [ ] **Step 2: Cài đặt**

`llm.provider.ts`:
```ts
import { ASSISTANT_INTENTS, type AssistantIntent } from '@dt06/shared';

/** Token tiêm LlmProvider (NFR-07): đổi nhà cung cấp AI bằng biến môi trường LLM_PROVIDER. */
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmClassification { intent: AssistantIntent; book: number | null; query: string | null }
/** Chỉ thông tin danh mục – không bao giờ có dữ liệu cá nhân của SV (BR-18). */
export interface LlmBook { name: string; author: string | null; courses: string[] }

export interface LlmProvider {
  classify(message: string, books: string[], signal?: AbortSignal): Promise<LlmClassification>;
  draftSummary(book: LlmBook, signal?: AbortSignal): Promise<string>;
}

export const OUT_OF_SCOPE: LlmClassification = { intent: 'out-of-scope', book: null, query: null };

export function classifyInstruction(books: string[]): string {
  return [
    'Bạn phân loại tin nhắn sinh viên gửi trợ lý thư viện. Chỉ trả JSON {"intent","book","query"}, không giải thích.',
    'intent: next-term (muốn sách cho kỳ tới), more (xem thêm môn khác), find (tìm sách theo môn / chủ đề), summary (muốn tóm tắt một cuốn), choose (chốt hoặc đặt một cuốn), greet (chào hỏi), out-of-scope (mọi thứ khác).',
    'book: số thứ tự cuốn được nhắc trong danh sách dưới, hoặc null. query: từ khoá môn / chủ đề khi intent là find, hoặc null.',
    'Sách đang hiện:',
    ...(books.length ? books.map((b, i) => `${i + 1}. ${b}`) : ['(không có)']),
  ].join('\n');
}

export const SUMMARY_INSTRUCTION =
  'Bạn viết tóm tắt giới thiệu sách cho thư viện trường đại học, tiếng Việt, 2–3 đoạn ngắn, tổng dưới 120 từ. ' +
  'Chỉ nói nội dung chính và người học phù hợp; không bịa số trang, năm xuất bản hay tên chương. ' +
  'Nếu không biết cuốn sách, viết giới thiệu chung dựa trên tên sách và môn học, mở đầu bằng "Theo tên sách,".';

export function summaryPrompt(book: LlmBook): string {
  return `Sách: ${book.name}${book.author ? ` – ${book.author}` : ''}. Dùng cho môn: ${book.courses.join(', ') || 'không rõ'}.`;
}

/** Chuẩn hoá JSON của AI; mọi thứ lạ thành ngoài luồng (BR-17). */
export function parseClassification(text: string, bookCount: number): LlmClassification {
  let raw: { intent?: unknown; book?: unknown; query?: unknown };
  try {
    raw = JSON.parse(text);
  } catch {
    return OUT_OF_SCOPE;
  }
  if (!ASSISTANT_INTENTS.includes(raw.intent as AssistantIntent)) return OUT_OF_SCOPE;
  const book = Number.isInteger(raw.book) && (raw.book as number) >= 1 && (raw.book as number) <= bookCount ? (raw.book as number) : null;
  const query = typeof raw.query === 'string' && raw.query.trim() ? raw.query.trim().slice(0, 100) : null;
  return { intent: raw.intent as AssistantIntent, book, query };
}
```
`gemini-llm.provider.ts`:
```ts
import { SUMMARY_MAX_LENGTH } from '@dt06/shared';
import { classifyInstruction, parseClassification, SUMMARY_INSTRUCTION, summaryPrompt, type LlmBook, type LlmClassification, type LlmProvider } from './llm.provider';

interface GeminiResponse { candidates?: { content?: { parts?: { text?: string }[] } }[] }
interface GenerateOptions { system: string; user: string; maxOutputTokens: number; temperature: number; json?: boolean }

/** Gemini bản miễn phí (NFR-09) qua REST. Key chỉ ở backend (GEMINI_API_KEY); model đổi bằng GEMINI_MODEL. */
export class GeminiLlmProvider implements LlmProvider {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly model: string = 'gemini-3.5-flash-lite',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async classify(message: string, books: string[], signal?: AbortSignal): Promise<LlmClassification> {
    const text = await this.generate({ system: classifyInstruction(books), user: message, maxOutputTokens: 60, temperature: 0, json: true }, signal);
    return parseClassification(text, books.length);
  }

  async draftSummary(book: LlmBook, signal?: AbortSignal): Promise<string> {
    const text = await this.generate({ system: SUMMARY_INSTRUCTION, user: summaryPrompt(book), maxOutputTokens: 400, temperature: 0.3 }, signal);
    return text.slice(0, SUMMARY_MAX_LENGTH);
  }

  private async generate(o: GenerateOptions, signal?: AbortSignal): Promise<string> {
    if (!this.apiKey) throw new Error('Chưa cấu hình GEMINI_API_KEY');
    const res = await this.fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: o.system }] },
          contents: [{ role: 'user', parts: [{ text: o.user }] }],
          generationConfig: { temperature: o.temperature, maxOutputTokens: o.maxOutputTokens, ...(o.json && { responseMimeType: 'application/json' }) },
        }),
        signal,
      },
    );
    if (!res.ok) throw new Error(`Gemini trả lỗi ${res.status}`);
    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    if (!text) throw new Error('Gemini không trả nội dung');
    return text;
  }
}
```
`with-timeout.ts`:
```ts
/** NFR-08: SV chờ tối đa ~10 giây; chừa 1 giây cho xác thực và đường mạng. */
export const LLM_TIMEOUT_MS = 9_000;

export function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, timeoutMs = LLM_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`AI không kịp trả lời trong ${Math.round(timeoutMs / 1000)} giây`));
    }, timeoutMs);
  });
  return Promise.race([run(controller.signal), timeout]).finally(() => clearTimeout(timer));
}
```
`llm.module.ts`:
```ts
import { Module } from '@nestjs/common';
import { GeminiLlmProvider } from './gemini-llm.provider';
import { LLM_PROVIDER, type LlmProvider } from './llm.provider';

/** Chọn nhà cung cấp AI theo LLM_PROVIDER (NFR-07); hiện có `gemini` (mặc định, bản miễn phí – NFR-09). */
export function createLlmProvider(env: NodeJS.ProcessEnv = process.env): LlmProvider {
  const name = (env.LLM_PROVIDER || 'gemini').toLowerCase();
  if (name === 'gemini') return new GeminiLlmProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined);
  throw new Error(`LLM_PROVIDER không hỗ trợ: ${name}`);
}

@Module({
  providers: [{ provide: LLM_PROVIDER, useFactory: () => createLlmProvider() }],
  exports: [LLM_PROVIDER],
})
export class LlmModule {}
```
Nếu có test cho `createLlmProvider` trong `chat` (tìm `createLlmProvider` bằng grep), đổi đường import sang `../llm/llm.module`.

- [ ] **Step 3: Chạy** `pnpm --filter @dt06/api test -- gemini` → PASS; `pnpm --filter @dt06/api build` → xanh (sau khi tạm thay `ChatService.ask` như ghi chú trên).

- [ ] **Step 4: Commit** `git add -A apps/api/src/llm apps/api/src/chat apps/api/test && git commit -m "refactor(api): move the AI provider to its own module with intent and summary calls"`

---

### Task 5: API trợ lý – ngữ cảnh, kỳ tới, chi tiết sách, tìm, nhận ý định

**Files:**
- Rewrite: `apps/api/src/chat/chat.service.ts`, `apps/api/src/chat/chat.controller.ts`, `apps/api/src/chat/chat-text.ts` (thêm `ruleIntent`, bỏ `detectIntent`), `apps/api/src/chat/chat.module.ts`
- Rewrite tests: `apps/api/src/chat/chat-text.spec.ts`, `apps/api/src/chat/chat.service.spec.ts` (xoá nếu chỉ thử `ask` cũ), `apps/api/test/db/chat.db-spec.ts`, `apps/api/test/chat.e2e-spec.ts`

**Interfaces:**
- Consumes: `RecommendationsService.upcomingCourses/copyCounts`, `RequestsService.titleStates`, `LLM_PROVIDER`, `withTimeout`, kiểu ở `assistant.ts`.
- Produces (đều `@Roles(SV)`):
  - `GET /chat/context` → `AssistantContext`
  - `GET /chat/next-term?offset=0` → `NextTermPicks`
  - `GET /chat/books/:id` → `AssistantBookDetail`
  - `GET /chat/search?q=` → `AssistantBook[]` (tối đa 3, không trừ lượt)
  - `POST /chat/understand` body `UnderstandInput` → `UnderstandResult`
  - `POST /chat/books/:id/summary` → `AssistantBookDetail`: có tóm tắt thì trả ngay (không trừ lượt); chưa có thì AI viết, lưu, trừ 1 lượt
  - `ruleIntent(message: string, candidateCount: number): { intent: AssistantIntent; index: number | null; query: string | null } | null`
  - Bỏ `POST /chat/ask`, `GET /chat/quota`.

- [ ] **Step 1: Test luật (fail)** – `chat-text.spec.ts` (giữ test `foldVietnamese`, `questionTerms`, `redactPii`; thay test `detectIntent`):
```ts
describe('ruleIntent', () => {
  it.each([
    ['Gợi ý sách kỳ tới', 0, { intent: 'next-term', index: null, query: null }],
    ['cho mình sách học kỳ sau với', 0, { intent: 'next-term', index: null, query: null }],
    ['Xem 3 môn tiếp', 3, { intent: 'more', index: null, query: null }],
    ['tóm tắt cuốn 2', 3, { intent: 'summary', index: 1, query: null }],
    ['Tóm tắt cuốn thứ ba giúp mình', 3, { intent: 'summary', index: 2, query: null }],
    ['tóm tắt đi', 3, { intent: 'summary', index: null, query: null }],
    ['tóm tắt cuốn này', 1, { intent: 'summary', index: 0, query: null }],
    ['chốt cuốn 1', 3, { intent: 'choose', index: 0, query: null }],
    ['mình đặt cuốn đầu tiên nhé', 3, { intent: 'choose', index: 0, query: null }],
    ['sách cho môn tiếng Nhật', 0, { intent: 'find', index: null, query: 'tieng nhat' }],
    ['xin chào', 0, { intent: 'greet', index: null, query: null }],
  ])('%s', (message, count, expected) => expect(ruleIntent(message, count)).toEqual(expected));

  it('ignores a book number beyond the shown books', () => expect(ruleIntent('tóm tắt cuốn 3', 2)).toEqual({ intent: 'summary', index: null, query: null }));
  it('leaves unclear messages to the AI', () => {
    expect(ruleIntent('cuốn nào dễ đọc hơn?', 3)).toBeNull();
    expect(ruleIntent('hôm nay thời tiết thế nào', 0)).toBeNull();
    expect(ruleIntent('mình muốn sách kỳ tới', 3)).toEqual({ intent: 'next-term', index: null, query: null });
  });
});
```
Run → FAIL.

- [ ] **Step 2: Cài đặt luật** – trong `chat-text.ts` (xoá `detectIntent` và import `ChatIntent`):
```ts
import type { AssistantIntent } from '@dt06/shared';

export interface RuleIntent { intent: AssistantIntent; index: number | null; query: string | null }

const ORDINAL: Record<string, number> = { '1': 0, mot: 0, 'dau tien': 0, dau: 0, '2': 1, hai: 1, '3': 2, ba: 2 };

/**
 * Nhận ý định bằng luật (0 token). null = không chắc, để AI phân loại.
 * index: thứ tự cuốn (0-based) trong các sách đang hiện, nếu câu có nói rõ.
 */
export function ruleIntent(message: string, candidateCount: number): RuleIntent | null {
  const t = ` ${foldVietnamese(message).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const ord = t.match(/ (?:cuon|quyen|sach|so) (?:thu )?(dau tien|dau|mot|hai|ba|1|2|3) /);
  let index = ord ? ORDINAL[ord[1]] : null;
  if (index === null && candidateCount === 1 && / (?:cuon|quyen|sach) (?:nay|do|kia) /.test(t)) index = 0;
  if (index !== null && index >= candidateCount) index = null;
  const result = (intent: AssistantIntent, query: string | null = null): RuleIntent => ({ intent, index: intent === 'summary' || intent === 'choose' ? index : null, query });

  if (/ (?:tom tat|tom luoc|noi dung|gioi thieu) /.test(t)) return result('summary');
  if (/ (?:chot|chon|dat|lay|muon) /.test(t) && (ord || / (?:cuon|quyen|sach) (?:nay|do|kia) /.test(t))) return result('choose');
  if (/ (?:xem them|mon khac|mon tiep|tiep theo|xem tiep) /.test(t)) return result('more');
  if (/ ky (?:toi|sau|tiep|moi) /.test(t)) return result('next-term');
  const find = t.match(/ (?:sach|giao trinh|tai lieu) (?:cho |cua |ve |hoc )?mon (.+?) (?:voi |nhe |nha |a |di )?$/);
  if (find) return result('find', find[1].trim());
  if (/^ (?:xin chao|chao|hello|hi|alo)(?: ban| tro ly| ad)? $/.test(t)) return result('greet');
  return null;
}
```
Run `pnpm --filter @dt06/api test -- chat-text` → PASS (chỉnh regex nếu một ca sai, không đổi ca thử).

- [ ] **Step 3: Test service (fail)** – thay toàn bộ `test/db/chat.db-spec.ts`:
```ts
import { randomUUID } from 'node:crypto';
import { ChatService, vnDay } from '../../src/chat/chat.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RecommendationsService } from '../../src/recommendations/recommendations.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('TM-04 – trợ lý học liệu (CSDL thật)', () => {
  let prisma: PrismaService;
  let service: ChatService;
  const llm = { classify: jest.fn(), draftSummary: jest.fn() };

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
    jest.clearAllMocks();
    const config = new SystemConfigService(prisma);
    const requests = new RequestsService(prisma, {} as never, {} as never);
    service = new ChatService(prisma, config, new RecommendationsService(prisma, config, requests), requests, llm as never);
  });
  afterAll(() => prisma.$disconnect());

  /** SE kỳ 3 có 5 môn, 4 môn có giáo trình chính; một môn chỉ có sách tham khảo. */
  async function seStudent() {
    const se = await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
    const books: Record<string, string> = {};
    const add = async (code: string, position: number, kind?: 'GiaoTrinhChinh' | 'ThamKhao', copies = 2) => {
      const c = await prisma.course.create({ data: { code, name: `Môn ${code}` } });
      await prisma.curriculumCourse.create({ data: { majorId: se.id, courseId: c.id, semester: 3, position } });
      if (kind) {
        const t = await createTitle(prisma, `B${code}`, `Sách ${code}`, copies);
        await prisma.courseMaterial.create({ data: { courseId: c.id, titleId: t.id, kind } });
        books[code] = t.id;
      }
    };
    await add('CSD201', 17, 'GiaoTrinhChinh');
    await add('DBI202', 18, 'GiaoTrinhChinh', 0);
    await add('JPD113', 19, 'GiaoTrinhChinh', 1);
    await add('LAB211', 20, 'ThamKhao');
    await add('WED201', 21, 'GiaoTrinhChinh');
    const sv = await createStudent(prisma, 'Phạm Long');
    await prisma.user.update({ where: { id: sv.id }, data: { majorId: se.id, currentSemester: 2 } });
    return { sv, books };
  }

  it('gives the context with major, semester and quota', async () => {
    const { sv } = await seStudent();
    await expect(service.context(sv.id)).resolves.toEqual({ major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2, dailyLimit: 20, remainingToday: 20 });
  });

  it('picks one main textbook per course, three at a time, and counts courses without one', async () => {
    const { sv } = await seStudent();
    const first = await service.nextTermPicks(sv.id, 0);
    expect(first).toMatchObject({ source: 'curriculum', semester: 3, coursesWithoutBook: 1, nextOffset: 3 });
    expect(first.books.map((b) => [b.course?.code, b.availableCopies, b.totalCopies])).toEqual([['CSD201', 2, 2], ['DBI202', 0, 0], ['JPD113', 1, 1]]);
    const second = await service.nextTermPicks(sv.id, 3);
    expect(second.books.map((b) => b.course?.code)).toEqual(['WED201']);
    expect(second.nextOffset).toBeNull();
    expect(llm.classify).not.toHaveBeenCalled();
  });

  it('shows the student own request on a picked book', async () => {
    const { sv, books } = await seStudent();
    await prisma.borrowRequest.create({ data: { userId: sv.id, titleId: books.JPD113, status: 'DangCho' } });
    const { books: picks } = await service.nextTermPicks(sv.id, 0);
    expect(picks.find((b) => b.titleId === books.JPD113)?.mine).toEqual({ status: 'DangCho', position: 1 });
  });

  it('returns a book with its saved summary', async () => {
    const { sv, books } = await seStudent();
    await prisma.title.update({ where: { id: books.JPD113 }, data: { summary: 'Tóm tắt', summaryAiDrafted: true } });
    await expect(service.book(sv.id, books.JPD113)).resolves.toMatchObject({ name: 'Sách JPD113', course: { code: 'JPD113' }, summary: 'Tóm tắt', summaryAiDrafted: true, availableCopies: 1 });
  });

  it('writes a missing summary once with AI, saves it, and serves the saved one afterwards', async () => {
    const { sv, books } = await seStudent();
    const other = await createStudent(prisma, 'Người khác');
    llm.draftSummary.mockResolvedValue('  Giáo trình tiếng Nhật sơ cấp.  ');
    const first = await service.summary(sv, books.JPD113);
    expect(first).toMatchObject({ summary: 'Giáo trình tiếng Nhật sơ cấp.', summaryAiDrafted: true });
    expect(llm.draftSummary).toHaveBeenCalledWith({ name: 'Sách JPD113', author: null, courses: ['Môn JPD113'] }, expect.anything());
    expect((await service.context(sv.id)).remainingToday).toBe(19);
    await expect(service.summary(other, books.JPD113)).resolves.toMatchObject({ summary: 'Giáo trình tiếng Nhật sơ cấp.' });
    expect(llm.draftSummary).toHaveBeenCalledTimes(1);
    expect((await service.context(other.id)).remainingToday).toBe(20);
  });

  it('serves a library-written summary without AI and without the AI label', async () => {
    const { sv, books } = await seStudent();
    await prisma.title.update({ where: { id: books.CSD201 }, data: { summary: 'Thư viện viết.' } });
    await expect(service.summary(sv, books.CSD201)).resolves.toMatchObject({ summary: 'Thư viện viết.', summaryAiDrafted: false });
    expect(llm.draftSummary).not.toHaveBeenCalled();
  });

  it('saves nothing and refunds when the AI fails to write a summary', async () => {
    const { sv, books } = await seStudent();
    llm.draftSummary.mockRejectedValue(new Error('down'));
    await expect(service.summary(sv, books.JPD113)).rejects.toMatchObject({ response: { code: 'CHAT_AI_UNAVAILABLE' } });
    expect((await prisma.title.findUniqueOrThrow({ where: { id: books.JPD113 } })).summary).toBeNull();
    expect((await service.context(sv.id)).remainingToday).toBe(20);
  });

  it('understands by rules without touching the AI or the quota', async () => {
    const { sv, books } = await seStudent();
    const res = await service.understand(sv, { message: 'tóm tắt cuốn 2', candidates: [books.CSD201, books.JPD113] });
    expect(res).toEqual({ intent: 'summary', titleId: books.JPD113, query: null, usedAi: false, remainingToday: 20 });
    expect(llm.classify).not.toHaveBeenCalled();
  });

  it('asks the AI with book names only (no PII), maps its answer and spends one question', async () => {
    const { sv, books } = await seStudent();
    llm.classify.mockResolvedValue({ intent: 'choose', book: 1, query: null });
    const res = await service.understand(sv, { message: 'Phạm Long thấy cuốn đầu ổn đó', candidates: [books.CSD201] });
    expect(res).toEqual({ intent: 'choose', titleId: books.CSD201, query: null, usedAi: true, remainingToday: 19 });
    const [message, names] = llm.classify.mock.calls[0];
    expect(message).not.toContain('Phạm Long');
    expect(names).toEqual(['Sách CSD201']);
    const usage = await prisma.chatDailyUsage.findFirstOrThrow({ where: { userId: sv.id, day: new Date(`${vnDay()}T00:00:00Z`) } });
    expect(usage.count).toBe(1);
  });

  it('refunds the question and answers 503 when the AI fails', async () => {
    const { sv } = await seStudent();
    llm.classify.mockRejectedValue(new Error('down'));
    await expect(service.understand(sv, { message: 'ờm thì sao nhỉ', candidates: [] })).rejects.toMatchObject({ response: { code: 'CHAT_AI_UNAVAILABLE' } });
    expect((await service.context(sv.id)).remainingToday).toBe(20);
  });

  it('refuses the AI path when the daily limit is used up, but rules still work', async () => {
    const { sv } = await seStudent();
    await prisma.chatDailyUsage.create({ data: { userId: sv.id, day: new Date(`${vnDay()}T00:00:00Z`), count: 20 } });
    await expect(service.understand(sv, { message: 'ờm thì sao nhỉ', candidates: [] })).rejects.toMatchObject({ response: { code: 'CHAT_DAILY_LIMIT' } });
    await expect(service.understand(sv, { message: 'gợi ý sách kỳ tới', candidates: [] })).resolves.toMatchObject({ intent: 'next-term', remainingToday: 0 });
  });

  it('rejects empty, too long or foreign candidates', async () => {
    const { sv } = await seStudent();
    await expect(service.understand(sv, { message: '  ', candidates: [] })).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    await expect(service.understand(sv, { message: 'x'.repeat(501), candidates: [] })).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
    await expect(service.understand(sv, { message: 'tóm tắt cuốn 1', candidates: [randomUUID(), randomUUID(), randomUUID(), randomUUID()] })).rejects.toMatchObject({ response: { code: 'BAD_REQUEST' } });
  });

  it('searches by course or title name, at most three books, without AI', async () => {
    const { sv } = await seStudent();
    const found = await service.search(sv.id, 'môn JPD113');
    expect(found.map((b) => b.code)).toEqual(['BJPD113']);
    expect(llm.classify).not.toHaveBeenCalled();
  });
});
```
Kiểm tra cách `RequestsService` được khởi tạo trong các db spec khác và chép đúng (tham số có thể khác `{} as never`). Tên môn tạo trong `seStudent` là `Môn JPD113`, nên tìm "môn JPD113" khớp qua tên môn.
Run → FAIL.

- [ ] **Step 4: Cài đặt service** – viết lại `chat.service.ts`:
```ts
import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  APP_TIMEZONE, ASSISTANT_PAGE_SIZE, CHAT_LIMIT_MESSAGE, CHAT_MAX_MESSAGE_LENGTH, ErrorCode, SUMMARY_MAX_LENGTH,
  type AssistantBook, type AssistantBookDetail, type AssistantContext, type MyBookState, type NextTermPicks,
  type UnderstandInput, type UnderstandResult,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { LLM_PROVIDER, type LlmProvider } from '../llm/llm.provider';
import { withTimeout } from '../llm/with-timeout';
import { PrismaService } from '../prisma/prisma.service';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { RequestsService } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';
import { questionTerms, redactPii, ruleIntent } from './chat-text';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (message: string) => new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message);

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

interface Pick { titleId: string; course: { code: string; name: string } | null; isElective: boolean }

/**
 * TM-04: trợ lý học liệu. Kịch bản chạy trên dữ liệu thật (0 token); AI chỉ phân loại ý định
 * khi luật không hiểu, chỉ nhận tên sách (BR-17, BR-18). Chỉ lượt gọi AI mới trừ hạn mức 20 câu/ngày.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    private readonly recommendations: RecommendationsService,
    private readonly requests: RequestsService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async context(userId: string): Promise<AssistantContext> {
    const [user, quota] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { currentSemester: true, major: { select: { code: true, name: true } } } }),
      this.quota(userId),
    ]);
    return { major: user?.major ?? null, currentSemester: user?.major ? (user.currentSemester ?? null) : null, ...quota };
  }

  /** Mỗi môn kỳ tới một giáo trình chính (cuốn đầu theo tên), mỗi lần 3 môn theo thứ tự khung. */
  async nextTermPicks(userId: string, offset: number): Promise<NextTermPicks> {
    const up = await this.recommendations.upcomingCourses(userId);
    const materials = await this.prisma.courseMaterial.findMany({
      where: { courseId: { in: up.courses.map((c) => c.id) }, kind: 'GiaoTrinhChinh' },
      select: { courseId: true, title: { select: { id: true, name: true } } },
    });
    const seen = new Set<string>();
    const picks: Pick[] = [];
    for (const c of up.courses) {
      const main = materials.filter((m) => m.courseId === c.id).sort((a, b) => a.title.name.localeCompare(b.title.name, 'vi'))[0];
      if (!main || seen.has(main.title.id)) continue;
      seen.add(main.title.id);
      picks.push({ titleId: main.title.id, course: { code: c.code, name: c.name }, isElective: c.isElective });
    }
    const start = Math.max(0, Math.floor(offset) || 0);
    const page = picks.slice(start, start + ASSISTANT_PAGE_SIZE);
    return {
      source: up.source,
      semester: up.semester,
      books: await this.toBooks(userId, page),
      coursesWithoutBook: up.courses.length - picks.length,
      nextOffset: start + ASSISTANT_PAGE_SIZE < picks.length ? start + ASSISTANT_PAGE_SIZE : null,
    };
  }

  async book(userId: string, titleId: string): Promise<AssistantBookDetail> {
    const title = await this.prisma.title.findUnique({
      where: { id: titleId },
      select: { summary: true, summaryAiDrafted: true, courseMaterials: { orderBy: { kind: 'asc' }, take: 1, select: { course: { select: { code: true, name: true } } } } },
    });
    if (!title) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.TITLE_NOT_FOUND, 'Không tìm thấy đầu sách');
    const [book] = await this.toBooks(userId, [{ titleId, course: title.courseMaterials[0]?.course ?? null, isElective: false }]);
    return { ...book, summary: title.summary, summaryAiDrafted: title.summary ? title.summaryAiDrafted : false };
  }

  /** Tìm theo tên sách (không dấu), tác giả, tên / mã môn. Tối đa 3 cuốn, không gọi AI. */
  async search(userId: string, raw: unknown): Promise<AssistantBook[]> {
    const terms = questionTerms(typeof raw === 'string' ? raw.slice(0, CHAT_MAX_MESSAGE_LENGTH) : '');
    if (terms.length === 0) return [];
    const rows = await this.prisma.$queryRaw<{ id: string; course_code: string | null; course_name: string | null }[]>`
      WITH docs AS (
        SELECT t.id,
          (array_agg(c.code ORDER BY cm.kind, c.code))[1] AS course_code,
          (array_agg(c.name ORDER BY cm.kind, c.code))[1] AS course_name,
          to_tsvector('simple',
            t.name_search || ' ' || lower(public.immutable_unaccent(coalesce(t.author, ''))) || ' ' ||
            lower(public.immutable_unaccent(coalesce(string_agg(DISTINCT c.name || ' ' || c.code, ' '), '')))
          ) AS doc
        FROM titles t
        LEFT JOIN course_materials cm ON cm.title_id = t.id
        LEFT JOIN courses c ON c.id = cm.course_id
        GROUP BY t.id
      )
      SELECT id, course_code, course_name FROM docs, to_tsquery('simple', ${terms.join(' | ')}) q
      WHERE doc @@ q
      ORDER BY ts_rank(doc, q) DESC
      LIMIT ${Prisma.raw(String(ASSISTANT_PAGE_SIZE))}`;
    return this.toBooks(userId, rows.map((r) => ({ titleId: r.id, course: r.course_code ? { code: r.course_code, name: r.course_name! } : null, isElective: false })));
  }

  async understand(user: AuthUser, input: UnderstandInput): Promise<UnderstandResult> {
    const message = typeof input?.message === 'string' ? input.message.replace(/\s+/g, ' ').trim() : '';
    if (!message) throw bad('Bạn chưa nhập tin nhắn');
    if (message.length > CHAT_MAX_MESSAGE_LENGTH) throw bad(`Tin nhắn tối đa ${CHAT_MAX_MESSAGE_LENGTH} ký tự`);
    const candidates = Array.isArray(input?.candidates) ? input.candidates : [];
    if (candidates.length > ASSISTANT_PAGE_SIZE || !candidates.every((c) => typeof c === 'string' && UUID.test(c))) throw bad('Danh sách sách không hợp lệ');

    const rule = ruleIntent(message, candidates.length);
    if (rule) {
      const { remainingToday } = await this.quota(user.id);
      return { intent: rule.intent, titleId: rule.index !== null ? candidates[rule.index] : null, query: rule.query, usedAi: false, remainingToday };
    }

    const day = vnDay();
    const remainingToday = await this.consume(user.id, day);
    const titles = await this.prisma.title.findMany({ where: { id: { in: candidates } }, select: { id: true, name: true } });
    const names = candidates.map((id) => titles.find((t) => t.id === id)?.name ?? '');
    try {
      const r = await withTimeout((signal) => this.llm.classify(redactPii(message, user), names, signal));
      return { intent: r.intent, titleId: r.book !== null ? (candidates[r.book - 1] ?? null) : null, query: r.query, usedAi: true, remainingToday };
    } catch (err) {
      this.logger.warn(`AI lỗi: ${err instanceof Error ? err.message : String(err)}`);
      await this.refund(user.id, day);
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHAT_AI_UNAVAILABLE, 'Trợ lý chưa hiểu ý bạn và AI đang bận. Bạn dùng các nút gợi ý nhé, lượt này không bị tính.');
    }
  }

  /**
   * Tóm tắt: có sẵn thì trả ngay (0 token). Chưa có thì AI viết một lần từ tên sách, tác giả, tên môn,
   * lưu lại và trừ 1 lượt của SV hỏi đầu tiên. Hai SV hỏi cùng lúc: chỉ bản đầu được lưu.
   */
  async summary(user: AuthUser, titleId: string): Promise<AssistantBookDetail> {
    const detail = await this.book(user.id, titleId);
    if (detail.summary) return detail;
    const day = vnDay();
    await this.consume(user.id, day);
    const title = await this.prisma.title.findUniqueOrThrow({
      where: { id: titleId },
      select: { name: true, author: true, courseMaterials: { select: { course: { select: { name: true } } } } },
    });
    let text: string;
    try {
      text = (await withTimeout((signal) =>
        this.llm.draftSummary({ name: title.name, author: title.author, courses: title.courseMaterials.map((m) => m.course.name) }, signal),
      )).trim();
      if (!text) throw new Error('AI trả tóm tắt rỗng');
    } catch (err) {
      this.logger.warn(`AI viết tóm tắt lỗi: ${err instanceof Error ? err.message : String(err)}`);
      await this.refund(user.id, day);
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHAT_AI_UNAVAILABLE, 'Chưa viết được tóm tắt cuốn này, bạn thử lại sau ít phút. Lượt này không bị tính.');
    }
    await this.prisma.title.updateMany({
      where: { id: titleId, summary: null },
      data: { summary: text.slice(0, SUMMARY_MAX_LENGTH), summaryAiDrafted: true, summaryUpdatedAt: new Date() },
    });
    return this.book(user.id, titleId);
  }

  private async toBooks(userId: string, picks: Pick[]): Promise<AssistantBook[]> {
    if (picks.length === 0) return [];
    const ids = picks.map((p) => p.titleId);
    const [titles, counts, states] = await Promise.all([
      this.prisma.title.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, name: true, author: true } }),
      this.recommendations.copyCounts(ids),
      this.requests.titleStates(userId, ids),
    ]);
    return picks.flatMap((p) => {
      const t = titles.find((x) => x.id === p.titleId);
      if (!t) return [];
      const c = counts.get(t.id);
      const s = states.get(t.id);
      const mine: MyBookState | null = s?.borrowing
        ? { status: 'DangMuon', position: null }
        : s?.request ? { status: s.request.status as MyBookState['status'], position: s.request.position ?? null } : null;
      return [{
        titleId: t.id, code: t.code, name: t.name, author: t.author, course: p.course, isElective: p.isElective,
        availableCopies: Number(c?.available ?? 0), totalCopies: Number(c?.total ?? 0), waitingCount: Number(c?.waiting ?? 0), mine,
      }];
    });
  }

  private async quota(userId: string): Promise<{ dailyLimit: number; remainingToday: number }> {
    const dailyLimit = await this.config.chatDailyQuestionLimit();
    const row = await this.prisma.chatDailyUsage.findUnique({
      where: { userId_day: { userId, day: new Date(`${vnDay()}T00:00:00Z`) } },
      select: { count: true },
    });
    return { dailyLimit, remainingToday: Math.max(0, dailyLimit - (row?.count ?? 0)) };
  }
```
Chép nguyên `consume` và `refund` từ bản cũ vào cuối class. Kiểm tra kiểu `MyTitleState.request.position` (có thể là `number | undefined`) và trạng thái hợp lệ (`DangCho` | `DuocGiu`).

`chat.controller.ts`:
```ts
@Controller('chat')
@Roles(UserRole.SV)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('context')
  context(@CurrentUser() user: AuthUser): Promise<AssistantContext> {
    return this.chat.context(user.id);
  }

  @Get('next-term')
  nextTerm(@CurrentUser() user: AuthUser, @Query('offset') offset?: string): Promise<NextTermPicks> {
    return this.chat.nextTermPicks(user.id, Number(offset ?? 0));
  }

  @Get('books/:id')
  book(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string): Promise<AssistantBookDetail> {
    return this.chat.book(user.id, id);
  }

  /** Tóm tắt: có sẵn trả ngay; chưa có thì AI viết một lần, lưu, trừ 1 lượt. */
  @Post('books/:id/summary')
  @HttpCode(HttpStatus.OK)
  summary(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string): Promise<AssistantBookDetail> {
    return this.chat.summary(user, id);
  }

  @Get('search')
  search(@CurrentUser() user: AuthUser, @Query('q') q: unknown): Promise<AssistantBook[]> {
    return this.chat.search(user.id, q);
  }

  /** Nhận ý định: luật trước (0 token), không chắc mới hỏi AI (trừ 1 lượt). */
  @Post('understand')
  @HttpCode(HttpStatus.OK)
  understand(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<UnderstandResult> {
    return this.chat.understand(user, (body ?? {}) as UnderstandInput);
  }
}
```
`chat.module.ts`: `imports: [LlmModule, RecommendationsModule, RequestsModule]`, `controllers: [ChatController]`, `providers: [ChatService]` (RecommendationsModule đã export service; kiểm tra RequestsModule export `RequestsService`).

`test/chat.e2e-spec.ts`: giữ khung, đổi sang `context` và `understand`: mock `jest.spyOn(app.get(ChatService), 'understand').mockResolvedValue({ intent: 'next-term', titleId: null, query: null, usedAi: false, remainingToday: 20 })` và `context`; các test: 401 khi chưa đăng nhập, 403 với NV, 200 với SV và tham số chuyển đúng; `GET /chat/books/not-a-uuid` → 400.
Xoá `apps/api/src/chat/chat.service.spec.ts` nếu nó chỉ thử `ask`/`askWithTimeout` cũ (thay bằng test db ở trên).

- [ ] **Step 5: Chạy** `pnpm --filter @dt06/api test -- chat`, `pnpm --filter @dt06/api test:db -- chat recommendations`, `pnpm --filter @dt06/api build` → PASS.

- [ ] **Step 6: Commit** `git add -A apps/api && git commit -m "feat(chat): serve the assistant from real data and use AI only for unclear messages and first summaries"`

---

### Task 6: Bong bóng chat cho sinh viên

**Files:**
- Create: `apps/web/src/assistant/script.ts`, `apps/web/src/assistant/script.spec.ts`, `apps/web/src/assistant/useAssistant.ts`, `apps/web/src/assistant/AssistantBubble.tsx`, `apps/web/src/assistant/AssistantBubble.spec.tsx`, `apps/web/src/assistant/assistant.css`
- Modify: `apps/web/src/layouts/StudentLayout.tsx` (gắn bong bóng), `apps/web/src/layouts/nav.tsx` (bỏ mục chat), `apps/web/src/App.tsx` (`chat` → chuyển hướng), `apps/web/src/auth/AuthProvider.tsx` (xoá hội thoại khi đăng xuất), `packages/shared/src/smart-library.ts` (xoá `ChatAnswer`, `ChatCitation`, `ChatQuota`)
- Delete: `apps/web/src/pages/student/ChatPage.tsx`, `ChatPage.spec.tsx`, `chat.css`

**Interfaces:**
- Consumes: endpoint Task 5, `POST /requests` (`CreateRequestResult`), `AI_SUMMARY_LABEL`, `CHAT_OUT_OF_SCOPE_ANSWER`, `CHAT_LIMIT_MESSAGE`.
- Produces:
```ts
// script.ts
export type Action =
  | { type: 'next-term' } | { type: 'more'; offset: number } | { type: 'ask-find' }
  | { type: 'summary'; titleId: string } | { type: 'choose'; titleId: string } | { type: 'book'; titleId: string };
export interface Reply { label: string; action: Action }
export interface BotTurn { from: 'bot'; text: string; books?: AssistantBook[]; note?: string; replies: Reply[]; book?: AssistantBook }
export interface UserTurn { from: 'me'; text: string }
export type Turn = BotTurn | UserTurn;
export function greeting(firstName: string, ctx: AssistantContext): BotTurn;
export function nextTermTurn(p: NextTermPicks): BotTurn;
export function searchTurn(query: string, books: AssistantBook[]): BotTurn;
export function summaryTurn(b: AssistantBookDetail): BotTurn;
export function chooseTurn(b: AssistantBook): BotTurn;
export function stockLine(b: AssistantBook): string;
export function bookedTurn(r: CreateRequestResult): BotTurn;
export function pickBookTurn(books: AssistantBook[], purpose: 'summary' | 'choose'): BotTurn;
export function outOfScopeTurn(): BotTurn;
export function askFindTurn(): BotTurn;
export function errorTurn(message: string): BotTurn;
export const STORAGE_PREFIX = 'dt06.assistant.';
// useAssistant.ts
export function useAssistant(): { turns: Turn[]; busy: boolean; remaining: number | null; start(): void; act(a: Action, label?: string): void; send(text: string): void; book(titleId: string): void };
```

- [ ] **Step 1: Test kịch bản (fail)** – `script.spec.ts`:
```ts
import { describe, expect, it } from 'vitest';
import type { AssistantBook } from '@dt06/shared';
import { chooseTurn, greeting, nextTermTurn, stockLine, summaryTurn } from './script';

const book = (o: Partial<AssistantBook> = {}): AssistantBook => ({
  titleId: 't1', code: 'MINNA1', name: 'Minna no Nihongo 1', author: null, course: { code: 'JPD113', name: 'Tiếng Nhật 1' },
  isElective: false, availableCopies: 1, totalCopies: 2, waitingCount: 0, mine: null, ...o,
});

describe('assistant script', () => {
  it('greets by first name with major and semester and offers the two paths', () => {
    const t = greeting('Phạm Trường Long', { major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2, dailyLimit: 20, remainingToday: 20 });
    expect(t.text).toBe('Chào Long 👋 Bạn đang học kỳ 2 ngành Kỹ thuật phần mềm. Mình giúp gì được cho bạn?');
    expect(t.replies.map((r) => r.label)).toEqual(['Gợi ý sách kỳ tới', 'Tìm sách theo môn']);
  });

  it('greets without semester when it is unknown', () => {
    expect(greeting('Lan', { major: null, currentSemester: null, dailyLimit: 20, remainingToday: 20 }).text).toBe('Chào Lan 👋 Mình là trợ lý học liệu. Mình giúp gì được cho bạn?');
  });

  it('lists three books, notes courses without textbook, asks back and offers more', () => {
    const t = nextTermTurn({ source: 'curriculum', semester: 3, books: [book(), book({ titleId: 't2' }), book({ titleId: 't3' })], coursesWithoutBook: 2, nextOffset: 3 });
    expect(t.text).toBe('Kỳ 3 mình đề xuất mỗi môn một giáo trình:');
    expect(t.note).toBe('2 môn thư viện chưa có giáo trình.');
    expect(t.replies.map((r) => r.label)).toEqual(['Xem 3 môn tiếp']);
    expect(t.books).toHaveLength(3);
  });

  it('says so when there is no next-term course', () => {
    const t = nextTermTurn({ source: 'none', semester: null, books: [], coursesWithoutBook: 0, nextOffset: null });
    expect(t.text).toBe('Mình chưa biết kỳ tới bạn học môn nào. Bạn gõ tên môn để mình tìm sách nhé.');
  });

  it.each([
    [book({ availableCopies: 0, waitingCount: 2 }), 'Cuốn này đã hết bản. Đặt bây giờ bạn sẽ vào hàng chờ ở vị trí 3.'],
    [book({ availableCopies: 1 }), 'Chỉ còn 1 bản thôi, bạn đặt sớm để giữ chỗ nhé!'],
    [book({ availableCopies: 2 }), 'Chỉ còn 2 bản thôi, bạn đặt sớm để giữ chỗ nhé!'],
    [book({ availableCopies: 5, totalCopies: 6 }), 'Còn 5/6 bản, bạn đặt lúc nào cũng được.'],
  ])('reads the stock', (b, line) => expect(stockLine(b)).toBe(line));

  it('offers booking only when the student has nothing on the book', () => {
    expect(chooseTurn(book()).replies.map((r) => r.label)).toEqual([]);
    expect(chooseTurn(book()).book?.titleId).toBe('t1');
    expect(chooseTurn(book({ mine: { status: 'DangCho', position: 2 } })).text).toBe('Bạn đã đặt cuốn này rồi, đang ở vị trí 2 trong hàng chờ.');
  });

  it('shows the saved summary with the AI label only when AI wrote it', () => {
    const withAi = summaryTurn({ ...book(), summary: 'Đoạn 1.\n\nĐoạn 2.', summaryAiDrafted: true });
    expect(withAi.text).toBe('Đoạn 1.\n\nĐoạn 2.');
    expect(withAi.note).toBe('Tóm tắt do AI tạo, thư viện chưa kiểm tra');
    expect(withAi.replies.map((r) => r.label)).toEqual(['Chốt cuốn này', 'Xem cuốn khác']);
    expect(summaryTurn({ ...book(), summary: 'Thư viện viết.', summaryAiDrafted: false }).note).toBeUndefined();
  });
});
```
Run `pnpm --filter @dt06/web test -- script` → FAIL.

- [ ] **Step 2: Kịch bản** – `script.ts`:
```ts
import {
  AI_SUMMARY_LABEL, CHAT_OUT_OF_SCOPE_ANSWER,
  type AssistantBook, type AssistantBookDetail, type AssistantContext, type CreateRequestResult, type NextTermPicks,
} from '@dt06/shared';

export const STORAGE_PREFIX = 'dt06.assistant.';

export type Action =
  | { type: 'next-term' } | { type: 'more'; offset: number } | { type: 'ask-find' }
  | { type: 'summary'; titleId: string } | { type: 'choose'; titleId: string } | { type: 'book'; titleId: string };
export interface Reply { label: string; action: Action }
export interface BotTurn { from: 'bot'; text: string; books?: AssistantBook[]; note?: string; replies: Reply[]; book?: AssistantBook }
export interface UserTurn { from: 'me'; text: string }
export type Turn = BotTurn | UserTurn;

const START: Reply[] = [
  { label: 'Gợi ý sách kỳ tới', action: { type: 'next-term' } },
  { label: 'Tìm sách theo môn', action: { type: 'ask-find' } },
];
const bot = (text: string, extra: Partial<BotTurn> = {}): BotTurn => ({ from: 'bot', text, replies: [], ...extra });
const firstNameOf = (fullName: string) => fullName.trim().split(/\s+/).pop() ?? '';

export function greeting(fullName: string, ctx: AssistantContext): BotTurn {
  const who = ctx.major && ctx.currentSemester !== null
    ? `Bạn đang học kỳ ${ctx.currentSemester} ngành ${ctx.major.name}.`
    : 'Mình là trợ lý học liệu.';
  return bot(`Chào ${firstNameOf(fullName)} 👋 ${who} Mình giúp gì được cho bạn?`, { replies: START });
}

export function nextTermTurn(p: NextTermPicks): BotTurn {
  if (p.books.length === 0) {
    return p.source === 'none'
      ? bot('Mình chưa biết kỳ tới bạn học môn nào. Bạn gõ tên môn để mình tìm sách nhé.', { replies: [START[1]] })
      : bot('Các môn kỳ tới thư viện chưa có giáo trình. Bạn thử tìm theo tên môn nhé.', { replies: [START[1]] });
  }
  return bot(p.semester !== null ? `Kỳ ${p.semester} mình đề xuất mỗi môn một giáo trình:` : 'Kỳ tới mình đề xuất mỗi môn một giáo trình:', {
    books: p.books,
    note: p.coursesWithoutBook > 0 ? `${p.coursesWithoutBook} môn thư viện chưa có giáo trình.` : undefined,
    replies: p.nextOffset !== null ? [{ label: 'Xem 3 môn tiếp', action: { type: 'more', offset: p.nextOffset } }] : [],
  });
}

export function askBackAfterList(): BotTurn {
  return bot('Bạn muốn xem tóm tắt cuốn nào không? Hay đã chốt được cuốn nào rồi?');
}

export function searchTurn(query: string, books: AssistantBook[]): BotTurn {
  return books.length
    ? bot(`Mình tìm được ${books.length} cuốn cho “${query}”:`, { books })
    : bot(`Mình chưa thấy sách nào cho “${query}”. Bạn thử gõ tên môn khác nhé.`, { replies: START });
}

export function summaryTurn(b: AssistantBookDetail): BotTurn {
  const replies: Reply[] = [
    { label: 'Chốt cuốn này', action: { type: 'choose', titleId: b.titleId } },
    { label: 'Xem cuốn khác', action: { type: 'next-term' } },
  ];
  if (!b.summary) return bot('Thư viện chưa có tóm tắt cuốn này.', { replies });
  return bot(b.summary, { note: b.summaryAiDrafted ? AI_SUMMARY_LABEL : undefined, replies });
}

export function askBackAfterSummary(): BotTurn {
  return bot('Bạn chốt được cuốn này chưa?');
}

export function stockLine(b: AssistantBook): string {
  if (b.availableCopies === 0) return `Cuốn này đã hết bản. Đặt bây giờ bạn sẽ vào hàng chờ ở vị trí ${b.waitingCount + 1}.`;
  if (b.availableCopies <= 2) return `Chỉ còn ${b.availableCopies} bản thôi, bạn đặt sớm để giữ chỗ nhé!`;
  return `Còn ${b.availableCopies}/${b.totalCopies} bản, bạn đặt lúc nào cũng được.`;
}

/** Chốt sách: đọc số bản còn và mời đặt (nút "Đặt ngay" vẽ từ `book`). */
export function chooseTurn(b: AssistantBook): BotTurn {
  if (b.mine?.status === 'DangMuon') return bot('Bạn đang mượn cuốn này rồi.', { replies: START });
  if (b.mine?.status === 'DuocGiu') return bot('Cuốn này đang được giữ cho bạn, nhớ đến quầy nhận nhé.', { replies: START });
  if (b.mine?.status === 'DangCho') return bot(`Bạn đã đặt cuốn này rồi, đang ở vị trí ${b.mine.position ?? '?'} trong hàng chờ.`, { replies: START });
  return bot(stockLine(b), { book: b });
}

export function bookedTurn(r: CreateRequestResult): BotTurn {
  const text = r.request.position
    ? `Đã đặt! Bạn đang ở vị trí ${r.request.position} trong hàng chờ, có bản là mình báo ngay.`
    : 'Đã gửi yêu cầu! Thư viện sẽ giữ bản và báo bạn khi đến nhận.';
  return bot(`${text} Bạn còn cần sách cho môn nào nữa không?`, { replies: START });
}

export function pickBookTurn(books: AssistantBook[], purpose: 'summary' | 'choose'): BotTurn {
  return bot(purpose === 'summary' ? 'Bạn muốn xem tóm tắt cuốn nào?' : 'Bạn chốt cuốn nào?', {
    replies: books.map((b, i) => ({ label: `${i + 1}. ${b.name}`, action: { type: purpose, titleId: b.titleId } })),
  });
}

export const outOfScopeTurn = (): BotTurn => bot(`${CHAT_OUT_OF_SCOPE_ANSWER}. Bạn muốn mình gợi ý sách kỳ tới không?`, { replies: START });
export const askFindTurn = (): BotTurn => bot('Bạn gõ tên môn hoặc tên sách nhé, ví dụ “tiếng Nhật”.');
export const errorTurn = (message: string): BotTurn => bot(message, { replies: START });
```
Lưu ý test `chooseTurn(book()).replies` rỗng: nút "Đặt ngay" do giao diện vẽ từ `turn.book` (chỉ ở lượt mới nhất). Kiểm tra trường `position` của `MyRequest` trong `packages/shared/src/api.ts` (tên có thể là `position` hoặc `queuePosition`) và sửa `bookedTurn` theo đúng tên.

Run → PASS.

- [ ] **Step 3: Hook** – `useAssistant.ts`:
```ts
import { useCallback, useEffect, useRef, useState } from 'react';
import axios from 'axios';
import { CHAT_LIMIT_MESSAGE, type AssistantBook, type AssistantBookDetail, type AssistantContext, type CreateRequestResult, type NextTermPicks, type UnderstandResult } from '@dt06/shared';
import { useAuth } from '../auth/auth-context';
import { api, getErrorMessage } from '../lib/api';
import * as S from './script';

interface Saved { turns: S.Turn[]; shown: AssistantBook[]; awaitingQuery: boolean }

/** Hội thoại giữ trong sessionStorage theo SV: còn khi chuyển trang / tải lại, mất khi đăng xuất. */
export function useAssistant() {
  const { profile } = useAuth();
  const key = `${S.STORAGE_PREFIX}${profile?.id ?? 'anon'}`;
  const [state, setState] = useState<Saved>(() => {
    try { return JSON.parse(sessionStorage.getItem(key) ?? '') as Saved; } catch { return { turns: [], shown: [], awaitingQuery: false }; }
  });
  const [busy, setBusy] = useState(false);
  const [remaining, setRemaining] = useState<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => { sessionStorage.setItem(key, JSON.stringify(state)); }, [key, state]);

  const push = useCallback((...turns: S.Turn[]) => setState((s) => ({ ...s, turns: [...s.turns, ...turns] })), []);
  const show = (books: AssistantBook[]) => setState((s) => ({ ...s, shown: books }));

  const run = useCallback(async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); } catch (err) { push(S.errorTurn(getErrorMessage(err))); } finally { setBusy(false); }
  }, [push]);

  const start = useCallback(() => {
    if (stateRef.current.turns.length > 0 || !profile) return;
    void run(async () => {
      const { data } = await api.get<AssistantContext>('/chat/context');
      setRemaining(data.remainingToday);
      push(S.greeting(profile.fullName, data));
    });
  }, [profile, push, run]);

  const act = useCallback((a: S.Action, label?: string) => {
    if (label) push({ from: 'me', text: label });
    void run(async () => {
      switch (a.type) {
        case 'next-term':
        case 'more': {
          const { data } = await api.get<NextTermPicks>('/chat/next-term', { params: { offset: a.type === 'more' ? a.offset : 0 } });
          show(data.books);
          push(S.nextTermTurn(data), ...(data.books.length ? [S.askBackAfterList()] : []));
          return;
        }
        case 'ask-find':
          setState((s) => ({ ...s, awaitingQuery: true }));
          push(S.askFindTurn());
          return;
        case 'summary': {
          const { data } = await api.post<AssistantBookDetail>(`/chat/books/${a.titleId}/summary`);
          push(S.summaryTurn(data), ...(data.summary ? [S.askBackAfterSummary()] : []));
          return;
        }
        case 'choose':
        case 'book': {
          const { data } = await api.get<AssistantBookDetail>(`/chat/books/${a.titleId}`);
          push(S.chooseTurn(data));
          return;
        }
      }
    });
  }, [push, run]);

  const send = useCallback((raw: string) => {
    const text = raw.trim();
    if (!text) return;
    push({ from: 'me', text });
    void run(async () => {
      const { shown, awaitingQuery } = stateRef.current;
      if (awaitingQuery) {
        setState((s) => ({ ...s, awaitingQuery: false }));
        const { data } = await api.get<AssistantBook[]>('/chat/search', { params: { q: text } });
        show(data);
        push(S.searchTurn(text, data), ...(data.length ? [S.askBackAfterList()] : []));
        return;
      }
      let r: UnderstandResult;
      try {
        r = (await api.post<UnderstandResult>('/chat/understand', { message: text, candidates: shown.map((b) => b.titleId) })).data;
      } catch (err) {
        if (axios.isAxiosError(err) && err.response?.status === 429) {
          setRemaining(0);
          push(S.errorTurn(`${CHAT_LIMIT_MESSAGE}. Bạn vẫn dùng được các nút gợi ý.`));
          return;
        }
        throw err;
      }
      setRemaining(r.remainingToday);
      const needsBook = r.intent === 'summary' || r.intent === 'choose';
      const titleId = r.titleId ?? (needsBook && shown.length === 1 ? shown[0].titleId : null);
      if (needsBook && !titleId) {
        push(shown.length ? S.pickBookTurn(shown, r.intent as 'summary' | 'choose') : S.errorTurn('Bạn chọn sách trước nhé.'));
        return;
      }
      if (r.intent === 'find') {
        const q = r.query ?? text;
        const { data } = await api.get<AssistantBook[]>('/chat/search', { params: { q } });
        show(data);
        push(S.searchTurn(q, data), ...(data.length ? [S.askBackAfterList()] : []));
        return;
      }
      if (r.intent === 'greet') { push(S.greeting(profile?.fullName ?? '', { major: null, currentSemester: null, dailyLimit: 0, remainingToday: 0 })); return; }
      if (r.intent === 'out-of-scope') { push(S.outOfScopeTurn()); return; }
      setBusy(false);
      act(needsBook ? ({ type: r.intent, titleId } as S.Action) : r.intent === 'more' ? { type: 'more', offset: S.lastMoreOffset(stateRef.current.turns) } : { type: 'next-term' });
    });
  }, [act, profile, push, run]);

  const book = useCallback((titleId: string) => {
    void run(async () => {
      const { data } = await api.post<CreateRequestResult>('/requests', { titleId });
      push(S.bookedTurn(data));
    });
  }, [push, run]);

  return { turns: state.turns, busy, remaining, start, act, send, book };
}
```
Thêm vào `script.ts` (và một test trong `script.spec.ts`: sau `nextTermTurn` có `nextOffset: 3` thì `lastMoreOffset([turn])` là 3, mảng rỗng là 0):
```ts
/** "xem thêm" gõ tự do: dùng offset của nút "Xem 3 môn tiếp" gần nhất; không có thì từ đầu. */
export function lastMoreOffset(turns: Turn[]): number {
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i];
    if (t.from !== 'bot') continue;
    const more = t.replies.find((r) => r.action.type === 'more');
    if (more?.action.type === 'more') return more.action.offset;
  }
  return 0;
}
```

- [ ] **Step 4: Giao diện** – `AssistantBubble.tsx`:
```tsx
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { CloseOutlined, MessageOutlined, ReadOutlined } from '@ant-design/icons';
import { Button, Input } from 'antd';
import { CHAT_MAX_MESSAGE_LENGTH } from '@dt06/shared';
import { useSearchParams } from 'react-router-dom';
import { useAssistant } from './useAssistant';
import type { BotTurn } from './script';
import './assistant.css';

/** TM-04: bong bóng trợ lý ở mọi trang SV. `?assistant=open` mở sẵn (đường dẫn cũ /student/chat). */
export function AssistantBubble() {
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(params.get('assistant') === 'open');
  const [text, setText] = useState('');
  const { turns, busy, remaining, start, act, send, book } = useAssistant();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (params.get('assistant') === 'open') {
      setOpen(true);
      params.delete('assistant');
      setParams(params, { replace: true });
    }
  }, [params, setParams]);
  useEffect(() => { if (open) start(); }, [open, start]);
  useEffect(() => { endRef.current?.scrollIntoView?.({ block: 'nearest' }); }, [turns, busy]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (busy || !text.trim()) return;
    send(text);
    setText('');
  };
  const last = turns.length - 1;
  const lastBooks = turns.reduce((at, t, i) => (t.from === 'bot' && t.books?.length ? i : at), -1);

  return (
    <>
      {open && (
        <section className="assistant" role="dialog" aria-label="Trợ lý học liệu">
          <header className="assistant__head">
            <strong>Trợ lý học liệu</strong>
            {remaining !== null && <span className="assistant__quota num">Còn {remaining} lượt hỏi AI hôm nay</span>}
            <Button type="text" aria-label="Đóng trợ lý" icon={<CloseOutlined />} onClick={() => setOpen(false)} />
          </header>
          <ol className="assistant__log" role="log" aria-live="polite">
            {turns.map((t, i) =>
              t.from === 'me' ? (
                <li key={i} className="assistant__msg assistant__msg--me">{t.text}</li>
              ) : (
                <BotMessage key={i} turn={t} latest={i === last} booksActive={i === lastBooks} disabled={busy} onAct={act} onBook={book} />
              ),
            )}
            {busy && <li className="assistant__msg assistant__msg--bot assistant__typing" aria-label="Trợ lý đang trả lời">…</li>}
          </ol>
          <div ref={endRef} />
          <form className="assistant__composer" onSubmit={submit}>
            <Input
              aria-label="Tin nhắn cho trợ lý"
              placeholder="Nhập tin nhắn…"
              value={text}
              maxLength={CHAT_MAX_MESSAGE_LENGTH}
              onChange={(e) => setText(e.target.value)}
              disabled={busy}
            />
            <Button type="primary" htmlType="submit" shape="round" disabled={busy || !text.trim()}>Gửi</Button>
          </form>
        </section>
      )}
      <button type="button" className="assistant-fab" aria-label={open ? 'Đóng trợ lý' : 'Mở trợ lý học liệu'} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {open ? <CloseOutlined /> : <MessageOutlined />}
      </button>
    </>
  );
}

function BotMessage({ turn, latest, booksActive, disabled, onAct, onBook }: {
  turn: BotTurn; latest: boolean; booksActive: boolean; disabled: boolean;
  onAct: ReturnType<typeof useAssistant>['act']; onBook: (titleId: string) => void;
}) {
  return (
    <li className="assistant__msg assistant__msg--bot">
      <p className="assistant__text">{turn.text}</p>
      {turn.books && (
        <ol className="assistant__books">
          {turn.books.map((b, i) => (
            <li key={b.titleId} className="assistant__book">
              <ReadOutlined aria-hidden="true" />
              <div>
                <div className="assistant__book-name">{i + 1}. {b.name}</div>
                <div className="assistant__book-meta">
                  {b.course && `${b.course.name}${b.isElective ? ' (môn tổ hợp)' : ''} · `}
                  {b.availableCopies > 0 ? `còn ${b.availableCopies}/${b.totalCopies} bản` : `hết bản${b.waitingCount ? `, ${b.waitingCount} người chờ` : ''}`}
                </div>
                {booksActive && (
                  <div className="assistant__book-actions">
                    <Button size="small" shape="round" disabled={disabled} onClick={() => onAct({ type: 'summary', titleId: b.titleId }, `Tóm tắt: ${b.name}`)}>Tóm tắt</Button>
                    <Button size="small" shape="round" disabled={disabled} onClick={() => onAct({ type: 'choose', titleId: b.titleId }, `Chốt: ${b.name}`)}>Chốt cuốn này</Button>
                  </div>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {turn.note && <p className="assistant__note">{turn.note}</p>}
      {latest && turn.book && (
        <Button type="primary" shape="round" disabled={disabled} onClick={() => onBook(turn.book!.titleId)}>
          {turn.book.availableCopies === 0 ? 'Vào hàng chờ' : 'Đặt ngay'}
        </Button>
      )}
      {latest && turn.replies.length > 0 && (
        <div className="assistant__replies">
          {turn.replies.map((r) => (
            <Button key={r.label} size="small" shape="round" disabled={disabled} onClick={() => onAct(r.action, r.label)}>{r.label}</Button>
          ))}
        </div>
      )}
    </li>
  );
}
```
Nút "Tóm tắt" / "Chốt cuốn này" của sách hiện ở lượt có danh sách sách **gần nhất** (vì ngay sau nó luôn có câu hỏi ngược); `replies` và "Đặt ngay" chỉ ở lượt cuối.

`assistant.css` (dùng biến màu sẵn có trong `theme/tokens` / `layouts.css`; tra tên biến bằng grep `--color-` trước khi viết):
```css
.assistant-fab {
  position: fixed; right: 24px; bottom: 24px; z-index: 30;
  width: 56px; height: 56px; border-radius: 50%; border: 0;
  background: var(--color-navy, #1f3a5f); color: #fff; font-size: 24px;
  box-shadow: 0 6px 20px rgb(0 0 0 / 0.2); cursor: pointer;
  transition: transform 160ms ease-out;
}
.assistant-fab:hover { transform: translateY(-2px); }
.assistant-fab:active { transform: scale(0.96); }
.assistant {
  position: fixed; right: 24px; bottom: 92px; z-index: 30;
  width: 380px; height: min(560px, calc(100dvh - 120px));
  display: flex; flex-direction: column;
  background: #fff; border-radius: 16px; box-shadow: 0 12px 40px rgb(0 0 0 / 0.18); overflow: hidden;
}
.assistant__head { display: flex; align-items: center; gap: 8px; padding: 12px 12px 12px 16px; border-bottom: 1px solid #eef0f3; }
.assistant__quota { margin-left: auto; font-size: 12px; color: #6b7280; }
.assistant__log { flex: 1; overflow-y: auto; list-style: none; margin: 0; padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.assistant__msg { max-width: 88%; padding: 10px 12px; border-radius: 14px; line-height: 1.45; }
.assistant__msg--me { align-self: flex-end; background: var(--color-navy, #1f3a5f); color: #fff; }
.assistant__msg--bot { align-self: flex-start; background: #f3f5f8; }
.assistant__text { margin: 0; white-space: pre-line; }
.assistant__books { list-style: none; margin: 8px 0 0; padding: 0; display: grid; gap: 8px; }
.assistant__book { display: flex; gap: 8px; padding: 8px; background: #fff; border-radius: 10px; }
.assistant__book-name { font-weight: 600; }
.assistant__book-meta, .assistant__note { font-size: 12px; color: #6b7280; margin: 4px 0 0; }
.assistant__book-actions, .assistant__replies { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.assistant__composer { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #eef0f3; }
@media (max-width: 639px) {
  .assistant-fab { bottom: calc(80px + env(safe-area-inset-bottom)); right: 16px; }
  .assistant { inset: 0; width: auto; height: auto; border-radius: 0; z-index: 40; }
}
@media (prefers-reduced-motion: reduce) { .assistant-fab { transition: none; } }
```

`StudentLayout.tsx`: thêm `<AssistantBubble />` ngay trước `</NotificationsProvider>`.
`nav.tsx`: xoá dòng `{ path: 'chat', … }`, sửa comment thành "3 mục", bỏ import `MessageOutlined` nếu không còn dùng.
`App.tsx`: `<Route path="chat" element={<Navigate to="/student?assistant=open" replace />} />`, bỏ import `ChatPage`.
`AuthProvider.tsx` – trong `signOut` trước `setProfile(null)`:
```ts
    Object.keys(sessionStorage).filter((k) => k.startsWith(STORAGE_PREFIX)).forEach((k) => sessionStorage.removeItem(k));
```
(import `STORAGE_PREFIX` từ `../assistant/script`).
Xoá `ChatPage.tsx`, `ChatPage.spec.tsx`, `chat.css`, và ba kiểu cũ trong `smart-library.ts`; grep `ChatAnswer|ChatQuota|ChatCitation|/chat/ask|/chat/quota` toàn repo phải rỗng (trừ docs). Nếu một spec khác của layout / nav đếm 4 mục điều hướng, sửa thành 3.

- [ ] **Step 5: Test giao diện** – `AssistantBubble.spec.tsx`:
```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext } from '../auth/auth-context';
import { AssistantBubble } from './AssistantBubble';

const get = vi.fn();
const post = vi.fn();
vi.mock('../lib/api', () => ({
  api: { get: (...a: unknown[]) => get(...a), post: (...a: unknown[]) => post(...a) },
  getErrorMessage: () => 'lỗi',
}));

const profile = { id: 'u1', email: 'sv.a@dt06.test', fullName: 'Phạm Trường Long', role: 'SV' as const, studentCode: 'SV001' };
const minna = { titleId: '11111111-1111-4111-8111-111111111111', code: 'MINNA1', name: 'Minna 1', author: null, course: { code: 'JPD113', name: 'Tiếng Nhật 1' }, isElective: false, availableCopies: 1, totalCopies: 1, waitingCount: 0, mine: null };

const renderBubble = (url = '/student') =>
  render(
    <AuthContext.Provider value={{ status: 'authenticated', profile, signIn: vi.fn(), signOut: vi.fn() }}>
      <MemoryRouter initialEntries={[url]}><AssistantBubble /></MemoryRouter>
    </AuthContext.Provider>,
  );

beforeEach(() => {
  sessionStorage.clear();
  get.mockReset().mockImplementation(async (url: string) => {
    if (url === '/chat/context') return { data: { major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2, dailyLimit: 20, remainingToday: 20 } };
    if (url === '/chat/next-term') return { data: { source: 'curriculum', semester: 3, books: [minna], coursesWithoutBook: 2, nextOffset: null } };
    if (url.startsWith('/chat/books/')) return { data: { ...minna, summary: null, summaryAiDrafted: false } };
    throw new Error(url);
  });
  post.mockReset().mockImplementation(async (url: string) => {
    if (url.endsWith('/summary')) return { data: { ...minna, summary: 'Giáo trình sơ cấp.', summaryAiDrafted: true } };
    throw new Error(url);
  });
});

it('greets on open, suggests next-term books, summarises, then books the chosen one', async () => {
  renderBubble();
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý học liệu' }));
  const dialog = await screen.findByRole('dialog', { name: 'Trợ lý học liệu' });
  expect(await within(dialog).findByText(/Chào Long 👋 Bạn đang học kỳ 2 ngành Kỹ thuật phần mềm/)).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Gợi ý sách kỳ tới' }));
  expect(await within(dialog).findByText('Kỳ 3 mình đề xuất mỗi môn một giáo trình:')).toBeInTheDocument();
  expect(within(dialog).getByText('2 môn thư viện chưa có giáo trình.')).toBeInTheDocument();
  expect(within(dialog).getByText(/Bạn muốn xem tóm tắt cuốn nào không/)).toBeInTheDocument();

  fireEvent.click(within(dialog).getByRole('button', { name: 'Tóm tắt' }));
  expect(await within(dialog).findByText('Giáo trình sơ cấp.')).toBeInTheDocument();
  expect(within(dialog).getByText('Tóm tắt do AI tạo, thư viện chưa kiểm tra')).toBeInTheDocument();
  expect(within(dialog).getByText('Bạn chốt được cuốn này chưa?')).toBeInTheDocument();

  fireEvent.click(within(dialog).getAllByRole('button', { name: 'Chốt cuốn này' }).at(-1)!);
  expect(await within(dialog).findByText('Chỉ còn 1 bản thôi, bạn đặt sớm để giữ chỗ nhé!')).toBeInTheDocument();
  post.mockResolvedValueOnce({ data: { request: { id: 'r1', status: 'DangCho', position: null }, quota: {} } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Đặt ngay' }));
  await waitFor(() => expect(post).toHaveBeenCalledWith('/requests', { titleId: minna.titleId }));
  expect(await within(dialog).findByText(/Đã gửi yêu cầu!/)).toBeInTheDocument();
});

it('answers an off-topic message with the fixed sentence and suggestions', async () => {
  post.mockResolvedValue({ data: { intent: 'out-of-scope', titleId: null, query: null, usedAi: true, remainingToday: 19 } });
  renderBubble('/student?assistant=open');
  const dialog = await screen.findByRole('dialog', { name: 'Trợ lý học liệu' });
  await within(dialog).findByText(/Chào Long/);
  fireEvent.change(within(dialog).getByLabelText('Tin nhắn cho trợ lý'), { target: { value: 'kể chuyện cười đi' } });
  fireEvent.click(within(dialog).getByRole('button', { name: 'Gửi' }));
  expect(await within(dialog).findByText(/Mình chỉ hỗ trợ gợi ý và tóm tắt học liệu của thư viện/)).toBeInTheDocument();
  expect(within(dialog).getByText('Còn 19 lượt hỏi AI hôm nay')).toBeInTheDocument();
});

it('keeps the conversation after closing and reopening', async () => {
  renderBubble();
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý học liệu' }));
  await screen.findByText(/Chào Long/);
  fireEvent.click(screen.getAllByRole('button', { name: 'Đóng trợ lý' })[0]);
  fireEvent.click(screen.getByRole('button', { name: 'Mở trợ lý học liệu' }));
  expect(await screen.findAllByText(/Chào Long/)).toHaveLength(1);
  expect(get).toHaveBeenCalledTimes(1);
});
```
Run `pnpm --filter @dt06/web test -- assistant script` → PASS; `pnpm --filter @dt06/web test` → toàn bộ xanh.

- [ ] **Step 6: Commit**
```bash
git add -A apps/web packages/shared
git commit -m "feat(web): replace the assistant page with a chat bubble for students"
```

---

### Task 7: Tài liệu, kiểm tra toàn bộ, thử thật, gộp

**Files:** `docs/srs.md`, `README.md`

- [ ] **Step 1: SRS** – viết lại TM-04 (hoặc mục trợ lý tương ứng; nếu TM-04 chỉ có ở `srs-tong-hop.md` ngoài repo thì thêm mục 6.5 "Trợ lý học liệu (TM-04)" vào `docs/srs.md`) theo luồng của spec: bong bóng ở mọi trang SV; kỳ tới = kỳ hiện tại + 1 trong khung ngành; mỗi môn một giáo trình, 3 cuốn mỗi lần; tóm tắt AI viết một lần rồi lưu (nhãn cảnh báo); hỏi ngược sau mỗi câu trả lời; báo số bản theo 3 mức; đặt ngay qua SV-02; câu ngoài luồng trả câu mẫu BR-17; chỉ lượt gọi AI trừ hạn mức. AD-04 thêm "kỳ hiện tại (0–9, cần ngành)". Tóm tắt: lần đầu có SV hỏi, AI viết rồi lưu, có nhãn cảnh báo.

- [ ] **Step 2: README** – mục tài khoản: `sv.a` (SE kỳ 2) và `sv.c` (SS kỳ 3) dùng để demo trợ lý; seed cần chạy sau `db:import-curriculum`; CSV có thể thêm cột `ky_hien_tai`.

- [ ] **Step 3: Kiểm tra toàn bộ** – `pnpm lint`, `pnpm test`, `pnpm --filter @dt06/api test:db`, `pnpm build` → xanh. Kiểm tra migration: `prisma migrate diff` như Task 1 Step 2.

- [ ] **Step 4: Thử thật trên máy** – CSDL tạm `dt06_assistant_demo` trong container `dt06-testdb` (`prisma migrate deploy`, nhập khung bằng `db:import-curriculum --apply` với hai CSV, chạy `seedAssistantDemo` qua `tsx`, tạo SV mẫu bằng SQL). Chạy web + API với CSDL tạm và một `LlmProvider` thật hoặc để trống `GEMINI_API_KEY` để thử nhánh lỗi. Kịch bản: SV SE kỳ 2 mở bong bóng → chào đúng tên / kỳ / ngành → "Gợi ý sách kỳ tới" ra 3 cuốn CSD201, DBI202, JPD113 kèm "2 môn thư viện chưa có giáo trình" → "Tóm tắt" Minna → không có nhãn AI (tóm tắt seed do thư viện viết) → "Tóm tắt" CTDL (chưa có) → AI viết, có nhãn, hỏi lại lần hai không gọi AI → "Chốt cuốn này" → "Chỉ còn 1 bản…" → "Đặt ngay" → yêu cầu xuất hiện ở "Yêu cầu của tôi"; gõ "tóm tắt cuốn 2" (không trừ lượt); gõ câu ngoài luồng (trừ 1 lượt hoặc báo AI bận); chuyển trang → hội thoại còn; đăng xuất → mất. Kiểm tra 375px và 1280px.

- [ ] **Step 5: Commit, gộp** (chỉ sau khi người phụ trách đồng ý migrate + seed Supabase thật):
```bash
git add docs README.md
git commit -m "docs: describe the chat assistant and the current semester"
git pull origin dev   # xử lý conflict nếu có, chạy lại lint / test / build
git log -5 --format=full
git push -u origin feature/chat-assistant
git checkout dev; git pull
git merge --no-ff feature/chat-assistant
git log -5 --format=full
git push origin dev
git branch -d feature/chat-assistant; git push origin --delete feature/chat-assistant
```

- [ ] **Step 6: Bàn giao** – người phụ trách: đồng ý `pnpm db:migrate` + `pnpm db:seed` trên Supabase thật (seed gán `sv.a` SE kỳ 2, `sv.c` SS kỳ 3 nếu chưa có kỳ; thêm 6 đầu sách, 8 liên kết); báo nhóm `git pull` + `pnpm install`; trang "Hỏi trợ lý" đã thành bong bóng.
