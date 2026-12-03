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
