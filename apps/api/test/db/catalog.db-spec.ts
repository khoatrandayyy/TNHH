import { CatalogService } from '../../src/catalog/catalog.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('SV-01 – tìm học liệu (CSDL thật)', () => {
  let prisma: PrismaService;
  let catalog: CatalogService;

  beforeAll(async () => {
    prisma = createTestPrisma();
    catalog = new CatalogService(prisma);
    await resetDb(prisma);
    const gt1 = await createTitle(prisma, 'GT1', 'Giải tích 1', 5);
    await createTitle(prisma, 'GT2', 'Giải tích 2', 3);
    await createTitle(prisma, 'DSTT', 'Đại số tuyến tính', 2);
    await createTitle(prisma, 'PCT', '100% Lập trình C_cơ bản', 1);

    // GT1: 2 bản đang mượn, 1 bản chờ về kệ (vẫn giữ được) → còn 3/5; 2 người đang chờ.
    const copies = await prisma.copy.findMany({ where: { titleId: gt1.id }, orderBy: { barcode: 'asc' } });
    await prisma.copy.updateMany({ where: { id: { in: [copies[0].id, copies[1].id] } }, data: { status: 'DangMuon' } });
    await prisma.copy.update({ where: { id: copies[2].id }, data: { status: 'ChoVeKe' } });
    for (const name of ['A', 'B']) {
      const sv = await createStudent(prisma, name);
      await prisma.borrowRequest.create({ data: { userId: sv.id, titleId: gt1.id, status: 'DangCho', activeKey: `${sv.id}:${gt1.id}` } });
    }
  });
  afterAll(() => prisma.$disconnect());

  it('matches without accents and ignores case', async () => {
    const res = await catalog.search('GIAI tich');
    expect(res.total).toBe(2);
    expect(res.items.map((i) => i.name).sort()).toEqual(['Giải tích 1', 'Giải tích 2']);
  });

  it('matches with accents and the letter đ', async () => {
    expect((await catalog.search('Đại số')).items.map((i) => i.code)).toEqual(['DSTT']);
    expect((await catalog.search('dai so')).items.map((i) => i.code)).toEqual(['DSTT']);
  });

  it('counts available (Sẵn sàng + Chờ về kệ) / total copies and waiting students', async () => {
    const gt1 = (await catalog.search('giai tich 1')).items[0];
    expect(gt1).toMatchObject({ code: 'GT1', availableCopies: 3, totalCopies: 5, waitingCount: 2 });
  });

  it('treats % and _ as literal characters', async () => {
    expect((await catalog.search('100%')).items.map((i) => i.code)).toEqual(['PCT']);
    expect((await catalog.search('C_co')).items.map((i) => i.code)).toEqual(['PCT']);
    expect((await catalog.search('%')).items.map((i) => i.code)).toEqual(['PCT']);
    expect((await catalog.search('_')).items.map((i) => i.code)).toEqual(['PCT']);
  });

  it('returns nothing for an unknown title', async () => {
    expect(await catalog.search('khong ton tai')).toEqual({ query: 'khong ton tai', total: 0, items: [] });
  });

  it('lists every title by name when the query is empty', async () => {
    const res = await catalog.search('   ');
    expect(res.total).toBe(4);
  });
});
