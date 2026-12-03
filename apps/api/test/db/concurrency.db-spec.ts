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

describe('QA-01 – Kiểm thử đồng thời cấp giao dịch CSDL thật (BR-01, NFR-03)', () => {
  let prisma: PrismaService;
  let config: SystemConfigService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  let holdExpiry: HoldExpiryService;
  const sent: NotifyInput[] = [];
  let nv1: AuthUser, nv2: AuthUser, a: AuthUser, b: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    config = new SystemConfigService(prisma);
    const port = { notify: async (n: NotifyInput) => void sent.push(n) };
    requests = new RequestsService(prisma, config, port);
    holds = new HoldsService(prisma, config, requests);
    loans = new LoansService(prisma, config, requests);
    holdExpiry = new HoldExpiryService(prisma, config, port);
  });

  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    [nv1, nv2] = [await createStaff(prisma), await createStaff(prisma)];
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });

  afterAll(() => prisma.$disconnect());

  it('prevents double-hold when two staff concurrently assign the only free copy or race on two copies (BR-01)', async () => {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 2);
    const ra = (await requests.create(a, gt.id)).request;
    const rb = (await requests.create(b, gt.id)).request;

    // 2 NV cùng lúc chọn 2 bản khác nhau cho cùng một yêu cầu đầu hàng ra -> chỉ 1 giữ được
    const results = await Promise.allSettled([
      holds.assign(nv1, ra.id, 'GT1-001'),
      holds.assign(nv2, ra.id, 'GT1-002'),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(AppException);
    expect((rejected.reason as AppException).getStatus()).toBe(409);

    const copiesHeld = await prisma.copy.count({ where: { titleId: gt.id, status: 'DangGiu' } });
    expect(copiesHeld).toBe(1);
    expect(await prisma.borrowRequest.findUniqueOrThrow({ where: { id: rb.id } })).toMatchObject({ status: 'DangCho' });
    expect(sent).toHaveLength(1);
  });

  it('serializes confirmHandover vs processExpiredHolds at expiry boundary with zero inconsistent state (BR-01, BR-06)', async () => {
    for (let trial = 0; trial < 5; trial++) {
      sent.length = 0;
      await resetDb(prisma);
      nv1 = await createStaff(prisma);
      [a, b] = [await createStudent(prisma, `A-${trial}`), await createStudent(prisma, `B-${trial}`)];

      const gt = await createTitle(prisma, `GT${trial}`, `Giải tích ${trial}`, 1);
      const barcode = `GT${trial}-001`;
      const ra = (await requests.create(a, gt.id)).request;
      await requests.create(b, gt.id);
      await holds.assign(nv1, ra.id, barcode);

      const pastDeadline = new Date(Date.now() - 1000);
      await prisma.borrowRequest.update({
        where: { id: ra.id },
        data: { holdExpiresAt: pastDeadline },
      });

      const [handoverResult, expiryResult] = await Promise.allSettled([
        loans.handover(nv1, { requestId: ra.id, studentId: a.id, barcode }),
        holdExpiry.processExpiredHolds(new Date()),
      ]);

      expect(expiryResult.status).toBe('fulfilled');
      const expiredCount = (expiryResult as PromiseFulfilledResult<number>).value;

      const reqA = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: ra.id } });
      const userA = await prisma.user.findUniqueOrThrow({ where: { id: a.id } });
      const copy = await prisma.copy.findUniqueOrThrow({ where: { barcode } });
      const loanCount = await prisma.loan.count({ where: { copyId: copy.id } });

      if (handoverResult.status === 'fulfilled') {
        expect(expiredCount).toBe(0);
        expect(reqA.status).toBe('DaNhan');
        expect(userA.missedCount).toBe(0);
        expect(copy.status).toBe('DangMuon');
        expect(loanCount).toBe(1);
      } else {
        expect(handoverResult.reason).toBeInstanceOf(AppException);
        expect((handoverResult.reason as AppException).getStatus()).toBe(409);
        expect(expiredCount).toBe(1);
        expect(reqA.status).toBe('QuaHanNhan');
        expect(userA.missedCount).toBe(1);
        expect(copy.status).toBe('DangGiu');
        expect(loanCount).toBe(0);
        const reqB = await prisma.borrowRequest.findFirstOrThrow({ where: { userId: b.id } });
        expect(reqB.status).toBe('DuocGiu');
      }
    }
  });

  it('prevents double return when returnCopy is invoked concurrently for the same barcode', async () => {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await requests.create(b, gt.id);
    await holds.assign(nv1, ra.id, 'GT1-001');
    await loans.handover(nv1, { requestId: ra.id, studentId: a.id, barcode: 'GT1-001' });
    sent.length = 0;

    const results = await Promise.allSettled([
      loans.returnCopy(nv1, 'GT1-001'),
      loans.returnCopy(nv2, 'GT1-001'),
    ]);

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toBeInstanceOf(AppException);
    expect([404, 409]).toContain((rejected.reason as AppException).getStatus());

    expect(await prisma.loan.count({ where: { status: 'DaTra' } })).toBe(1);
    expect(await prisma.auditLog.count({ where: { action: 'LOAN_RETURNED' } })).toBe(1);
    expect(await prisma.borrowRequest.findFirstOrThrow({ where: { userId: b.id } })).toMatchObject({ status: 'DuocGiu' });
    expect(sent).toHaveLength(1);
  });

  it('serializes student cancel vs staff handover on a held request with no orphaned loan or copy', async () => {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await requests.create(b, gt.id);
    await holds.assign(nv1, ra.id, 'GT1-001');
    sent.length = 0;

    const [cancelRes, handoverRes] = await Promise.allSettled([
      requests.cancel(a, ra.id),
      loans.handover(nv1, { requestId: ra.id, studentId: a.id, barcode: 'GT1-001' }),
    ]);

    const fulfilledCount = [cancelRes, handoverRes].filter((r) => r.status === 'fulfilled').length;
    expect(fulfilledCount).toBe(1);

    const reqA = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: ra.id } });
    const reqB = await prisma.borrowRequest.findFirstOrThrow({ where: { userId: b.id } });
    const copy = await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT1-001' } });
    const loanCount = await prisma.loan.count({ where: { copyId: copy.id } });

    if (cancelRes.status === 'fulfilled') {
      expect(reqA.status).toBe('DaHuy');
      expect(reqB.status).toBe('DuocGiu');
      expect(copy.status).toBe('DangGiu');
      expect(loanCount).toBe(0);
    } else {
      expect(reqA.status).toBe('DaNhan');
      expect(reqB.status).toBe('DangCho');
      expect(copy.status).toBe('DangMuon');
      expect(loanCount).toBe(1);
    }
  });
});
