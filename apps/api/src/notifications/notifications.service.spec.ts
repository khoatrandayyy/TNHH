import { NotificationType } from '@dt06/shared';
import type { MailService } from '../mail/mail.service';
import type { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

describe('NotificationsService (unit)', () => {
  it('saves in-app notification and marks email SENT when MailService succeeds', async () => {
    const prisma = {
      notification: {
        create: jest.fn().mockResolvedValue({ id: 'n-1', title: 'Đã có bản giữ', body: 'Mã GT1-001' }),
        update: jest.fn().mockResolvedValue({ id: 'n-1' }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ email: 'sv.a@dt06.test', fullName: 'SV A' }),
      },
    } as unknown as PrismaService;
    const mail = {
      send: jest.fn().mockResolvedValue({ messageId: 'msg-1' }),
    } as unknown as MailService;

    const service = new NotificationsService(prisma, mail);
    await expect(
      service.notify({
        userId: 'u-1',
        type: NotificationType.HOLD_READY,
        title: 'Đã có bản giữ',
        body: 'Mã GT1-001',
        payload: { copyBarcode: 'GT1-001' },
      }),
    ).resolves.toBeUndefined();

    expect(mail.send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'sv.a@dt06.test',
        subject: '[Thư viện DT-06] Đã có bản giữ',
      }),
    );
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'n-1' },
      data: { emailStatus: 'SENT', emailAttempts: { increment: 1 }, emailLastError: null },
    });
  });

  it('does NOT throw when MailService fails (HT-02); preserves in-app row and marks FAILED', async () => {
    const prisma = {
      notification: {
        create: jest.fn().mockResolvedValue({ id: 'n-2', title: 'Đã có bản giữ', body: 'Mã GT1-001' }),
        update: jest.fn().mockResolvedValue({ id: 'n-2' }),
      },
      user: {
        findUnique: jest.fn().mockResolvedValue({ email: 'sv.a@dt06.test', fullName: 'SV A' }),
      },
    } as unknown as PrismaService;
    const mail = {
      send: jest.fn().mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:1025')),
    } as unknown as MailService;

    const service = new NotificationsService(prisma, mail);
    await expect(
      service.notify({
        userId: 'u-1',
        type: NotificationType.HOLD_READY,
        title: 'Đã có bản giữ',
        body: 'Mã GT1-001',
      }),
    ).resolves.toBeUndefined();

    expect(prisma.notification.create).toHaveBeenCalledTimes(1);
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'n-2' },
      data: {
        emailStatus: 'FAILED',
        emailAttempts: { increment: 1 },
        emailLastError: 'ECONNREFUSED 127.0.0.1:1025',
      },
    });
  });

  it('retries FAILED notifications with fewer than maxAttempts and counts recovered', async () => {
    const prisma = {
      notification: {
        findMany: jest.fn().mockResolvedValue([
          { id: 'n-1', title: 'Tin 1', body: 'Nội dung 1', user: { email: 'sv.a@dt06.test' } },
          { id: 'n-2', title: 'Tin 2', body: 'Nội dung 2', user: { email: 'sv.b@dt06.test' } },
        ]),
        update: jest.fn().mockResolvedValue({}),
      },
    } as unknown as PrismaService;
    const mail = {
      send: jest
        .fn()
        .mockResolvedValueOnce({ messageId: 'ok-1' })
        .mockRejectedValueOnce(new Error('SMTP timeout')),
    } as unknown as MailService;

    const service = new NotificationsService(prisma, mail);
    const recovered = await service.retryFailedEmails(3);
    expect(recovered).toBe(1);
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { emailStatus: 'FAILED', emailAttempts: { lt: 3 } },
      }),
    );
  });
});
