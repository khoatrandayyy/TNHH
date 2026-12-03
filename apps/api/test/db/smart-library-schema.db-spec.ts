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
