import { NotificationType, type NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { CatalogService } from '../../src/catalog/catalog.service';
import { HistoryLookupService } from '../../src/history-lookup/history-lookup.service';
import { HistoryService } from '../../src/history/history.service';
import { HoldExpiryService } from '../../src/holds/hold-expiry.service';
import { HoldsService } from '../../src/holds/holds.service';
import { LoansService } from '../../src/loans/loans.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStaff, createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('QA-01 – Kịch bản demo hội đồng 6 bước SRS §8 (CSDL thật)', () => {
  let prisma: PrismaService;
  let config: SystemConfigService;
  let catalog: CatalogService;
  let requests: RequestsService;
  let holds: HoldsService;
  let loans: LoansService;
  let holdExpiry: HoldExpiryService;
  let history: HistoryService;
  let lookup: HistoryLookupService;

  const sent: NotifyInput[] = [];
  let nv: AuthUser, a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    config = new SystemConfigService(prisma);
    const port = { notify: async (n: NotifyInput) => void sent.push(n) };
    catalog = new CatalogService(prisma);
    requests = new RequestsService(prisma, config, port);
    holds = new HoldsService(prisma, config, requests);
    loans = new LoansService(prisma, config, requests);
    holdExpiry = new HoldExpiryService(prisma, config, port);
    history = new HistoryService(prisma);
    lookup = new HistoryLookupService(prisma);
  });

  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    await prisma.systemConfig.create({ data: { key: 'demoMode', value: true } });
    nv = await createStaff(prisma);
    [a, b, c] = [
      await createStudent(prisma, 'Nguyễn Văn A'),
      await createStudent(prisma, 'Trần Thị B'),
      await createStudent(prisma, 'Lê Văn C'),
    ];
  });

  afterAll(() => prisma.$disconnect());

  it('executes the complete 6-step SRS §8 demo flow from search to copy history timeline', async () => {
    const gt1 = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);

    // Bước 1: A tìm "Giải tích 1", gửi yêu cầu → NV giữ bản → A nhận thông báo → NV bàn giao
    const searchRes = await catalog.search('giai tich');
    expect(searchRes.items[0]).toMatchObject({ id: gt1.id, availableCopies: 1, totalCopies: 1, waitingCount: 0 });

    const reqA = (await requests.create(a, gt1.id)).request;
    expect(reqA.status).toBe('DangCho');

    const pending1 = await holds.pending();
    expect(pending1).toHaveLength(1);
    expect(pending1[0].copies[0].barcode).toBe('GT1-001');

    const holdA = await holds.assign(nv, reqA.id, 'GT1-001');
    expect(holdA.holdExpiresAt).toBeTruthy();
    expect(sent).toContainEqual(expect.objectContaining({ userId: a.id, type: NotificationType.HOLD_READY }));

    const loanA = await loans.handover(nv, { requestId: reqA.id, studentId: a.id, barcode: 'GT1-001' });
    expect(loanA).toMatchObject({ copyBarcode: 'GT1-001', student: { id: a.id } });

    // Bước 2: B rồi C gửi yêu cầu → thấy vị trí 1 và 2
    const reqB = (await requests.create(b, gt1.id)).request;
    const reqC = (await requests.create(c, gt1.id)).request;
    expect(reqB.position).toBe(1);
    expect(reqC.position).toBe(2);

    // Bước 3: NV ghi nhận A trả → bản tự giữ cho B, B nhận thông báo, C lên vị trí 1
    sent.length = 0;
    const returnRes = await loans.returnCopy(nv, 'GT1-001');
    expect(returnRes).toMatchObject({
      copyBarcode: 'GT1-001',
      next: { kind: 'held', requestId: reqB.id, student: { id: b.id, studentCode: b.studentCode } },
    });
    expect(sent).toContainEqual(expect.objectContaining({ userId: b.id, type: NotificationType.HOLD_READY }));

    const overviewC1 = await requests.overview(c.id);
    expect(overviewC1.requests[0]).toMatchObject({ id: reqC.id, status: 'DangCho', position: 1 });

    // Bước 4: B không đến; sau hạn giữ 2 phút (demo mode), HT tự hết hạn B và chuyển giữ cho C
    sent.length = 0;
    const heldB = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: reqB.id } });
    expect(heldB.holdExpiresAt!.getTime() - heldB.holdStartedAt!.getTime()).toBe(2 * 60e3);

    await prisma.borrowRequest.update({
      where: { id: reqB.id },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });
    const expired = await holdExpiry.processExpiredHolds(new Date());
    expect(expired).toBe(1);

    const reqBAfter = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: reqB.id } });
    const reqCAfter = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: reqC.id } });
    const userB = await prisma.user.findUniqueOrThrow({ where: { id: b.id } });
    expect(reqBAfter.status).toBe('QuaHanNhan');
    expect(userB.missedCount).toBe(1);
    expect(reqCAfter.status).toBe('DuocGiu');
    expect(sent).toContainEqual(expect.objectContaining({ userId: b.id, type: NotificationType.HOLD_EXPIRED }));
    expect(sent).toContainEqual(expect.objectContaining({ userId: c.id, type: NotificationType.HOLD_READY }));

    // Bước 5: C hủy → không còn ai chờ → bản Chờ về kệ; NV vào Đối chiếu & bấm "Đã cất về kệ"
    await requests.cancel(c, reqC.id);
    const copyBeforeShelve = await prisma.copy.findUniqueOrThrow({ where: { barcode: 'GT1-001' } });
    expect(copyBeforeShelve.status).toBe('ChoVeKe');

    const report = await history.reconciliation(new Date(Date.now() - 3600e3), new Date(Date.now() + 3600e3));
    expect(report.reshelve).toEqual([
      expect.objectContaining({
        copyId: copyBeforeShelve.id,
        barcode: 'GT1-001',
        lastEnded: expect.objectContaining({ requestId: reqC.id, status: 'DaHuy' }),
      }),
    ]);
    expect(report.endedHolds.find((e) => e.requestId === reqB.id)?.outcome).toMatchObject({
      kind: 'held',
      student: { id: c.id },
    });
    expect(report.endedHolds.find((e) => e.requestId === reqC.id)?.outcome).toEqual({ kind: 'shelf' });

    const shelved = await history.shelve(nv, copyBeforeShelve.id);
    expect(shelved).toMatchObject({ barcode: 'GT1-001', status: 'SanSang' });

    // Bước 6: NV Tra lịch sử bản sao GT1-001 → thấy toàn bộ dòng thời gian A → B → C → về kệ
    const titleDetail = await lookup.getTitleDetail(gt1.id);
    expect(titleDetail.copies[0]).toMatchObject({ barcode: 'GT1-001', status: 'SanSang', holder: null });
    expect(titleDetail.waitlist).toEqual([]);

    const timeline = await lookup.getTimeline('copy', 'GT1-001');
    const actions = timeline.events.map((e) => e.action);
    expect(actions).toContain('HOLD_ASSIGNED');
    expect(actions).toContain('LOAN_CREATED');
    expect(actions).toContain('LOAN_RETURNED');
    expect(actions).toContain('HOLD_EXPIRED');
    expect(actions).toContain('COPY_HOLD_REASSIGNED');
    expect(actions).toContain('REQUEST_CANCELLED');
    expect(actions).toContain('COPY_TO_RESHELVE');
    expect(actions).toContain('COPY_SHELVED');

    const summaries = timeline.events.map((e) => e.summary).join('\n');
    expect(summaries).toContain(a.studentCode!);
    expect(summaries).toContain(b.studentCode!);
    expect(summaries).toContain(c.studentCode!);
  });
});
