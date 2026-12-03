import { CatalogService } from '../../src/catalog/catalog.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('TM-01 – link bản mềm của đầu sách (BR-14, CSDL thật)', () => {
  let prisma: PrismaService;
  let catalog: CatalogService;

  beforeAll(() => {
    prisma = createTestPrisma();
    catalog = new CatalogService(prisma);
  });

  beforeEach(() => resetDb(prisma));
  afterAll(() => prisma.$disconnect());

  it('updates, searches, and clears softCopyUrl on a title', async () => {
    const gt1 = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);

    const initial = await catalog.search('giai tich');
    expect(initial.items[0].softCopyUrl).toBeNull();

    const updated = await catalog.updateSoftCopy(gt1.id, 'https://thu-vien.dt06.test/gt1.pdf');
    expect(updated.softCopyUrl).toBe('https://thu-vien.dt06.test/gt1.pdf');

    const afterSet = await catalog.search('giai tich');
    expect(afterSet.items[0].softCopyUrl).toBe('https://thu-vien.dt06.test/gt1.pdf');

    const cleared = await catalog.updateSoftCopy(gt1.id, null);
    expect(cleared.softCopyUrl).toBeNull();

    const afterClear = await catalog.search('giai tich');
    expect(afterClear.items[0].softCopyUrl).toBeNull();
  });

  it('throws 404 when updating softCopyUrl for an unknown title id', async () => {
    await expect(
      catalog.updateSoftCopy('00000000-0000-4000-8000-000000000000', 'https://example.com/a.pdf'),
    ).rejects.toMatchObject({ status: 404, code: 'TITLE_NOT_FOUND' });
  });
});
