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
    svB = await studentWithCode(prisma, 'SS180002');
    svD = await studentWithCode(prisma, 'SE180004');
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
