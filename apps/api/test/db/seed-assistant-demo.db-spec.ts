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
    await prisma.user.create({ data: { id: randomUUID(), email: 'sv.a@dt06.test', fullName: 'A', role: 'SV', studentCode: 'SE180001' } });
  });
  afterAll(() => prisma.$disconnect());

  it('links one main textbook per existing course, skips missing courses and is idempotent', async () => {
    const first = await seedAssistantDemo(prisma);
    const second = await seedAssistantDemo(prisma);
    expect(second).toEqual({ ...first, students: 0, progress: 0 });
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

  it('adds fake demo transcripts for existing courses, keeps existing rows and inserts nothing on a second run', async () => {
    const prf = await prisma.course.create({ data: { code: 'PRF192', name: 'Programming Fundamentals' } });
    const pro = await prisma.course.create({ data: { code: 'PRO192', name: 'Object-Oriented Programming' } });
    await prisma.title.create({ data: { code: 'OOP', name: 'Lập trình hướng đối tượng với Java' } });
    const a = await prisma.user.findUniqueOrThrow({ where: { email: 'sv.a@dt06.test' } });
    await prisma.studentCourseProgress.create({ data: { userId: a.id, courseId: prf.id, term: '2024-1', status: 'DaHoc', score: 9 } });

    const first = await seedAssistantDemo(prisma);
    const second = await seedAssistantDemo(prisma);

    expect([first.progress, second.progress]).toEqual([1, 0]);
    const rows = await prisma.studentCourseProgress.findMany({
      where: { userId: a.id },
      orderBy: { term: 'asc' },
      select: { courseId: true, term: true, status: true, score: true },
    });
    expect(rows).toEqual([
      { courseId: prf.id, term: '2024-1', status: 'DaHoc', score: 9 },
      { courseId: pro.id, term: '2026-1', status: 'DaHoc', score: 5.2 },
    ]);
    expect(await prisma.courseMaterial.findFirst({ where: { courseId: pro.id }, select: { kind: true, title: { select: { code: true } } } })).toEqual({
      kind: 'GiaoTrinhChinh',
      title: { code: 'OOP' },
    });
  });

  it('adds no transcript when the demo student belongs to another major', async () => {
    await prisma.course.create({ data: { code: 'PRF192', name: 'Programming Fundamentals' } });
    const ss = await prisma.major.findUniqueOrThrow({ where: { code: 'SS' } });
    await prisma.user.update({ where: { email: 'sv.a@dt06.test' }, data: { majorId: ss.id, currentSemester: 3 } });
    expect((await seedAssistantDemo(prisma)).progress).toBe(0);
    expect(await prisma.studentCourseProgress.count()).toBe(0);
  });
});
