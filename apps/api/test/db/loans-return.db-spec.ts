import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { AppException } from '../../src/common/app.exception';
import { HoldsService } from '../../src/holds/holds.service';
import { LoansService, overdueDays } from '../../src/loans/loans.service';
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

describe('NV-03 – ghi nhận trả & tự giữ cho người kế tiếp, BR-03/BR-11 (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  const sent: NotifyInput[] = [];
  let nv: AuthUser, a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    requests = new RequestsService(prisma, config, { notify: async (n) => void sent.push(n) });
    holds = new HoldsService(prisma, config, requests);
    loans = new LoansService(prisma, config, requests);
  });
  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    nv = await createStaff(prisma);
    [a, b, c] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B'), await createStudent(prisma, 'C')];
  });
  afterAll(() => prisma.$disconnect());

  /** "Giải tích 1" 1 bản, A đã mượn (qua NV-01 + NV-02). */
  async function borrowedByA() {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await holds.assign(nv, ra.id, 'GT1-001');
    const loan = await loans.handover(nv, { requestId: ra.id, studentId: a.id, barcode: 'GT1-001' });
    sent.length = 0;
    return { gt, loanId: loan.loanId };
  }

  it('previews the borrower, due date and overdue flag (BR-11)', async () => {
    const { loanId } = await borrowedByA();
    expect(await loans.returnLookup('gt1-001')).toMatchObject({ loanId, copyBarcode: 'GT1-001', student: { id: a.id }, overdue: false, overdueDays: 0 });

    await prisma.loan.update({ where: { id: loanId }, data: { dueAt: new Date(Date.now() - 3 * 864e5 + 3600e3) } });
    expect(await loans.returnLookup('GT1-001')).toMatchObject({ overdue: true, overdueDays: 3 });
  });

  it('refuses a copy that is not on loan, or an unknown code (BR-11)', async () => {
    await createTitle(prisma, 'DS', 'Đại số', 1);
    const notOnLoan = await failure(loans.returnLookup('DS-001'));
    expect([notOnLoan.getStatus(), notOnLoan.code]).toEqual([409, 'RETURN_NOT_ON_LOAN']);
    expect(notOnLoan.message).toContain('Sẵn sàng');
    expect((await failure(loans.returnCopy(nv, 'DS-001'))).code).toBe('RETURN_NOT_ON_LOAN');
    expect((await failure(loans.returnCopy(nv, 'XX-001'))).code).toBe('RETURN_COPY_NOT_FOUND');
  });

  it('with B and C waiting: returning A’s copy holds it for B, notifies B, and C moves to #1 (BR-03, SV-04)', async () => {
    const { gt, loanId } = await borrowedByA();
    const rb = (await requests.create(b, gt.id)).request;
    const rc = (await requests.create(c, gt.id)).request;

    const result = await loans.returnCopy(nv, 'GT1-001');
    expect(result).toMatchObject({
      loanId,
      student: { id: a.id },
      isOverdue: false,
      next: { kind: 'held', requestId: rb.id, student: { id: b.id, fullName: 'B' } },
    });

    expect(await prisma.loan.findUniqueOrThrow({ where: { id: loanId } })).toMatchObject({ status: 'DaTra', isOverdue: false, returnedAt: expect.any(Date) });
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT1-001' } })).toMatchObject({ status: 'DangGiu' });
    const bNow = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: rb.id } });
    expect(bNow).toMatchObject({ status: 'DuocGiu', holdExpiresAt: new Date(result.next.kind === 'held' ? result.next.holdExpiresAt : 0) });
    expect(sent).toEqual([expect.objectContaining({ userId: b.id, type: 'HOLD_READY' })]);
    expect((await requests.overview(c.id)).requests.find((r) => r.id === rc.id)).toMatchObject({ position: 1 });

    const actions = (await prisma.auditLog.findMany({ where: { metadata: { path: ['reason'], equals: 'LOAN_RETURNED' } } })).map((l) => l.action).sort();
    expect(actions).toEqual(['COPY_HOLD_REASSIGNED', 'HOLD_ASSIGNED']);
    expect(await prisma.auditLog.count({ where: { action: 'LOAN_RETURNED', actorId: nv.id } })).toBe(1);
  });

  it('with nobody waiting the copy goes straight back to Sẵn sàng', async () => {
    const { loanId } = await borrowedByA();
    const result = await loans.returnCopy(nv, 'GT1-001');
    expect(result.next).toEqual({ kind: 'shelf' });
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT1-001' } })).toMatchObject({ status: 'SanSang' });
    expect(await prisma.loan.findUniqueOrThrow({ where: { id: loanId } })).toMatchObject({ status: 'DaTra' });
    expect(await prisma.auditLog.count({ where: { action: 'COPY_AVAILABLE', toStatus: 'SanSang' } })).toBe(1);
    expect(sent).toEqual([]);
  });

  it('flags a late return as overdue', async () => {
    const { loanId } = await borrowedByA();
    await prisma.loan.update({ where: { id: loanId }, data: { dueAt: new Date(Date.now() - 864e5 - 60e3) } });
    const result = await loans.returnCopy(nv, 'GT1-001');
    expect(result).toMatchObject({ isOverdue: true, overdueDays: 2 });
    expect(await prisma.loan.findUniqueOrThrow({ where: { id: loanId } })).toMatchObject({ isOverdue: true });
  });

  it('the queue head gets the hold even when already at the BR-08 limit', async () => {
    const { gt } = await borrowedByA();
    const rb = (await requests.create(b, gt.id)).request;
    for (const code of ['X1', 'X2', 'X3']) {
      const t = await createTitle(prisma, code, `Sách ${code}`, 1);
      const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: t.id } });
      const r = await prisma.borrowRequest.create({ data: { userId: b.id, titleId: t.id, status: 'DaNhan', copyId: copy.id } });
      await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangMuon' } });
      await prisma.loan.create({ data: { requestId: r.id, copyId: copy.id, userId: b.id, dueAt: new Date(Date.now() + 864e5) } });
    }
    expect((await requests.quota(b.id)).activeHoldsAndLoans).toBe(3);

    await loans.returnCopy(nv, 'GT1-001');
    expect(await prisma.borrowRequest.findUniqueOrThrow({ where: { id: rb.id } })).toMatchObject({ status: 'DuocGiu' });
  });

  it('scanning the same copy twice at once returns it only once', async () => {
    const { gt } = await borrowedByA();
    await requests.create(b, gt.id);
    await requests.create(c, gt.id);
    const results = await Promise.allSettled([loans.returnCopy(nv, 'GT1-001'), loans.returnCopy(nv, 'GT1-001')]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.borrowRequest.count({ where: { titleId: gt.id, status: 'DuocGiu' } })).toBe(1);
    expect(sent).toHaveLength(1);
  });

  it('overdueDays rounds up and is 0 before the due time', () => {
    const due = new Date('2026-12-10T00:00:00Z');
    expect(overdueDays(due, new Date('2026-12-09T23:00:00Z'))).toBe(0);
    expect(overdueDays(due, new Date('2026-12-10T00:00:01Z'))).toBe(1);
    expect(overdueDays(due, new Date('2026-12-12T00:00:00Z'))).toBe(2);
  });
});
