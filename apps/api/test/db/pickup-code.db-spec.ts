import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { AppException } from '../../src/common/app.exception';
import { HoldExpiryService } from '../../src/holds/hold-expiry.service';
import { HoldsService } from '../../src/holds/holds.service';
import { LoansService } from '../../src/loans/loans.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStaff, createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('Mã nhận sách (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  let expiry: HoldExpiryService;
  const sent: NotifyInput[] = [];
  let nv: AuthUser, a: AuthUser, b: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    const notifier = { notify: async (n: NotifyInput) => void sent.push(n) };
    requests = new RequestsService(prisma, config, notifier);
    holds = new HoldsService(prisma, config, requests);
    loans = new LoansService(prisma, config, requests);
    expiry = new HoldExpiryService(prisma, config, notifier);
  });
  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    nv = await createStaff(prisma);
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });
  afterAll(() => prisma.$disconnect());

  /** Đầu sách GT 1 bản (GT-001), giữ cho A qua NV-01. */
  async function heldForA() {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await holds.assign(nv, ra.id, 'GT-001');
    return { gt, requestId: ra.id };
  }
  const codeOf = async (id: string) => (await prisma.borrowRequest.findUniqueOrThrow({ where: { id } })).pickupCode;

  it('gives a held request a 4-digit code that the student sees and that the notice carries', async () => {
    const { requestId } = await heldForA();
    const code = await codeOf(requestId);
    expect(code).toMatch(/^\d{4}$/);
    const [mine] = (await requests.overview(a.id)).requests;
    expect(mine.pickupCode).toBe(code);
    const notice = sent.find((n) => n.type === 'HOLD_READY')!;
    expect(notice.body).toContain(`Mã nhận sách: ${code}`);
    expect(notice.payload).toMatchObject({ requestId, pickupCode: code });
  });

  it('clears the code once the copy is handed over', async () => {
    const { requestId } = await heldForA();
    await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' });
    expect(await codeOf(requestId)).toBeNull();
    expect((await requests.overview(a.id)).requests[0].pickupCode).toBeNull();
  });

  it('clears the code when the hold expires and gives the next student a new code', async () => {
    const { gt, requestId } = await heldForA();
    const rb = (await requests.create(b, gt.id)).request;
    sent.length = 0;
    await prisma.borrowRequest.update({ where: { id: requestId }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    await expiry.processExpiredHolds();

    expect(await prisma.borrowRequest.findUniqueOrThrow({ where: { id: requestId } })).toMatchObject({ status: 'QuaHanNhan', pickupCode: null });
    const codeB = await codeOf(rb.id);
    expect(codeB).toMatch(/^\d{4}$/);
    const notice = sent.find((n) => n.type === 'HOLD_READY' && n.userId === b.id)!;
    expect(notice.payload).toMatchObject({ requestId: rb.id, pickupCode: codeB });
  });

  it('clears the code when the student cancels the hold', async () => {
    const { requestId } = await heldForA();
    await requests.cancel(a, requestId);
    expect(await codeOf(requestId)).toBeNull();
  });

  it('refuses the same code on two active holds', async () => {
    const { requestId } = await heldForA();
    const gt2 = await createTitle(prisma, 'GH', 'Giải tích hàm', 1);
    const rb = (await requests.create(b, gt2.id)).request;
    await expect(
      prisma.borrowRequest.update({ where: { id: rb.id }, data: { pickupCode: await codeOf(requestId) } }),
    ).rejects.toThrow();
  });

  describe('tra và bàn giao bằng mã nhận', () => {
    it('finds exactly the hold of that code, even when the student has others', async () => {
      const { requestId } = await heldForA();
      const other = await createTitle(prisma, 'VL', 'Vật lý', 1);
      const ro = (await requests.create(a, other.id)).request;
      await holds.assign(nv, ro.id, 'VL-001');

      const found = await loans.holdsLookup((await codeOf(requestId))!);
      expect(found.matchedBy).toBe('pickupCode');
      expect(found.student.id).toBe(a.id);
      expect(found.holds.map((h) => h.requestId)).toEqual([requestId]);
    });

    it('says an old code is no longer valid', async () => {
      const { requestId } = await heldForA();
      const old = (await codeOf(requestId))!;
      await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' });
      const err = await loans.holdsLookup(old).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(AppException);
      expect((err as AppException).getResponse()).toMatchObject({ code: 'HANDOVER_LOOKUP_NOT_FOUND' });
      expect(JSON.stringify((err as AppException).getResponse())).toContain('không còn hiệu lực');
    });

    it('records that the handover was confirmed with the pickup code', async () => {
      const { requestId } = await heldForA();
      await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001', via: 'pickupCode' });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { entityId: requestId, action: 'REQUEST_PICKED_UP' } });
      expect(log.metadata).toMatchObject({ via: 'pickupCode' });
    });
  });
});
