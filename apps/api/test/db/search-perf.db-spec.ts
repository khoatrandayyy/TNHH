import { formatCopyBarcode } from '@dt06/shared';
import type { Prisma } from '@prisma/client';
import { CatalogService } from '../../src/catalog/catalog.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createStudent, createTestPrisma, resetDb } from './db-helpers';

describe('QA-01 – Hiệu năng tìm kiếm trên ~10.000 bản sao (NFR-04 < 2000ms)', () => {
  let prisma: PrismaService;
  let catalog: CatalogService;

  beforeAll(async () => {
    prisma = createTestPrisma();
    catalog = new CatalogService(prisma);
    await resetDb(prisma);

    const subjects = [
      'Giải tích',
      'Đại số tuyến tính',
      'Xác suất thống kê',
      'Cấu trúc dữ liệu',
      'Kinh tế vi mô',
      'Lập trình hướng đối tượng',
      'Mạng máy tính',
      'Cơ sở dữ liệu',
    ];
    const totalTitles = 2000;
    const copiesPerTitle = 5;
    const batchTitles = 250;

    for (let start = 1; start <= totalTitles; start += batchTitles) {
      const end = Math.min(start + batchTitles - 1, totalTitles);
      const titleData: Prisma.TitleCreateManyInput[] = [];
      for (let n = start; n <= end; n++) {
        titleData.push({
          code: `BM${String(n).padStart(4, '0')}`,
          name: `${subjects[n % subjects.length]} – tập ${n}`,
          author: 'Dữ liệu benchmark',
        });
      }
      await prisma.title.createMany({ data: titleData });

      const titles = await prisma.title.findMany({
        where: { code: { in: titleData.map((t) => t.code) } },
        select: { id: true, code: true },
      });
      const copyData: Prisma.CopyCreateManyInput[] = titles.flatMap((t) =>
        Array.from({ length: copiesPerTitle }, (_, i) => ({
          barcode: formatCopyBarcode(t.code, i + 1),
          titleId: t.id,
        })),
      );
      await prisma.copy.createMany({ data: copyData });
    }

    const sv = await createStudent(prisma, 'Sinh viên Benchmark');
    const firstTitle = await prisma.title.findFirstOrThrow({ where: { code: 'BM0008' } });
    await prisma.borrowRequest.create({
      data: {
        userId: sv.id,
        titleId: firstTitle.id,
        status: 'DangCho',
        activeKey: `${sv.id}:${firstTitle.id}`,
      },
    });
  }, 60_000);

  afterAll(() => prisma.$disconnect());

  it('has 10,000 copies seeded cleanly', async () => {
    const [titleCount, copyCount] = await Promise.all([prisma.title.count(), prisma.copy.count()]);
    expect(titleCount).toBe(2000);
    expect(copyCount).toBe(10000);
  });

  it.each([
    ['unaccented query', 'giai tich', 250],
    ['accented query', 'Giải tích', 250],
    ['multi-word partial query', 'cau truc du lieu', 250],
    ['empty query browse', '', 2000],
  ])('completes %s in well under 2000ms (%s -> total %d)', async (_label, query, expectedTotal) => {
    const start = performance.now();
    const res = await catalog.search(query);
    const elapsedMs = performance.now() - start;

    expect(res.total).toBe(expectedTotal);
    expect(res.items).toHaveLength(20);
    expect(res.items[0]).toMatchObject({
      availableCopies: 5,
      totalCopies: 5,
    });
    expect(elapsedMs).toBeLessThan(2000);
  });
});
