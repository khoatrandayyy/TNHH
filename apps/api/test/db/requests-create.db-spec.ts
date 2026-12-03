import type { AuthUser } from '../../src/auth/auth.types';
import { AppException } from '../../src/common/app.exception';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

/** Bắt mã lỗi nghiệp vụ của một lời gọi. */
async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (err) {
    if (err instanceof AppException) return String(err.code);
    throw err;
  }
  throw new Error('expected the call to fail');
}

describe('SV-02 – gửi yêu cầu & hàng chờ FIFO (CSDL thật)', () => {
  let prisma: PrismaService;
  let service: RequestsService;
  let a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    service = new RequestsService(prisma, new SystemConfigService(prisma), { notify: async () => undefined });
  });
  beforeEach(async () => {
    await resetDb(prisma);
    [a, b, c] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B'), await createStudent(prisma, 'C')];
  });
  afterAll(() => prisma.$disconnect());

  it('title with a free copy → Đang chờ, waiting for the library to hold a copy (BR-04)', async () => {
    const gt1 = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const { request, quota } = await service.create(a, gt1.id);
    expect(request).toMatchObject({ status: 'DangCho', position: 1, awaitingHold: true, title: { code: 'GT1' } });
    expect(quota).toMatchObject({ waiting: 1, activeHoldsAndLoans: 0, maxWaitingRequests: 5, maxActiveHoldsAndLoans: 3 });
  });

  it('no free copy → FIFO positions 1, 2 (BR-02)', async () => {
    const gt2 = await createTitle(prisma, 'GT2', 'Giải tích 2', 1);
    await prisma.copy.updateMany({ where: { titleId: gt2.id }, data: { status: 'DangMuon' } });
    const first = await service.create(b, gt2.id);
    const second = await service.create(c, gt2.id);
    expect(first.request).toMatchObject({ position: 1, awaitingHold: false });
    expect(second.request).toMatchObject({ position: 2, awaitingHold: false });
  });

  it('only as many waiters as free copies are told a copy will be held', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    expect((await service.create(a, gt.id)).request.awaitingHold).toBe(true);
    expect((await service.create(b, gt.id)).request).toMatchObject({ position: 2, awaitingHold: false });
  });

  it('writes an audit log entry (BR-12)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const { request } = await service.create(a, gt.id);
    const logs = await prisma.auditLog.findMany({ where: { entityId: request.id } });
    expect(logs).toEqual([expect.objectContaining({ action: 'REQUEST_CREATED', toStatus: 'DangCho', actorType: 'USER', actorId: a.id })]);
  });

  it('rejects a second active request for the same title (BR-09)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    await service.create(a, gt.id);
    expect(await errorCode(service.create(a, gt.id))).toBe('REQUEST_DUPLICATE');
  });

  it('rejects a title the student is currently borrowing (BR-09)', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });
    const done = await prisma.borrowRequest.create({ data: { userId: a.id, titleId: gt.id, status: 'DaNhan', copyId: copy.id } });
    await prisma.loan.create({ data: { requestId: done.id, copyId: copy.id, userId: a.id, dueAt: new Date(Date.now() + 864e5) } });
    expect(await errorCode(service.create(a, gt.id))).toBe('REQUEST_ALREADY_BORROWING');
  });

  it('rejects when holds + loans reach 3 (BR-08)', async () => {
    for (let i = 1; i <= 3; i++) {
      const t = await createTitle(prisma, `H${i}`, `Giữ ${i}`, 1);
      const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: t.id } });
      await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangGiu' } });
      await prisma.borrowRequest.create({
        data: { userId: a.id, titleId: t.id, status: 'DuocGiu', copyId: copy.id, activeKey: `${a.id}:${t.id}` },
      });
    }
    const next = await createTitle(prisma, 'NEW', 'Mới', 1);
    expect(await errorCode(service.create(a, next.id))).toBe('REQUEST_LIMIT_ACTIVE');
  });

  it('rejects the 6th waiting request (BR-08)', async () => {
    for (let i = 1; i <= 5; i++) await service.create(a, (await createTitle(prisma, `W${i}`, `Chờ ${i}`, 0)).id);
    const sixth = await createTitle(prisma, 'W6', 'Chờ 6', 0);
    expect(await errorCode(service.create(a, sixth.id))).toBe('REQUEST_LIMIT_WAITING');
  });

  it('reads limits from system_configs', async () => {
    await prisma.systemConfig.create({ data: { key: 'maxWaitingRequests', value: 1 } });
    await service.create(a, (await createTitle(prisma, 'X1', 'X 1', 0)).id);
    expect(await errorCode(service.create(a, (await createTitle(prisma, 'X2', 'X 2', 0)).id))).toBe('REQUEST_LIMIT_WAITING');
  });

  /** Tạo một lượt mượn cho SV: đang mượn (hạn `dueAt`) hoặc đã trả lúc `returnedAt` (trễ hay không theo `late`). */
  async function makeLoan(
    user: AuthUser,
    code: string,
    opts: { dueAt: Date; returnedAt?: Date; late?: boolean },
  ): Promise<void> {
    const t = await createTitle(prisma, code, `Sách ${code}`, 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: t.id } });
    if (!opts.returnedAt) await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangMuon' } });
    const req = await prisma.borrowRequest.create({ data: { userId: user.id, titleId: t.id, status: 'DaNhan', copyId: copy.id } });
    await prisma.loan.create({
      data: {
        requestId: req.id,
        copyId: copy.id,
        userId: user.id,
        dueAt: opts.dueAt,
        ...(opts.returnedAt ? { status: 'DaTra', returnedAt: opts.returnedAt, isOverdue: opts.late ?? false } : {}),
      },
    });
  }

  it('blocks new requests while a loan is past its due date (BR-21)', async () => {
    await makeLoan(a, 'OD', { dueAt: new Date(Date.now() - 60_000) });
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    expect(await errorCode(service.create(a, gt.id))).toBe('REQUEST_BLOCKED_OVERDUE');
    // SV khác không bị ảnh hưởng.
    await expect(service.create(b, gt.id)).resolves.toBeDefined();
  });

  it('blocks for 7 days after the 3rd late return, then lets the student request again (BR-21)', async () => {
    const day = 864e5;
    const now = Date.now();
    await makeLoan(a, 'L1', { dueAt: new Date(now - 30 * day), returnedAt: new Date(now - 29 * day), late: true });
    await makeLoan(a, 'L2', { dueAt: new Date(now - 20 * day), returnedAt: new Date(now - 19 * day), late: true });
    await makeLoan(a, 'OK', { dueAt: new Date(now - 10 * day), returnedAt: new Date(now - 11 * day), late: false });
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 3);
    // Mới 2 lần trễ → chưa chặn.
    await expect(service.create(a, gt.id)).resolves.toBeDefined();

    await makeLoan(a, 'L3', { dueAt: new Date(now - 3 * day), returnedAt: new Date(now - 2 * day), late: true });
    const gt2 = await createTitle(prisma, 'GT2', 'Giải tích 2', 1);
    expect(await errorCode(service.create(a, gt2.id))).toBe('REQUEST_BLOCKED_LATE_RETURNS');

    // Lần trễ gần nhất đã qua hơn 7 ngày → hết khóa.
    await prisma.loan.updateMany({ where: { userId: a.id, isOverdue: true }, data: { returnedAt: new Date(now - 8 * day) } });
    await expect(service.create(a, gt2.id)).resolves.toBeDefined();
  });

  it('late-return threshold and block time come from system_configs (BR-21)', async () => {
    await prisma.systemConfig.create({ data: { key: 'lateReturnBlockThreshold', value: 1 } });
    await makeLoan(a, 'L1', { dueAt: new Date(Date.now() - 2 * 864e5), returnedAt: new Date(Date.now() - 864e5), late: true });
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    expect(await errorCode(service.create(a, gt.id))).toBe('REQUEST_BLOCKED_LATE_RETURNS');
  });

  it('404 for an unknown title', async () => {
    expect(await errorCode(service.create(a, '00000000-0000-4000-8000-000000000000'))).toBe('TITLE_NOT_FOUND');
  });

  it('double click on the same title creates only one request', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const results = await Promise.allSettled([service.create(a, gt.id), service.create(a, gt.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.borrowRequest.count({ where: { userId: a.id } })).toBe(1);
  });

  it('parallel requests cannot slip past the waiting limit together', async () => {
    for (let i = 1; i <= 4; i++) await service.create(a, (await createTitle(prisma, `P${i}`, `P ${i}`, 0)).id);
    const [t5, t6] = [await createTitle(prisma, 'P5', 'P 5', 0), await createTitle(prisma, 'P6', 'P 6', 0)];
    const results = await Promise.allSettled([service.create(a, t5.id), service.create(a, t6.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.borrowRequest.count({ where: { userId: a.id, status: 'DangCho' } })).toBe(5);
  });

  it('search annotations show the student their own active request', async () => {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 0);
    await service.create(b, gt.id);
    await service.create(a, gt.id);
    const states = await service.titleStates(a.id, [gt.id]);
    expect(states.get(gt.id)).toEqual({ request: { id: expect.any(String), status: 'DangCho', position: 2 }, borrowing: false });
  });
});
