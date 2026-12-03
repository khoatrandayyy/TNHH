import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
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

describe('NV-01 – Cần giữ bản & giữ bản (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holds: HoldsService;
  const sent: NotifyInput[] = [];
  let nv: AuthUser, nv2: AuthUser, a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    requests = new RequestsService(prisma, config, { notify: async (n) => void sent.push(n) });
    holds = new HoldsService(prisma, config, requests);
  });
  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    [nv, nv2] = [await createStaff(prisma), await createStaff(prisma)];
    [a, b, c] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B'), await createStudent(prisma, 'C')];
  });
  afterAll(() => prisma.$disconnect());

  it('lists only the heads of each queue, as many as there are free copies, oldest first (BR-04)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 2);
    const ds = await createTitle(prisma, 'DS', 'Đại số', 0);
    const ra = (await requests.create(a, gt.id)).request;
    await requests.create(a, ds.id); // không có bản rảnh → không vào danh sách
    const rb = (await requests.create(b, gt.id)).request;
    await requests.create(c, gt.id); // vị trí 3, chỉ có 2 bản

    const pending = await holds.pending();
    expect(pending.map((p) => p.requestId)).toEqual([ra.id, rb.id]);
    expect(pending[0]).toMatchObject({
      position: 1,
      student: { id: a.id, fullName: 'A' },
      title: { code: 'GT' },
      copies: [expect.objectContaining({ barcode: 'GT-001', status: 'SanSang' }), expect.objectContaining({ barcode: 'GT-002' })],
    });
  });

  it('a copy waiting to be reshelved can be held too', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    await prisma.copy.updateMany({ where: { titleId: gt.id }, data: { status: 'ChoVeKe' } });
    const ra = (await requests.create(a, gt.id)).request;
    expect((await holds.pending())[0]).toMatchObject({ requestId: ra.id, copies: [expect.objectContaining({ status: 'ChoVeKe' })] });

    await holds.assign(nv, ra.id, 'gt-001');
    expect(await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } })).toMatchObject({ status: 'DangGiu' });
  });

  it('holding a copy sets hold expiry, writes the audit log and notifies the student (SV-04)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const ra = (await requests.create(a, gt.id)).request;

    const result = await holds.assign(nv, ra.id, ' gt-001 ');
    expect(result).toMatchObject({ requestId: ra.id, copyBarcode: 'GT-001', student: { id: a.id }, title: { code: 'GT' } });

    const req = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: ra.id } });
    expect(req.status).toBe('DuocGiu');
    expect(req.holdExpiresAt!.getTime() - req.holdStartedAt!.getTime()).toBe(48 * 3600e3);
    expect(req.activeKey).not.toBeNull();
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT-001' } })).toMatchObject({ status: 'DangGiu', version: 1 });

    const logs = await prisma.auditLog.findMany({ where: { actorId: nv.id } });
    expect(logs.map((l) => [l.action, l.fromStatus, l.toStatus]).sort()).toEqual([
      ['COPY_HOLD_ASSIGNED', 'SanSang', 'DangGiu'],
      ['HOLD_ASSIGNED', 'DangCho', 'DuocGiu'],
    ]);
    expect(sent).toEqual([expect.objectContaining({ userId: a.id, type: 'HOLD_READY' })]);
    expect(await holds.pending()).toEqual([]);
  });

  it('uses the demo hold duration when demo mode is on (BR-05, NFR-06)', async () => {
    await prisma.systemConfig.create({ data: { key: 'demoMode', value: true } });
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await holds.assign(nv, ra.id, 'GT-001');
    const req = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: ra.id } });
    expect(req.holdExpiresAt!.getTime() - req.holdStartedAt!.getTime()).toBe(2 * 60e3);
  });

  it('refuses someone further back in line while an earlier request still waits (BR-02)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    await requests.create(a, gt.id);
    const rb = (await requests.create(b, gt.id)).request;
    const err = await failure(holds.assign(nv, rb.id, 'GT-001'));
    expect([err.getStatus(), err.code]).toEqual([409, 'HOLD_NOT_IN_LINE']);
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT-001' } })).toMatchObject({ status: 'SanSang' });
  });

  it('rejects a copy of another title, an unknown code and a copy already held', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 2);
    await createTitle(prisma, 'DS', 'Đại số', 1);
    const ra = (await requests.create(a, gt.id)).request;
    const rb = (await requests.create(b, gt.id)).request;

    expect((await failure(holds.assign(nv, ra.id, 'DS-001'))).code).toBe('HOLD_COPY_WRONG_TITLE');
    expect((await failure(holds.assign(nv, ra.id, 'XX-999'))).code).toBe('HOLD_COPY_NOT_FOUND');

    await holds.assign(nv, ra.id, 'GT-001');
    const taken = await failure(holds.assign(nv, rb.id, 'GT-001'));
    expect([taken.getStatus(), taken.code]).toEqual([409, 'HOLD_COPY_UNAVAILABLE']);
    const again = await failure(holds.assign(nv, ra.id, 'GT-002'));
    expect([again.getStatus(), again.code]).toEqual([409, 'HOLD_REQUEST_NOT_WAITING']);
  });

  it('two staff holding the same copy at once: exactly one succeeds, the other gets 409 (BR-01, NFR-03)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const ra = (await requests.create(a, gt.id)).request;
    const results = await Promise.allSettled([holds.assign(nv, ra.id, 'GT-001'), holds.assign(nv2, ra.id, 'GT-001')]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(AppException);
    expect((rejected.reason as AppException).getStatus()).toBe(409);
    expect(await prisma.auditLog.count({ where: { action: 'HOLD_ASSIGNED' } })).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it('two staff holding the same copy for two different students: only one gets it', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 2);
    const ra = (await requests.create(a, gt.id)).request;
    const rb = (await requests.create(b, gt.id)).request;
    const results = await Promise.allSettled([holds.assign(nv, ra.id, 'GT-001'), holds.assign(nv2, rb.id, 'GT-001')]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.borrowRequest.count({ where: { copy: { barcode: 'GT-001' } } })).toBe(1);
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT-001' } })).toMatchObject({ status: 'DangGiu', version: 1 });
  });
});
