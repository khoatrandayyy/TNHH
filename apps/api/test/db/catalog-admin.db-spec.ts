import type { AuthUser } from '../../src/auth/auth.types';
import { CatalogService } from '../../src/catalog/catalog.service';
import { AppException } from '../../src/common/app.exception';
import { HoldsService } from '../../src/holds/holds.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStaff, createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

async function failure(promise: Promise<unknown>): Promise<AppException> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof AppException) return err;
    throw err;
  }
  throw new Error('expected the call to fail');
}

describe('NV-06 – danh mục tối giản (CSDL thật)', () => {
  let prisma: PrismaService;
  let catalog: CatalogService;
  let requests: RequestsService;
  let holds: HoldsService;
  let nv: AuthUser, a: AuthUser, b: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    catalog = new CatalogService(prisma);
    requests = new RequestsService(prisma, config, { notify: async () => undefined });
    holds = new HoldsService(prisma, config, requests);
  });
  beforeEach(async () => {
    await resetDb(prisma);
    nv = await createStaff(prisma);
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });
  afterAll(() => prisma.$disconnect());

  it('a new title shows up in the student search (SV-01), with no copies yet', async () => {
    const t = await catalog.createTitle({ code: 'XSTK', name: 'Xác suất thống kê', author: 'Đặng Hùng Thắng' });
    expect(t).toMatchObject({ code: 'XSTK', name: 'Xác suất thống kê' });
    const found = await catalog.search('xac suat');
    expect(found.items).toEqual([expect.objectContaining({ id: t.id, totalCopies: 0, availableCopies: 0 })]);
  });

  it('refuses a duplicate title code with 409', async () => {
    await catalog.createTitle({ code: 'GT1', name: 'Giải tích 1', author: null });
    const err = await failure(catalog.createTitle({ code: 'GT1', name: 'Giải tích 1 bản khác', author: null }));
    expect([err.getStatus(), err.code]).toEqual([409, 'TITLE_CODE_DUPLICATE']);
  });

  it('generates the next copy codes after the highest existing one, all Sẵn sàng with audit', async () => {
    const t = await createTitle(prisma, 'GT1', 'Giải tích 1', 2);
    expect(await catalog.nextBarcodes(t.id, 1)).toEqual(['GT1-003']);

    const result = await catalog.addCopies(nv, t.id, { count: 2 });
    expect(result).toMatchObject({ barcodes: ['GT1-003', 'GT1-004'], pendingHolds: 0, title: { code: 'GT1' } });
    expect(await prisma.copy.findMany({ where: { titleId: t.id, barcode: { in: result.barcodes } }, select: { status: true } })).toEqual([
      { status: 'SanSang' },
      { status: 'SanSang' },
    ]);
    expect(await prisma.auditLog.count({ where: { action: 'COPY_CREATED', toStatus: 'SanSang', actorId: nv.id } })).toBe(2);
    expect((await catalog.search('giai tich 1')).items[0]).toMatchObject({ totalCopies: 4, availableCopies: 4 });
  });

  it('accepts one explicit copy code, and a duplicate code is a 409 that adds nothing', async () => {
    const t = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    expect((await catalog.addCopies(nv, t.id, { barcode: 'GT1-050' })).barcodes).toEqual(['GT1-050']);
    expect(await catalog.nextBarcodes(t.id, 1)).toEqual(['GT1-051']);

    const err = await failure(catalog.addCopies(nv, t.id, { barcode: 'GT1-001' }));
    expect([err.getStatus(), err.code]).toEqual([409, 'COPY_BARCODE_DUPLICATE']);
    expect(await prisma.copy.count({ where: { titleId: t.id } })).toBe(2);
  });

  it('a new copy of a title with a queue puts the queue head into "Cần giữ bản" (BR-04)', async () => {
    const t = await createTitle(prisma, 'GT1', 'Giải tích 1', 0);
    const ra = (await requests.create(a, t.id)).request;
    await requests.create(b, t.id);
    expect(await holds.pending()).toEqual([]);

    const result = await catalog.addCopies(nv, t.id, { count: 1 });
    expect(result.pendingHolds).toBe(1);
    expect((await holds.pending()).map((p) => p.requestId)).toEqual([ra.id]);
  });

  it('two staff adding copies at once never create the same code', async () => {
    const t = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const [x, y] = await Promise.all([catalog.addCopies(nv, t.id, { count: 2 }), catalog.addCopies(nv, t.id, { count: 2 })]);
    expect(new Set([...x.barcodes, ...y.barcodes]).size).toBe(4);
    expect(await prisma.copy.count({ where: { titleId: t.id } })).toBe(5);
  });

  it('404 for an unknown title', async () => {
    const missing = '00000000-0000-4000-8000-000000000000';
    expect((await failure(catalog.addCopies(nv, missing, { count: 1 }))).code).toBe('TITLE_NOT_FOUND');
    expect((await failure(catalog.nextBarcodes(missing, 1))).code).toBe('TITLE_NOT_FOUND');
  });
});
