import type { NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { writeAudit } from '../../src/audit/audit';
import { AppException } from '../../src/common/app.exception';
import { HistoryService } from '../../src/history/history.service';
import { HoldsService } from '../../src/holds/holds.service';
import { releaseCopy } from '../../src/holds/release-copy';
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

const DAY = 864e5;

describe('NV-04 – đối chiếu & cất về kệ (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  let history: HistoryService;
  const sent: NotifyInput[] = [];
  let nv: AuthUser, a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    requests = new RequestsService(prisma, config, { notify: async (n) => void sent.push(n) });
    holds = new HoldsService(prisma, config, requests);
    loans = new LoansService(prisma, config, requests);
    history = new HistoryService(prisma);
  });
  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    nv = await createStaff(prisma);
    [a, b, c] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B'), await createStudent(prisma, 'C')];
  });
  afterAll(() => prisma.$disconnect());

  const window = () => history.reconciliation(new Date(Date.now() - DAY), new Date(Date.now() + 60e3));

  /** Mô phỏng HT-01 (#8): yêu cầu được giữ quá hạn → Quá hạn nhận, nhả bản theo BR-03. */
  async function expireHold(requestId: string) {
    await prisma.$transaction(async (tx) => {
      const r = await tx.borrowRequest.update({
        where: { id: requestId },
        data: { status: 'QuaHanNhan', closedAt: new Date(), activeKey: null },
        select: { copyId: true },
      });
      await writeAudit(tx, { entityType: 'BorrowRequest', entityId: requestId, action: 'HOLD_EXPIRED', fromStatus: 'DuocGiu', toStatus: 'QuaHanNhan', actorId: null });
      await releaseCopy(tx, r.copyId!, { actorId: null, holdDurationMinutes: 60, reason: 'HOLD_EXPIRED' });
    });
  }

  async function heldFor(student: AuthUser, code: string, waiting: AuthUser[] = []) {
    const t = await createTitle(prisma, code, `Sách ${code}`, 1);
    const r = (await requests.create(student, t.id)).request;
    for (const w of waiting) await requests.create(w, t.id);
    await holds.assign(nv, r.id, `${code}-001`);
    return { title: t, requestId: r.id, copy: await prisma.copy.findFirstOrThrow({ where: { titleId: t.id } }) };
  }

  it('an expired hold with nobody waiting shows up as Chờ về kệ, with why (BR-06)', async () => {
    const { requestId, copy } = await heldFor(a, 'GT');
    await expireHold(requestId);

    const report = await window();
    expect(report.reshelve).toEqual([
      expect.objectContaining({ copyId: copy.id, barcode: 'GT-001', lastEnded: expect.objectContaining({ requestId, status: 'QuaHanNhan', student: expect.objectContaining({ id: a.id }) }) }),
    ]);
    expect(report.endedHolds).toEqual([expect.objectContaining({ requestId, status: 'QuaHanNhan', copyBarcode: 'GT-001', outcome: { kind: 'shelf' } })]);
  });

  it('an ended hold handed on to the next student says who got it (BR-03)', async () => {
    const { requestId } = await heldFor(a, 'GT', [b]);
    await requests.cancel(a, requestId);

    const report = await window();
    expect(report.reshelve).toEqual([]);
    expect(report.endedHolds).toEqual([
      expect.objectContaining({ requestId, status: 'DaHuy', outcome: { kind: 'held', student: expect.objectContaining({ id: b.id, fullName: 'B' }) } }),
    ]);
  });

  it('follows one copy through several ended holds, each with its own outcome', async () => {
    const { requestId: ra } = await heldFor(a, 'GT', [b, c]);
    await expireHold(ra); // → B
    const rb = (await prisma.borrowRequest.findFirstOrThrow({ where: { userId: b.id, status: 'DuocGiu' } })).id;
    await requests.cancel(b, rb); // → C
    const rc = (await prisma.borrowRequest.findFirstOrThrow({ where: { userId: c.id, status: 'DuocGiu' } })).id;
    await requests.cancel(c, rc); // → Chờ về kệ

    const outcomes = Object.fromEntries((await window()).endedHolds.map((e) => [e.requestId, e.outcome]));
    expect(outcomes[ra]).toEqual({ kind: 'held', student: expect.objectContaining({ id: b.id }) });
    expect(outcomes[rb]).toEqual({ kind: 'held', student: expect.objectContaining({ id: c.id }) });
    expect(outcomes[rc]).toEqual({ kind: 'shelf' });
  });

  it('filters ended holds by time window but always lists the work to do', async () => {
    const { requestId } = await heldFor(a, 'GT');
    await expireHold(requestId);
    const old = await history.reconciliation(new Date(Date.now() - 3 * DAY), new Date(Date.now() - 2 * DAY));
    expect(old.endedHolds).toEqual([]);
    expect(old.reshelve).toHaveLength(1);
  });

  it('cancelling a request that was only waiting is not listed (no copy to handle)', async () => {
    const t = await createTitle(prisma, 'DS', 'Đại số', 0);
    const r = (await requests.create(a, t.id)).request;
    await requests.cancel(a, r.id);
    expect((await window()).endedHolds).toEqual([]);
  });

  it('lists loans past their due date with days late', async () => {
    const { requestId } = await heldFor(a, 'GT');
    const loan = await loans.handover(nv, { requestId, studentId: a.id, barcode: 'GT-001' });
    expect((await window()).overdueLoans).toEqual([]);
    await prisma.loan.update({ where: { id: loan.loanId }, data: { dueAt: new Date(Date.now() - 2 * DAY - 60e3) } });
    expect((await window()).overdueLoans).toEqual([
      expect.objectContaining({ loanId: loan.loanId, copyBarcode: 'GT-001', student: expect.objectContaining({ id: a.id }), overdueDays: 3, lastRemindedAt: null }),
    ]);
    // Có nhắc sau hạn → hiện lần nhắc gần nhất; nhắc trước hạn (mốc khác) không tính (BR-20).
    const remindedAt = new Date(Date.now() - DAY);
    await prisma.reminderLog.createMany({
      data: [
        { kind: 'LOAN_DUE', targetId: loan.loanId, milestone: 'some-due-date', sentAt: new Date() },
        { kind: 'LOAN_DUE', targetId: loan.loanId, milestone: 'overdue#1@x', sentAt: remindedAt },
      ],
    });
    expect((await window()).overdueLoans[0].lastRemindedAt).toBe(remindedAt.toISOString());
  });

  it('"Đã cất về kệ" moves Chờ về kệ → Sẵn sàng atomically with an audit entry (BR-12)', async () => {
    const { requestId, copy } = await heldFor(a, 'GT');
    await expireHold(requestId);

    expect(await history.shelve(nv, copy.id)).toEqual({ copyId: copy.id, barcode: 'GT-001', status: 'SanSang' });
    expect(await prisma.copy.findUniqueOrThrow({ where: { id: copy.id } })).toMatchObject({ status: 'SanSang' });
    expect(await prisma.auditLog.findFirst({ where: { action: 'COPY_SHELVED' } })).toMatchObject({
      entityId: copy.id,
      fromStatus: 'ChoVeKe',
      toStatus: 'SanSang',
      actorId: nv.id,
      actorType: 'USER',
    });
    expect((await window()).reshelve).toEqual([]);
  });

  it('refuses to shelve a copy that is not waiting to be reshelved, and a double click shelves once', async () => {
    const t = await createTitle(prisma, 'DS', 'Đại số', 1);
    const free = await prisma.copy.findFirstOrThrow({ where: { titleId: t.id } });
    const err = await failure(history.shelve(nv, free.id));
    expect([err.getStatus(), err.code]).toEqual([409, 'SHELVE_NOT_PENDING']);
    expect(err.message).toContain('Sẵn sàng');

    const { requestId, copy } = await heldFor(a, 'GT');
    await expireHold(requestId);
    const results = await Promise.allSettled([history.shelve(nv, copy.id), history.shelve(nv, copy.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await prisma.auditLog.count({ where: { action: 'COPY_SHELVED' } })).toBe(1);
  });
});
