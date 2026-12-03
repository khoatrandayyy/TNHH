import { NotificationType, type NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { HoldExpiryService } from '../../src/holds/hold-expiry.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { RequestsService } from '../../src/requests/requests.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('HT-01 – tự động hết hạn giữ & chuyển lượt FIFO (CSDL thật)', () => {
  let prisma: PrismaService;
  let requests: RequestsService;
  let holdExpiry: HoldExpiryService;
  const sent: NotifyInput[] = [];
  let a: AuthUser, b: AuthUser, c: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    const config = new SystemConfigService(prisma);
    const port = { notify: async (n: NotifyInput) => void sent.push(n) };
    requests = new RequestsService(prisma, config, port);
    holdExpiry = new HoldExpiryService(prisma, config, port);
  });

  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    [a, b, c] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B'), await createStudent(prisma, 'C')];
  });

  afterAll(() => prisma.$disconnect());

  async function createExpiredHoldForA(titleId: string, copyId: string, expiresAt: Date) {
    const req = (await requests.create(a, titleId)).request;
    await prisma.copy.update({ where: { id: copyId }, data: { status: 'DangGiu' } });
    await prisma.borrowRequest.update({
      where: { id: req.id },
      data: { status: 'DuocGiu', copyId, holdStartedAt: new Date(expiresAt.getTime() - 120_000), holdExpiresAt: expiresAt },
    });
    return req.id;
  }

  it('expires overdue hold, increments missedCount, passes copy to head of queue even at BR-08 limit, and logs audit', async () => {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });
    const now = new Date('2026-12-03T10:00:00Z');
    const reqAId = await createExpiredHoldForA(gt.id, copy.id, new Date('2026-12-03T09:59:00Z'));

    // B và C xếp hàng chờ; đồng thời B đã có 3 lượt đang mượn ở đầu sách khác (BR-08 chỉ chặn lúc gửi yêu cầu).
    const reqB = (await requests.create(b, gt.id)).request;
    await requests.create(c, gt.id);
    for (let i = 1; i <= 3; i += 1) {
      const other = await createTitle(prisma, `OT${i}`, `Môn phụ ${i}`, 1);
      const cOther = await prisma.copy.findFirstOrThrow({ where: { titleId: other.id } });
      const rOther = await prisma.borrowRequest.create({ data: { userId: b.id, titleId: other.id, status: 'DaNhan', copyId: cOther.id } });
      await prisma.loan.create({ data: { requestId: rOther.id, copyId: cOther.id, userId: b.id, dueAt: new Date(now.getTime() + 864e5) } });
    }

    const processed = await holdExpiry.processExpiredHolds(now);
    expect(processed).toBe(1);

    const reqANow = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: reqAId } });
    expect(reqANow).toMatchObject({ status: 'QuaHanNhan', activeKey: null, closedAt: now });
    expect(await prisma.user.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ missedCount: 1 });

    // A có thể gửi yêu cầu lại sau khi quá hạn (BR-09 giải phóng activeKey).
    await expect(requests.create(a, gt.id)).resolves.toBeDefined();

    // B được tự động giữ bản, C lên vị trí 1.
    const reqBNow = await prisma.borrowRequest.findUniqueOrThrow({ where: { id: reqB.id } });
    expect(reqBNow).toMatchObject({ status: 'DuocGiu', copyId: copy.id });
    expect(await prisma.copy.findUniqueOrThrow({ where: { id: copy.id } })).toMatchObject({ status: 'DangGiu', version: 1 });
    expect((await requests.overview(c.id)).requests[0].position).toBe(1);

    expect(sent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: a.id, type: NotificationType.HOLD_EXPIRED }),
        expect.objectContaining({ userId: b.id, type: NotificationType.HOLD_READY }),
      ]),
    );

    const actions = (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map((l) => l.action);
    expect(actions).toEqual(expect.arrayContaining(['HOLD_EXPIRED', 'HOLD_ASSIGNED', 'COPY_HOLD_REASSIGNED']));
  });

  it('moves copy to ChoVeKe when queue is empty and ignores non-expired holds', async () => {
    const gt = await createTitle(prisma, 'GT2', 'Giải tích 2', 2);
    const copies = await prisma.copy.findMany({ where: { titleId: gt.id }, orderBy: { barcode: 'asc' } });
    const now = new Date('2026-12-03T10:00:00Z');
    await createExpiredHoldForA(gt.id, copies[0].id, new Date('2026-12-03T09:58:00Z'));

    // B đang được giữ chưa hết hạn
    const reqB = (await requests.create(b, gt.id)).request;
    await prisma.copy.update({ where: { id: copies[1].id }, data: { status: 'DangGiu' } });
    await prisma.borrowRequest.update({
      where: { id: reqB.id },
      data: { status: 'DuocGiu', copyId: copies[1].id, holdStartedAt: now, holdExpiresAt: new Date(now.getTime() + 60_000) },
    });

    const processed = await holdExpiry.processExpiredHolds(now);
    expect(processed).toBe(1);
    expect(await prisma.copy.findUniqueOrThrow({ where: { id: copies[0].id } })).toMatchObject({ status: 'ChoVeKe' });
    expect(await prisma.copy.findUniqueOrThrow({ where: { id: copies[1].id } })).toMatchObject({ status: 'DangGiu' });
  });

  it('concurrent expiry ticks only expire a hold once', async () => {
    const gt = await createTitle(prisma, 'GT3', 'Giải tích 3', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });
    const now = new Date('2026-12-03T10:00:00Z');
    await createExpiredHoldForA(gt.id, copy.id, new Date('2026-12-03T09:59:00Z'));
    await requests.create(b, gt.id);

    const [p1, p2] = await Promise.all([holdExpiry.processExpiredHolds(now), holdExpiry.processExpiredHolds(now)]);
    expect(p1 + p2).toBe(1);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: a.id } })).toMatchObject({ missedCount: 1 });
  });
});
