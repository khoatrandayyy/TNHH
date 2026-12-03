import { NotificationType, type NotifyInput } from '@dt06/shared';
import { HoldExpiryService } from './hold-expiry.service';
import type { PrismaService } from '../prisma/prisma.service';
import type { SystemConfigService } from '../system-config/system-config.service';

describe('HoldExpiryService (unit)', () => {
  const now = new Date('2026-12-03T02:00:00Z');
  const nextExpiry = new Date('2026-12-05T02:00:00Z');

  function makeConfig(holdDurationMinutes = 2880, pickupLocation = 'Quầy 1'): SystemConfigService {
    return {
      getAll: jest.fn().mockResolvedValue({}),
      holdDurationMinutes: jest.fn().mockResolvedValue(holdDurationMinutes),
      pickupLocation: jest.fn().mockResolvedValue(pickupLocation),
    } as unknown as SystemConfigService;
  }

  it('expires an overdue hold, increments missedCount, promotes head of queue and sends both notifications', async () => {
    const sent: NotifyInput[] = [];
    const tx = {
      $queryRaw: jest
        .fn()
        // 1. SELECT id FROM copies FOR UPDATE (peekCopyId)
        .mockResolvedValueOnce([{ id: 'copy-1' }])
        // 2. SELECT ... FROM borrow_requests FOR UPDATE
        .mockResolvedValueOnce([
          {
            id: 'req-a',
            user_id: 'user-a',
            title_id: 'title-1',
            status: 'DuocGiu',
            copy_id: 'copy-1',
            hold_expires_at: new Date('2026-12-03T01:59:00Z'),
          },
        ])
        // 3. releaseCopy: SELECT id, title_id, status FROM copies FOR UPDATE
        .mockResolvedValueOnce([{ id: 'copy-1', title_id: 'title-1', status: 'DangGiu' }])
        // 4. releaseCopy: SELECT id, user_id FROM borrow_requests WHERE status='DangCho'
        .mockResolvedValueOnce([{ id: 'req-b', user_id: 'user-b' }]),
      title: { findUnique: jest.fn().mockResolvedValue({ name: 'Giải tích 1' }) },
      borrowRequest: {
        findUnique: jest.fn().mockResolvedValue(null),
        update: jest
          .fn()
          .mockResolvedValueOnce({ id: 'req-a' })
          .mockResolvedValueOnce({ title: { name: 'Giải tích 1' } }),
      },
      user: { update: jest.fn().mockResolvedValue({ id: 'user-a' }) },
      copy: { update: jest.fn().mockResolvedValue({ id: 'copy-1' }) },
      auditLog: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };

    const prisma = {
      borrowRequest: {
        findMany: jest.fn().mockResolvedValue([{ id: 'req-a', copyId: 'copy-1' }]),
      },
      $transaction: jest.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaService;

    const service = new HoldExpiryService(prisma, makeConfig(), {
      notify: async (input) => {
        sent.push(input);
      },
    });

    const count = await service.processExpiredHolds(now);
    expect(count).toBe(1);
    expect(tx.borrowRequest.update).toHaveBeenNthCalledWith(1, {
      where: { id: 'req-a' },
      data: { status: 'QuaHanNhan', closedAt: now, activeKey: null, pickupCode: null },
    });
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'user-a' },
      data: { missedCount: { increment: 1 } },
    });
    expect(tx.copy.update).toHaveBeenCalledWith({
      where: { id: 'copy-1' },
      data: { status: 'DangGiu', version: { increment: 1 } },
    });
    expect(sent).toEqual([
      expect.objectContaining({ userId: 'user-a', type: NotificationType.HOLD_EXPIRED }),
      expect.objectContaining({
        userId: 'user-b',
        type: NotificationType.HOLD_READY,
        payload: { requestId: 'req-b', holdExpiresAt: nextExpiry.toISOString(), pickupCode: expect.stringMatching(/^\d{4}$/) },
      }),
    ]);
  });

  it('skips a candidate that was already handed over before acquiring the row lock', async () => {
    const sent: NotifyInput[] = [];
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'copy-1' }])
        .mockResolvedValueOnce([
          {
            id: 'req-a',
            user_id: 'user-a',
            title_id: 'title-1',
            status: 'DaNhan',
            copy_id: 'copy-1',
            hold_expires_at: new Date('2026-12-03T01:59:00Z'),
          },
        ]),
      borrowRequest: { update: jest.fn() },
      user: { update: jest.fn() },
    };

    const prisma = {
      borrowRequest: {
        findMany: jest.fn().mockResolvedValue([{ id: 'req-a', copyId: 'copy-1' }]),
      },
      $transaction: jest.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaService;

    const service = new HoldExpiryService(prisma, makeConfig(), {
      notify: async (input) => {
        sent.push(input);
      },
    });

    const count = await service.processExpiredHolds(now);
    expect(count).toBe(0);
    expect(tx.borrowRequest.update).not.toHaveBeenCalled();
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('continues processing remaining expired holds even if notification adapter throws', async () => {
    const tx = {
      $queryRaw: jest
        .fn()
        .mockResolvedValueOnce([{ id: 'copy-1' }])
        .mockResolvedValueOnce([
          {
            id: 'req-a',
            user_id: 'user-a',
            title_id: 'title-1',
            status: 'DuocGiu',
            copy_id: 'copy-1',
            hold_expires_at: new Date('2026-12-03T01:59:00Z'),
          },
        ])
        .mockResolvedValueOnce([{ id: 'copy-1', title_id: 'title-1', status: 'DangGiu' }])
        .mockResolvedValueOnce([]),
      title: { findUnique: jest.fn().mockResolvedValue({ name: 'Giải tích 1' }) },
      borrowRequest: { update: jest.fn().mockResolvedValue({ id: 'req-a' }) },
      user: { update: jest.fn().mockResolvedValue({ id: 'user-a' }) },
      copy: { update: jest.fn().mockResolvedValue({ id: 'copy-1' }) },
      auditLog: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };

    const prisma = {
      borrowRequest: {
        findMany: jest.fn().mockResolvedValue([{ id: 'req-a', copyId: 'copy-1' }]),
      },
      $transaction: jest.fn(async (cb: (client: typeof tx) => Promise<unknown>) => cb(tx)),
    } as unknown as PrismaService;

    const service = new HoldExpiryService(prisma, makeConfig(), {
      notify: async () => {
        throw new Error('SMTP down');
      },
    });

    await expect(service.processExpiredHolds(now)).resolves.toBe(1);
    expect(tx.copy.update).toHaveBeenCalledWith({
      where: { id: 'copy-1' },
      data: { status: 'ChoVeKe', version: { increment: 1 } },
    });
  });
});
