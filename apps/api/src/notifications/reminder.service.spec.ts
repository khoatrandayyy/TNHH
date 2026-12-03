import { Prisma } from '@prisma/client';
import { NotificationType, type NotifyInput } from '@dt06/shared';
import { ReminderService } from './reminder.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { SystemConfigService } from '../system-config/system-config.service';

describe('ReminderService (unit)', () => {
  const now = new Date('2026-12-03T08:00:00Z');
  const holdExp = new Date('2026-12-03T10:00:00Z'); // còn 2h (< 4h)
  const loanDue = new Date('2026-12-04T02:00:00Z'); // còn 18h (< 24h)

  function makeConfig(holdBefore = 240, loanBefore = 1440, overdueEvery = 0): SystemConfigService {
    return {
      getAll: jest.fn().mockResolvedValue({}),
      holdReminderBeforeMinutes: jest.fn().mockResolvedValue(holdBefore),
      loanReminderBeforeMinutes: jest.fn().mockResolvedValue(loanBefore),
      pickupLocation: jest.fn().mockResolvedValue('Quầy 1'),
      overdueReminderIntervalMinutes: jest.fn().mockResolvedValue(overdueEvery),
    } as unknown as SystemConfigService;
  }

  it('sends hold and loan reminders once and skips duplicates on P2002', async () => {
    const sent: NotifyInput[] = [];
    const seen = new Set<string>();

    const prisma = {
      borrowRequest: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'req-1',
            userId: 'sv-1',
            holdExpiresAt: holdExp,
            title: { name: 'Giải tích 1' },
            copy: { barcode: 'GT1-001' },
          },
        ]),
      },
      loan: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'loan-1',
            userId: 'sv-2',
            dueAt: loanDue,
            copy: { barcode: 'GT2-001', title: { name: 'Giải tích 2' } },
          },
        ]),
      },
      reminderLog: {
        create: jest.fn().mockImplementation(async ({ data }: { data: { kind: string; targetId: string; milestone: string } }) => {
          const k = `${data.kind}:${data.targetId}:${data.milestone}`;
          if (seen.has(k)) {
            throw new Prisma.PrismaClientKnownRequestError('Unique violation', { code: 'P2002', clientVersion: '6.19.3' });
          }
          seen.add(k);
          return { id: k };
        }),
        deleteMany: jest.fn(),
      },
    } as unknown as PrismaService;

    const service = new ReminderService(prisma, makeConfig(), {
      notify: async (input) => {
        sent.push(input);
      },
    });

    const first = await service.processDueReminders(now);
    expect(first).toEqual({ holdReminders: 1, loanReminders: 1, overdueReminders: 0 });
    expect(sent).toEqual([
      expect.objectContaining({ userId: 'sv-1', type: NotificationType.HOLD_REMINDER }),
      expect.objectContaining({ userId: 'sv-2', type: NotificationType.LOAN_DUE_REMINDER }),
    ]);

    // Lần quét thứ hai với cùng mốc: bỏ qua hoàn toàn nhờ P2002.
    const second = await service.processDueReminders(now);
    expect(second).toEqual({ holdReminders: 0, loanReminders: 0, overdueReminders: 0 });
    expect(sent).toHaveLength(2);
  });

  it('rolls back reminderLog claim when notify throws so next run can retry', async () => {
    const deleteMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      borrowRequest: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'req-1',
            userId: 'sv-1',
            holdExpiresAt: holdExp,
            title: { name: 'Giải tích 1' },
            copy: { barcode: 'GT1-001' },
          },
        ]),
      },
      loan: { findMany: jest.fn().mockResolvedValue([]) },
      reminderLog: {
        create: jest.fn().mockResolvedValue({ id: 'log-1' }),
        deleteMany,
      },
    } as unknown as PrismaService;

    const service = new ReminderService(prisma, makeConfig(), {
      notify: async () => {
        throw new Error('temporary failure');
      },
    });

    const res = await service.processDueReminders(now);
    expect(res).toEqual({ holdReminders: 0, loanReminders: 0, overdueReminders: 0 });
    expect(deleteMany).toHaveBeenCalledWith({
      where: { kind: 'HOLD_EXPIRY', targetId: 'req-1', milestone: holdExp.toISOString() },
    });
  });
});
