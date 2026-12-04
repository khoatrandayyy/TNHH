import { randomUUID } from 'node:crypto';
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
      WHERE relname IN ('courses', 'course_prerequisites', 'student_course_progress', 'course_materials', 'chat_daily_usage', 'majors', 'curriculum_courses')`;
    expect(rows).toHaveLength(7);
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it('reads the review threshold (BR-15) with 6.5 as default and honours an override', async () => {
    const config = new SystemConfigService(prisma);
    expect(await config.reviewScoreThreshold()).toBe(6.5);
    await prisma.systemConfig.create({ data: { key: 'reviewScoreThreshold', value: 5 } });
    expect(await config.reviewScoreThreshold()).toBe(5);
  });

  it('stores a major curriculum, a student major and prerequisite score rules', async () => {
    const sv = await createStudent(prisma, 'SE');
    const major = await prisma.major.create({ data: { code: 'SE', name: 'Kỹ thuật phần mềm' } });
    const prf = await prisma.course.create({ data: { code: 'PRF192', name: 'Programming Fundamentals' } });
    const pro = await prisma.course.create({ data: { code: 'PRO192', name: 'Object-Oriented Programming' } });
    await prisma.curriculumCourse.createMany({
      data: [
        { majorId: major.id, courseId: prf.id, semester: 1, position: 10 },
        { majorId: major.id, courseId: pro.id, semester: 2, position: 15, equivalentCodes: ['PRO192'] },
      ],
    });
    await prisma.coursePrerequisite.create({ data: { courseId: pro.id, prerequisiteId: prf.id, minScore: 4 } });
    await prisma.user.update({ where: { id: sv.id }, data: { majorId: major.id } });

    const loaded = await prisma.user.findUniqueOrThrow({
      where: { id: sv.id },
      include: { major: { include: { courses: { orderBy: { position: 'asc' } } } } },
    });
    expect(loaded.major?.courses.map((c) => [c.semester, c.isElectiveGroup, c.equivalentCodes])).toEqual([
      [1, false, []],
      [2, false, ['PRO192']],
    ]);
    const prerequisite = await prisma.coursePrerequisite.findFirstOrThrow({ where: { courseId: pro.id } });
    expect(prerequisite).toMatchObject({ minScore: 4, alternativeGroup: null });
  });

  it('rejects a current semester outside 0–9', async () => {
    const sv = await createStudent(prisma);
    await expect(prisma.user.update({ where: { id: sv.id }, data: { currentSemester: 10 } })).rejects.toThrow(/users_current_semester_range/);
  });

  it('accepts the AD role and a disabled date on users', async () => {
    const admin = await prisma.user.create({
      data: { id: randomUUID(), email: `ad-${randomUUID().slice(0, 6)}@dt06.test`, fullName: 'Admin', role: 'AD', disabledAt: new Date('2026-12-05') },
    });
    expect(admin).toMatchObject({ role: 'AD', disabledAt: new Date('2026-12-05') });
  });
});
