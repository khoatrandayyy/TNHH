import type { KnowledgeMap } from '@dt06/shared';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RecommendationsService } from '../../src/recommendations/recommendations.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('TM-03 / BR-16 – bản đồ kiến thức (CSDL thật)', () => {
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

  /**
   * GT1 (7.5) → GT2 (kỳ tới) · XS (5.0) → AI (kỳ tới) · CTDL đang học · ML chưa học (tiên quyết XS) ·
   * VL (trượt, điểm 3.0, không phải tiên quyết môn kỳ tới).
   */
  async function scenario() {
    const sv = await createStudent(prisma, 'D');
    const gt1 = await course('MA101', 'Giải tích 1');
    const gt2 = await course('MA102', 'Giải tích 2');
    const xs = await course('MA201', 'Xác suất thống kê');
    const ai = await course('AI301', 'Trí tuệ nhân tạo');
    const ctdl = await course('IT201', 'Cấu trúc dữ liệu');
    const ml = await course('AI302', 'Học máy');
    const vl = await course('PH101', 'Vật lý đại cương');
    await prisma.coursePrerequisite.createMany({
      data: [
        { courseId: gt2.id, prerequisiteId: gt1.id },
        { courseId: ai.id, prerequisiteId: xs.id },
        { courseId: ml.id, prerequisiteId: xs.id },
      ],
    });
    const tGt2 = await createTitle(prisma, 'GT2', 'Giải tích 2', 3);
    const tBt = await createTitle(prisma, 'BTGT2', 'Bài tập Giải tích 2', 0);
    await prisma.title.update({ where: { id: tBt.id }, data: { softCopyUrl: 'https://example.org/btgt2' } });
    await prisma.courseMaterial.createMany({
      data: [
        { courseId: gt2.id, titleId: tBt.id, kind: 'ThamKhao' },
        { courseId: gt2.id, titleId: tGt2.id, kind: 'GiaoTrinhChinh' },
      ],
    });
    await prisma.studentCourseProgress.createMany({
      data: [
        { userId: sv.id, courseId: gt1.id, term: '2025-1', status: 'DaHoc', score: 7.5 },
        { userId: sv.id, courseId: xs.id, term: '2025-2', status: 'DaHoc', score: 5 },
        { userId: sv.id, courseId: vl.id, term: '2025-2', status: 'DaHoc', score: 3 },
        { userId: sv.id, courseId: ctdl.id, term: '2026-1', status: 'DangHoc' },
        { userId: sv.id, courseId: gt2.id, term: '2026-2', status: 'KyToi' },
        { userId: sv.id, courseId: ai.id, term: '2026-2', status: 'KyToi' },
        { userId: sv.id, courseId: ml.id, term: '2027-1', status: 'SauNay' },
      ],
    });
    return { sv, ids: { gt1, gt2, xs, ai, ctdl, ml, vl }, titles: { tGt2, tBt } };
  }
  const byCode = (map: KnowledgeMap) => Object.fromEntries(map.nodes.map((n) => [n.code, n]));

  it('colours every course node by BR-16 and shows the score of studied courses', async () => {
    const { sv } = await scenario();
    const map = await service.knowledgeMap(sv.id);
    expect(map.hasProgress).toBe(true);
    expect(map.reviewThreshold).toBe(6.5);
    const n = byCode(map);
    expect(Object.keys(n).sort()).toEqual(['AI301', 'AI302', 'IT201', 'MA101', 'MA102', 'MA201', 'PH101']);
    expect(n.MA101).toMatchObject({ state: 'Dat', score: 7.5, isReview: false });
    expect(n.MA201).toMatchObject({ state: 'ChuaDat', score: 5, isReview: true });
    expect(n.PH101).toMatchObject({ state: 'ChuaDat', score: 3, isReview: false });
    expect(n.IT201).toMatchObject({ state: 'DangHoc', score: null });
    expect(n.MA102).toMatchObject({ state: 'KyToi', score: null });
    expect(n.AI301.state).toBe('KyToi');
    expect(n.AI302.state).toBe('ChuaHoc');
  });

  it('gives each course its term in the student plan, null when not in the plan (column layout)', async () => {
    const { sv } = await scenario();
    const n = byCode(await service.knowledgeMap(sv.id));
    expect(n.MA101.term).toBe('2025-1');
    expect(n.MA102.term).toBe('2026-2');
    expect(n.AI302.term).toBe('2027-1');
  });

  it('returns directed prerequisite edges between course ids', async () => {
    const { sv, ids } = await scenario();
    const map = await service.knowledgeMap(sv.id);
    expect(map.edges).toEqual(
      expect.arrayContaining([
        { from: ids.gt1.id, to: ids.gt2.id },
        { from: ids.xs.id, to: ids.ai.id },
        { from: ids.xs.id, to: ids.ml.id },
      ]),
    );
    expect(map.edges).toHaveLength(3);
  });

  it('lists materials per course with copy status, main textbook first', async () => {
    const { sv, ids } = await scenario();
    const map = await service.knowledgeMap(sv.id);
    const items = map.materialsByCourse[ids.gt2.id];
    expect(items.map((i) => i.title.code)).toEqual(['GT2', 'BTGT2']);
    expect(items[0]).toMatchObject({ kind: 'GiaoTrinhChinh', availableCopies: 3, totalCopies: 3, waitingCount: 0, softCopyUrl: null });
    expect(items[1]).toMatchObject({ kind: 'ThamKhao', availableCopies: 0, totalCopies: 0, softCopyUrl: 'https://example.org/btgt2' });
    expect(map.materialsByCourse[ids.ml.id]).toBeUndefined();
  });

  it('gives a student without roadmap a safe empty map instead of an error', async () => {
    await scenario();
    const newcomer = await createStudent(prisma, 'Mới');
    const map = await service.knowledgeMap(newcomer.id);
    expect(map.hasProgress).toBe(false);
    expect(map.nodes.every((n) => n.state === 'ChuaHoc' && n.score === null && !n.isReview && n.term === null)).toBe(true);
  });

  it('builds the map for ~60 courses and ~200 materials quickly', async () => {
    const sv = await createStudent(prisma, 'Perf');
    const courses = await Promise.all(Array.from({ length: 60 }, (_, i) => course(`C${i}`, `Môn ${i}`)));
    await prisma.coursePrerequisite.createMany({
      data: courses.slice(1).map((c, i) => ({ courseId: c.id, prerequisiteId: courses[Math.floor(i / 2)].id })),
    });
    const titles = await Promise.all(Array.from({ length: 200 }, (_, i) => prisma.title.create({ data: { code: `T${i}`, name: `Sách ${i}` } })));
    await prisma.courseMaterial.createMany({
      data: titles.map((t, i) => ({ courseId: courses[i % 60].id, titleId: t.id, kind: i % 3 ? 'ThamKhao' : 'GiaoTrinhChinh' })),
    });
    await prisma.studentCourseProgress.createMany({
      data: courses.slice(0, 20).map((c, i) => ({ userId: sv.id, courseId: c.id, term: '2025-1', status: 'DaHoc', score: i % 10 })),
    });
    const started = Date.now();
    const map = await service.knowledgeMap(sv.id);
    expect(Date.now() - started).toBeLessThan(2000);
    expect(map.nodes).toHaveLength(60);
    expect(Object.values(map.materialsByCourse).flat()).toHaveLength(200);
  });
});
