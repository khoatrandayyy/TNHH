import { applyImportPlan, buildImportPlan, parseCurriculumCsv } from '../../prisma/curriculum/curriculum';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createTestPrisma, resetDb } from './db-helpers';

const HEADER = 'stt,ma_mon,ten_mon,ky,mon_to_hop,tien_quyet,tuong_duong';
const SE = [
  HEADER,
  '1,VOV114,Vovinam 1/3,0,,,VOV114',
  '2,MAE101,Mathematics for Engineering,1,,,MAE101',
  '3,MAS291,Statistics & Probability,4,,MAC101(>=4);MAE101(>=4),MAS291',
  '4,SDN302,"Server-Side với NodeJS, Express và MongoDB",7,x,VOV114(dat),SDN302;SDN301m',
  '5,SWT301,Software Testing,5,,SWE102(>=4),SWT301',
].join('\r\n');
const SS = [HEADER, '1,VOV114,Vovinam 1/3,0,,,VOV114', '2,MKT101,Marketing Principles,1,,,'].join('\n');

const plan = () =>
  buildImportPlan([
    { code: 'SE', name: 'Kỹ thuật phần mềm', rows: parseCurriculumCsv(SE, 'SE.csv') },
    { code: 'SS', name: 'Truyền thông', rows: parseCurriculumCsv(SS, 'SS.csv') },
  ]);

describe('Nhập khung chương trình theo ngành', () => {
  let prisma: PrismaService;

  beforeEach(async () => {
    prisma ??= createTestPrisma();
    await resetDb(prisma);
  });
  afterAll(() => prisma.$disconnect());

  it('reads quoted names, term 0, elective flag, prerequisite scores and equivalent codes', () => {
    const rows = parseCurriculumCsv(SE, 'SE.csv');
    expect(rows).toHaveLength(5);
    expect(rows[0]).toMatchObject({ position: 1, code: 'VOV114', semester: 0, isElectiveGroup: false, prerequisites: [] });
    expect(rows[3]).toEqual({
      position: 4,
      code: 'SDN302',
      name: 'Server-Side với NodeJS, Express và MongoDB',
      semester: 7,
      isElectiveGroup: true,
      prerequisites: [{ code: 'VOV114', minScore: null }],
      equivalentCodes: ['SDN302', 'SDN301m'],
    });
    expect(rows[2].prerequisites).toEqual([
      { code: 'MAC101', minScore: 4 },
      { code: 'MAE101', minScore: 4 },
    ]);
  });

  it.each([
    ['a missing column', `${HEADER}\n1,AAA101,Tên,1,,`],
    ['a bad term', `${HEADER}\n1,AAA101,Tên,mười,,,`],
    ['an unknown prerequisite format', `${HEADER}\n1,AAA101,Tên,1,,BBB101(>5),`],
    ['a repeated course code', `${HEADER}\n1,AAA101,Tên,1,,,\n2,AAA101,Tên,2,,,`],
    ['a wrong header', 'ma_mon,ten_mon\nAAA101,Tên'],
  ])('rejects %s, naming the file', (_case, csv) => {
    expect(() => parseCurriculumCsv(csv, 'bad.csv')).toThrow(/bad\.csv/);
  });

  it('shares courses between majors, makes MAS291 prerequisites alternatives and skips unknown codes', () => {
    const p = plan();
    expect(p.courses.map((c) => c.code).sort()).toEqual(['MAE101', 'MAS291', 'MKT101', 'SDN302', 'SWT301', 'VOV114']);
    expect(p.prerequisites).toEqual([
      { course: 'MAS291', prerequisite: 'MAE101', minScore: 4, alternativeGroup: 1 },
      { course: 'SDN302', prerequisite: 'VOV114', minScore: null, alternativeGroup: null },
    ]);
    expect(p.skipped).toEqual([
      { course: 'MAS291', prerequisite: 'MAC101' },
      { course: 'SWT301', prerequisite: 'SWE102' },
    ]);
  });

  it('writes nothing on a dry run', async () => {
    const summary = await applyImportPlan(prisma, plan(), { apply: false });
    expect(summary).toMatchObject({
      applied: false,
      migrated: true,
      majors: { create: 2, update: 0 },
      courses: { create: 6, update: 0 },
      curriculumCourses: { create: 7, update: 0 },
      prerequisites: { create: 2, update: 0 },
    });
    expect(await prisma.course.count()).toBe(0);
    expect(await prisma.major.count()).toBe(0);
  });

  it('writes with apply, keeps other courses and creates nothing twice', async () => {
    await prisma.course.create({ data: { code: 'MA101', name: 'Giải tích 1' } });
    await applyImportPlan(prisma, plan(), { apply: true });
    expect(await prisma.course.count()).toBe(7);
    expect(await prisma.curriculumCourse.count()).toBe(7);
    const mas = await prisma.course.findUniqueOrThrow({
      where: { code: 'MAS291' },
      include: { prerequisites: { include: { prerequisite: true } } },
    });
    expect(mas.prerequisites.map((r) => [r.prerequisite.code, r.minScore, r.alternativeGroup])).toEqual([['MAE101', 4, 1]]);

    const again = await applyImportPlan(prisma, plan(), { apply: true });
    for (const key of ['majors', 'courses', 'curriculumCourses', 'prerequisites'] as const) {
      expect(again[key]).toEqual({ create: 0, update: 0 });
    }
    expect(await prisma.course.count()).toBe(7);
  });

  it('updates only the rows that changed', async () => {
    await applyImportPlan(prisma, plan(), { apply: true });
    await prisma.course.update({ where: { code: 'MKT101' }, data: { name: 'Tên cũ' } });
    const summary = await applyImportPlan(prisma, plan(), { apply: true });
    expect(summary.courses).toEqual({ create: 0, update: 1 });
    expect((await prisma.course.findUniqueOrThrow({ where: { code: 'MKT101' } })).name).toBe('Marketing Principles');
  });
});
