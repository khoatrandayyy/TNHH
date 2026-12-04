import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { AppException } from '../../src/common/app.exception';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof AppException) return String(err.code);
    throw err;
  }
  throw new Error('expected the call to fail');
}

describe('SV-03/SV-05 – xem & hủy yêu cầu, BR-03 (CSDL thật)', () => {
  let prisma: PrismaService;
  let service: RequestsService;
  const sent: NotifyInput[] = [];
  let a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new RequestsService(prisma, new SystemConfigService(prisma), { notify: async (n) => void sent.push(n) });
  });
  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    [a, b, c] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B'), await createStudent(prisma, 'C')];
  });
  afterAll(() => prisma.$disconnect());

  /** Đầu sách 1 bản, A đang được giữ bản đó; trả về id yêu cầu của A và bản sao. */
  async function heldByA() {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });
    const { request } = await service.create(a, gt.id);
    await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangGiu' } });
    await prisma.borrowRequest.update({
      where: { id: request.id },
      data: { status: 'DuocGiu', copyId: copy.id, holdStartedAt: new Date(), holdExpiresAt: new Date(Date.now() + 3600e3) },
    });
    return { gt, copy, requestId: request.id };
  }

  it('cancelling a waiting request moves the people behind up one place (BR-02)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 0);
    await service.create(a, gt.id);
    const rb = (await service.create(b, gt.id)).request;
    const rc = (await service.create(c, gt.id)).request;
    expect(rc.position).toBe(3);

    const cancelled = await service.cancel(b, rb.id);
    expect(cancelled).toMatchObject({ status: 'DaHuy', position: null, closedAt: expect.any(String) });
    const after = await service.overview(c.id);
    expect(after.requests[0]).toMatchObject({ id: rc.id, position: 2 });
    expect(await prisma.borrowRequest.findUnique({ where: { id: rb.id } })).toMatchObject({ activeKey: null });
  });

  it('a cancelled title can be requested again (BR-09 frees the slot)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 0);
    const r = (await service.create(a, gt.id)).request;
    await service.cancel(a, r.id);
    await expect(service.create(a, gt.id)).resolves.toBeDefined();
  });

  it('cancelling a hold hands the copy to the head of the queue at once (BR-03)', async () => {
    const { gt, copy, requestId } = await heldByA();
    const rb = (await service.create(b, gt.id)).request;
    await service.create(c, gt.id);

    await service.cancel(a, requestId);
    const bNow = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: rb.id } });
    expect(bNow).toMatchObject({ status: 'DuocGiu', copyId: copy.id });
    expect(bNow.holdExpiresAt!.getTime() - bNow.holdStartedAt!.getTime()).toBe(48 * 60 * 60e3);
    expect(await prisma.copy.findUniqueOrThrow({ where: { id: copy.id } })).toMatchObject({ status: 'DangGiu', version: 1 });
    expect((await service.overview(c.id)).requests[0].position).toBe(1);
    expect(sent).toEqual([expect.objectContaining({ userId: b.id, type: 'HOLD_READY' })]);

    const actions = (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(['REQUEST_CANCELLED', 'HOLD_ASSIGNED', 'COPY_HOLD_REASSIGNED']));
  });

  it('cancelling a hold with nobody waiting sends the copy to Chờ về kệ', async () => {
    const { copy, requestId } = await heldByA();
    await service.cancel(a, requestId);
    expect(await prisma.copy.findUniqueOrThrow({ where: { id: copy.id } })).toMatchObject({ status: 'ChoVeKe' });
    expect(sent).toEqual([]);
  });

  it('only the owner can cancel, and only active requests', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 0);
    const r = (await service.create(a, gt.id)).request;
    expect(await errorCode(service.cancel(b, r.id))).toBe('REQUEST_NOT_FOUND');
    await service.cancel(a, r.id);
    expect(await errorCode(service.cancel(a, r.id))).toBe('REQUEST_NOT_CANCELLABLE');
  });

  it('a double cancel of a hold releases the copy only once', async () => {
    const { gt, requestId } = await heldByA();
    await service.create(b, gt.id);
    await service.create(c, gt.id);
    const results = await Promise.allSettled([service.cancel(a, requestId), service.cancel(a, requestId)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.borrowRequest.count({ where: { titleId: gt.id, status: 'DuocGiu' } })).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it('overview lists requests, loans, quota and the pickup place', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });
    const done = await prisma.borrowRequest.create({ data: { userId: a.id, titleId: gt.id, status: 'DaNhan', copyId: copy.id } });
    await prisma.loan.create({ data: { requestId: done.id, copyId: copy.id, userId: a.id, dueAt: new Date(Date.now() + 864e5) } });
    const other = await createTitle(prisma, 'DS', 'Đại số', 0);
    await service.create(a, other.id);

    const o = await service.overview(a.id);
    expect(o.requests.map((r) => r.status)).toEqual(['DangCho', 'DaNhan']);
    expect(o.loans).toEqual([expect.objectContaining({ status: 'DangMuon', copyBarcode: copy.barcode, title: expect.objectContaining({ code: 'GT' }) })]);
    expect(o.quota).toMatchObject({ activeHoldsAndLoans: 1, waiting: 1 });
    expect(o.pickupLocation).toEqual(expect.any(String));
  });
});
