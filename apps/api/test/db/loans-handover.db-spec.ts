import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { AppException } from '../../src/common/app.exception';
import { HoldsService } from '../../src/holds/holds.service';
import { LoansService } from '../../src/loans/loans.service';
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

describe('NV-02 – bàn giao bản sao, BR-10 (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  const sent: NotifyInput[] = [];
  let nv: AuthUser, a: AuthUser, b: AuthUser;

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
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });
  afterAll(() => prisma.$disconnect());

  /** Đầu sách GT 1 bản, giữ cho A qua NV-01. */
  async function heldForA() {
    const gt = await createTitle(prisma, 'GT', 'Giải tích', 1);
    const ra = (await requests.create(a, gt.id)).request;
    await holds.assign(nv, ra.id, 'GT-001');
    return { gt, requestId: ra.id };
  }

  it('finds the holds by student code (any case) or by the held copy code', async () => {
    const { requestId } = await heldForA();
    const byStudent = await loans.holdsLookup(a.studentCode!.toLowerCase());
    expect(byStudent.student).toMatchObject({ id: a.id, fullName: 'A', email: a.email });
    expect(byStudent.holds).toEqual([expect.objectContaining({ requestId, copyBarcode: 'GT-001', expired: false })]);
    expect(new Date(byStudent.dueAtIfNow).getTime() - Date.now()).toBeGreaterThan(14 * 864e5 - 60e3);

    expect(byStudent.matchedBy).toBe('studentCode');
    const byCopy = await loans.holdsLookup(' gt-001 ');
    expect(byCopy.student.id).toBe(a.id);
    expect(byCopy.matchedBy).toBe('copyBarcode');
    expect((await failure(loans.holdsLookup('KHONGCO'))).code).toBe('HANDOVER_LOOKUP_NOT_FOUND');
  });

  it('marks a hold past its expiry as not handable (BR-10)', async () => {
    const { requestId } = await heldForA();
    await prisma.borrowRequest.update({ where: { id: requestId }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    expect((await loans.holdsLookup(a.studentCode!)).holds[0].expired).toBe(true);
  });

  it('hands the copy over: request Đã nhận, copy Đang mượn, a loan with due date, audit logged', async () => {
    const { requestId } = await heldForA();
    const result = await loans.handover(nv, { requestId, studentId: a.id, barcode: 'gt-001' });
    expect(result).toMatchObject({ requestId, copyBarcode: 'GT-001', student: { id: a.id }, title: { code: 'GT' } });

    const req = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: requestId } });
    expect(req).toMatchObject({ status: 'DaNhan', activeKey: null, closedAt: expect.any(Date) });
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT-001' } })).toMatchObject({ status: 'DangMuon', version: 2 });
    const loan = await prisma.loan.findUniqueOrThrow({ where: { id: result.loanId } });
    expect(loan).toMatchObject({ status: 'DangMuon', userId: a.id, requestId, isOverdue: false });
    expect(loan.dueAt.getTime() - loan.borrowedAt.getTime()).toBe(14 * 864e5);

    const actions = (await prisma.auditLog.findMany({ where: { actorId: nv.id, action: { notIn: ['HOLD_ASSIGNED', 'COPY_HOLD_ASSIGNED'] } } }))
      .map((l) => [l.entityType, l.action, l.fromStatus, l.toStatus])
      .sort();
    expect(actions).toEqual([
      ['BorrowRequest', 'REQUEST_PICKED_UP', 'DuocGiu', 'DaNhan'],
      ['Copy', 'COPY_LOANED', 'DangGiu', 'DangMuon'],
      ['Loan', 'LOAN_CREATED', null, 'DangMuon'],
    ]);
    // Lượt mượn hiện bên màn hình của SV A (SV-03).
    expect((await requests.overview(a.id)).loans).toEqual([expect.objectContaining({ status: 'DangMuon', copyBarcode: 'GT-001' })]);
  });

  it('uses the demo loan duration when demo mode is on (BR-05, NFR-06)', async () => {
    const { requestId } = await heldForA();
    await prisma.systemConfig.create({ data: { key: 'demoMode', value: true } });
    const result = await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' });
    const loan = await prisma.loan.findUniqueOrThrow({ where: { id: result.loanId } });
    expect(loan.dueAt.getTime() - loan.borrowedAt.getTime()).toBe(10 * 60e3);
  });

  it('refuses the wrong student, the wrong copy and an expired hold, changing nothing (BR-10)', async () => {
    const { gt, requestId } = await heldForA();
    await prisma.copy.create({ data: { barcode: 'GT-002', titleId: gt.id } });

    expect((await failure(loans.handover(nv, { requestId, studentId: b.id, barcode: 'GT-001' }))).code).toBe('HANDOVER_WRONG_STUDENT');
    expect((await failure(loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-002' }))).code).toBe('HANDOVER_WRONG_COPY');

    await prisma.borrowRequest.update({ where: { id: requestId }, data: { holdExpiresAt: new Date(Date.now() - 1000) } });
    const expired = await failure(loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' }));
    expect([expired.getStatus(), expired.code]).toEqual([409, 'HANDOVER_HOLD_EXPIRED']);

    expect(await prisma.loan.count()).toBe(0);
    expect(await prisma.borrowRequest.findUniqueOrThrow({ where: { id: requestId } })).toMatchObject({ status: 'DuocGiu' });
    expect(await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT-001' } })).toMatchObject({ status: 'DangGiu' });
  });

  it('refuses a request that is not held, and a double handover creates only one loan', async () => {
    const gt = await createTitle(prisma, 'DS', 'Đại số', 0);
    const waiting = (await requests.create(a, gt.id)).request;
    const notHeld = await failure(loans.handover(nv, { requestId: waiting.id, studentId: a.id, barcode: 'DS-001' }));
    expect([notHeld.getStatus(), notHeld.code]).toEqual([409, 'HANDOVER_NOT_HELD']);

    const { requestId } = await heldForA();
    const results = await Promise.allSettled([
      loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' }),
      loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.loan.count()).toBe(1);
  });
});
