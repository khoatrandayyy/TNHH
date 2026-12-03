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

  /** Khung SE: VOV (kỳ dự bị) → PRF (kỳ 1) → PRO (kỳ 2); khung SS: MKT (kỳ 1). */
  async function curricula() {
    const base = await scenario();
    const se = await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
    const ss = await prisma.major.create({ data: { code: 'SS', name: 'Truyền thông' } });
    const vov = await course('VOV114', 'Vovinam');
    const prf = await course('PRF192', 'Programming Fundamentals');
    const pro = await course('PRO192', 'Object-Oriented Programming');
    const mkt = await course('MKT101', 'Marketing Principles');
    await prisma.curriculumCourse.createMany({
      data: [
        { majorId: se.id, courseId: vov.id, semester: 0, position: 1 },
        { majorId: se.id, courseId: prf.id, semester: 1, position: 2 },
        { majorId: se.id, courseId: pro.id, semester: 2, position: 3 },
        { majorId: ss.id, courseId: vov.id, semester: 0, position: 1 },
        { majorId: ss.id, courseId: mkt.id, semester: 1, position: 2 },
      ],
    });
    await prisma.coursePrerequisite.createMany({
      data: [
        { courseId: pro.id, prerequisiteId: prf.id, minScore: 4 },
        { courseId: pro.id, prerequisiteId: base.ids.gt1.id },
      ],
    });
    return { ...base, se, ss, extra: { vov, prf, pro, mkt } };
  }

  it('shows a student with a major its curriculum plus the courses they have progress in', async () => {
    const { sv, se, ids, extra, titles } = await curricula();
    await prisma.user.update({ where: { id: sv.id }, data: { majorId: se.id } });
    const map = await service.knowledgeMap(sv.id);
    const n = byCode(map);
    expect(map.major).toEqual({ code: 'SE', name: 'Kỹ thuật phần mềm' });
    expect(Object.keys(n).sort()).toEqual(['AI301', 'AI302', 'IT201', 'MA101', 'MA102', 'MA201', 'PH101', 'PRF192', 'PRO192', 'VOV114']);
    expect(n.VOV114).toMatchObject({ semester: 0, term: null, state: 'ChuaHoc' });
    expect(n.PRO192.semester).toBe(2);
    expect(n.MA101).toMatchObject({ semester: null, term: '2025-1' });
    expect(map.edges).toEqual(expect.arrayContaining([{ from: extra.prf.id, to: extra.pro.id }, { from: ids.gt1.id, to: extra.pro.id }]));
    expect(map.materialsByCourse[ids.gt2.id].map((m) => m.title.id)).toContain(titles.tGt2.id);
  });

  it('shows a student without roadmap the whole curriculum of their major', async () => {
    const { se } = await curricula();
    const newcomer = await createStudent(prisma, 'Mới');
    await prisma.user.update({ where: { id: newcomer.id }, data: { majorId: se.id } });
    const map = await service.knowledgeMap(newcomer.id);
    expect(map.hasProgress).toBe(false);
    expect(map.nodes.map((n) => n.code)).toEqual(['PRF192', 'PRO192', 'VOV114']);
    expect(map.edges).toHaveLength(1);
    expect(map.materialsByCourse).toEqual({});
  });

  it('marks the next-semester curriculum courses as upcoming and their weak prerequisites for review', async () => {
    const { sv, se, extra } = await curricula();
    await prisma.user.update({ where: { id: sv.id }, data: { majorId: se.id, currentSemester: 1 } });
    await prisma.studentCourseProgress.create({ data: { userId: sv.id, courseId: extra.prf.id, term: '2026-1', status: 'DaHoc', score: 5.2 } });
    const n = byCode(await service.knowledgeMap(sv.id));
    expect(n.PRO192).toMatchObject({ state: 'KyToi', term: null, semester: 2 });
    expect(n.PRF192).toMatchObject({ state: 'ChuaDat', isReview: true });
    // Dòng lộ trình "Kỳ tới" ngoài kỳ tới của khung không còn được tính, giống trang Gợi ý kỳ tới.
    expect(n.MA102.state).toBe('ChuaHoc');
    expect(n.MA201.isReview).toBe(false);
  });

  it('keeps curriculum-only courses off the map of a student without a major', async () => {
    const { sv, extra } = await curricula();
    const before = await service.knowledgeMap(sv.id);
    expect(before.major).toBeNull();
    expect(Object.keys(byCode(before)).sort()).toEqual(['AI301', 'AI302', 'IT201', 'MA101', 'MA102', 'MA201', 'PH101']);
    expect(before.edges).toHaveLength(3);

    await prisma.studentCourseProgress.create({ data: { userId: sv.id, courseId: extra.prf.id, term: '2026-2', status: 'KyToi' } });
    const after = await service.knowledgeMap(sv.id);
    expect(byCode(after).PRF192).toMatchObject({ state: 'KyToi', semester: null });
    expect(byCode(after).PRO192).toBeUndefined();
    expect(after.edges).toHaveLength(3);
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
