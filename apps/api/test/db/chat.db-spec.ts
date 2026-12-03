import { randomUUID } from 'node:crypto';
import { seedAssistantDemo } from '../../prisma/seed-assistant-demo';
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
    const requests = new RequestsService(prisma, config, { notify: async () => undefined });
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
    expect(llm.draftSummary).toHaveBeenCalledWith({ name: 'Sách JPD113', author: 'Tác giả', courses: ['Môn JPD113'] }, expect.anything());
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

  it('finds the demo Japanese and Chinese books by the Vietnamese language name', async () => {
    // Môn nhập từ khung có tên tiếng Anh, nên tên đầu sách phải mang tên tiếng Việt của môn.
    for (const [code, name] of [['JPD113', 'Elementary Japanese 1'], ['JPD123', 'Elementary Japanese 2'], ['CHN113', 'Elementary Chinese 1'], ['CHN123', 'Elementary Chinese 2']]) {
      await prisma.course.create({ data: { code, name } });
    }
    await seedAssistantDemo(prisma);
    const sv = await createStudent(prisma);
    const codes = async (q: string) => (await service.search(sv.id, q)).map((b) => b.code).sort();
    await expect(codes('tiếng Trung')).resolves.toEqual(['HANNGU1', 'HANNGU2']);
    await expect(codes('tiếng Nhật')).resolves.toEqual(['MINNA1', 'MINNA2']);
  });

  it('prefers books matching every word and only then falls back to any word', async () => {
    const sv = await createStudent(prisma);
    await createTitle(prisma, 'CSDL', 'Cơ sở dữ liệu', 1);
    await createTitle(prisma, 'CTDL', 'Cấu trúc dữ liệu và giải thuật', 1);
    const codes = async (q: string) => (await service.search(sv.id, q)).map((b) => b.code).sort();
    await expect(codes('cơ sở dữ liệu')).resolves.toEqual(['CSDL']);
    await expect(codes('dữ liệu lượng tử')).resolves.toEqual(['CSDL', 'CTDL']);
  });

  it('does not count a course sharing a textbook already shown as lacking one', async () => {
    const { sv, books } = await seStudent();
    const wed = await prisma.course.findUniqueOrThrow({ where: { code: 'WED201' } });
    await prisma.courseMaterial.deleteMany({ where: { courseId: wed.id } });
    await prisma.courseMaterial.create({ data: { courseId: wed.id, titleId: books.CSD201, kind: 'GiaoTrinhChinh' } });
    await expect(service.nextTermPicks(sv.id, 0)).resolves.toMatchObject({ coursesWithoutBook: 1, nextOffset: null });
  });

  it('allows 20 AI questions a day even when sent at the same time (BR-18)', async () => {
    const { sv } = await seStudent();
    llm.classify.mockResolvedValue({ intent: 'out-of-scope', book: null, query: null });
    const results = await Promise.allSettled(Array.from({ length: 25 }, () => service.understand(sv, { message: 'ờm thì sao nhỉ', candidates: [] })));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(20);
    const refused = results.filter((r): r is PromiseRejectedResult => r.status === 'rejected');
    expect(refused).toHaveLength(5);
    expect(refused[0].reason).toMatchObject({ status: 429, response: { code: 'CHAT_DAILY_LIMIT' } });
    expect(llm.classify).toHaveBeenCalledTimes(20);
  });
});
