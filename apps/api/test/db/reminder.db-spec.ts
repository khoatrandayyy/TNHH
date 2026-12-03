import { NotificationType, type NotifyInput } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import { ReminderService } from '../../src/notifications/reminder.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { SystemConfigService } from '../../src/system-config/system-config.service';
import { createStudent, createTestPrisma, createTitle, resetDb } from './db-helpers';

describe('SV-06 & HT-03 – nhắc hạn nhận & nhắc hạn trả BR-13 (CSDL thật)', () => {
  let prisma: PrismaService;
  let reminders: ReminderService;
  const sent: NotifyInput[] = [];
  let a: AuthUser, b: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    reminders = new ReminderService(prisma, new SystemConfigService(prisma), {
      notify: async (n: NotifyInput) => void sent.push(n),
    });
  });

  beforeEach(async () => {
    sent.length = 0;
    await resetDb(prisma);
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });

  afterAll(() => prisma.$disconnect());

  it('sends hold reminder (4h) and loan reminder (1d) exactly once per milestone', async () => {
    const gt = await createTitle(prisma, 'GT1', 'Giải tích 1', 2);
    const copies = await prisma.copy.findMany({ where: { titleId: gt.id }, orderBy: { barcode: 'asc' } });
    const now = new Date('2026-12-03T08:00:00Z');

    // A được giữ bản còn 2 tiếng (< 4h)
    await prisma.copy.update({ where: { id: copies[0].id }, data: { status: 'DangGiu' } });
    await prisma.borrowRequest.create({
      data: {
        userId: a.id,
        titleId: gt.id,
        status: 'DuocGiu',
        copyId: copies[0].id,
        holdStartedAt: new Date(now.getTime() - 60 * 60_000),
        holdExpiresAt: new Date(now.getTime() + 120 * 60_000),
      },
    });

    // B đang mượn còn 12 tiếng (< 24h)
    await prisma.copy.update({ where: { id: copies[1].id }, data: { status: 'DangMuon' } });
    const reqB = await prisma.borrowRequest.create({
      data: { userId: b.id, titleId: gt.id, status: 'DaNhan', copyId: copies[1].id },
    });
    await prisma.loan.create({
      data: {
        requestId: reqB.id,
        copyId: copies[1].id,
        userId: b.id,
        dueAt: new Date(now.getTime() + 12 * 60 * 60_000),
      },
    });

    const r1 = await reminders.processDueReminders(now);
    expect(r1).toEqual({ holdReminders: 1, loanReminders: 1 });
    expect(sent).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: a.id, type: NotificationType.HOLD_REMINDER }),
        expect.objectContaining({ userId: b.id, type: NotificationType.LOAN_DUE_REMINDER }),
      ]),
    );

    // Chạy lại nhiều lần hoặc chạy song song -> không gửi trùng.
    const [r2, r3] = await Promise.all([reminders.processDueReminders(now), reminders.processDueReminders(now)]);
    expect(r2.holdReminders + r2.loanReminders + r3.holdReminders + r3.loanReminders).toBe(0);
    expect(sent).toHaveLength(2);
  });

  it('respects demoMode reminder thresholds in minutes (NFR-06)', async () => {
    await prisma.systemConfig.createMany({
      data: [
        { key: 'demoMode', value: true },
        { key: 'demoHoldReminderBeforeMinutes', value: 1 },
        { key: 'demoLoanReminderBeforeMinutes', value: 2 },
      ],
    });

    const gt = await createTitle(prisma, 'GT2', 'Giải tích 2', 1);
    const copy = await prisma.copy.findFirstOrThrow({ where: { titleId: gt.id } });
    const now = new Date('2026-12-03T08:00:00Z');

    // Còn 45 giây (< 1 phút) -> được nhắc; còn 90 giây (> 1 phút) -> chưa nhắc
    await prisma.copy.update({ where: { id: copy.id }, data: { status: 'DangGiu' } });
    const req = await prisma.borrowRequest.create({
      data: {
        userId: a.id,
        titleId: gt.id,
        status: 'DuocGiu',
        copyId: copy.id,
        holdStartedAt: now,
        holdExpiresAt: new Date(now.getTime() + 90_000),
      },
    });

    expect(await reminders.processDueReminders(now)).toEqual({ holdReminders: 0, loanReminders: 0 });
    expect(await reminders.processDueReminders(new Date(now.getTime() + 45_000))).toEqual({
      holdReminders: 1,
      loanReminders: 0,
    });
    expect(sent).toEqual([expect.objectContaining({ userId: a.id, type: NotificationType.HOLD_REMINDER, payload: expect.objectContaining({ requestId: req.id }) })]);
  });
});
