import { NotificationType } from '@dt06/shared';
import type { AuthUser } from '../../src/auth/auth.types';
import type { MailService } from '../../src/mail/mail.service';
import { NotificationsService } from '../../src/notifications/notifications.service';
import type { PrismaService } from '../../src/prisma/prisma.service';
import { createStudent, createTestPrisma, resetDb } from './db-helpers';

describe('SV-04 & HT-02 – thông báo 2 kênh & chịu lỗi email (CSDL thật)', () => {
  let prisma: PrismaService;
  let mailSend: jest.Mock;
  let service: NotificationsService;
  let a: AuthUser, b: AuthUser;

  beforeAll(() => {
    prisma = createTestPrisma();
    mailSend = jest.fn();
    service = new NotificationsService(prisma, { send: mailSend } as unknown as MailService);
  });

  beforeEach(async () => {
    mailSend.mockReset();
    await resetDb(prisma);
    [a, b] = [await createStudent(prisma, 'A'), await createStudent(prisma, 'B')];
  });

  afterAll(() => prisma.$disconnect());

  it('creates in-app notification even when SMTP fails, then recovers on retry', async () => {
    mailSend.mockRejectedValueOnce(new Error('SMTP offline')).mockResolvedValueOnce({ messageId: 'ok-retry' });

    await expect(
      service.notify({
        userId: a.id,
        type: NotificationType.HOLD_READY,
        title: 'Đã có bản giữ cho “Giải tích 1”',
        body: 'Mã GT1-001 · nhận tại Quầy 1 trước 04/12 09:30.',
        payload: { copyBarcode: 'GT1-001' },
      }),
    ).resolves.toBeUndefined();

    const firstList = await service.listForUser(a.id);
    expect(firstList.unreadCount).toBe(1);
    expect(firstList.items[0]).toMatchObject({
      type: 'HOLD_READY',
      emailStatus: 'FAILED',
      readAt: null,
    });

    const recovered = await service.retryFailedEmails(3);
    expect(recovered).toBe(1);

    const afterRetry = await service.listForUser(a.id);
    expect(afterRetry.items[0].emailStatus).toBe('SENT');
  });

  it('enforces ownership on markRead and updates unreadCount on markAllRead', async () => {
    mailSend.mockResolvedValue({ messageId: 'ok' });
    await service.notify({ userId: a.id, type: NotificationType.GENERAL, title: 'Tin 1', body: 'Nội dung 1' });
    await service.notify({ userId: a.id, type: NotificationType.GENERAL, title: 'Tin 2', body: 'Nội dung 2' });

    const listA = await service.listForUser(a.id);
    expect(listA.unreadCount).toBe(2);

    // B không được đánh dấu thông báo của A
    await expect(service.markRead(b.id, listA.items[0].id)).rejects.toMatchObject({ code: 'NOTIFICATION_NOT_FOUND' });

    await service.markRead(a.id, listA.items[0].id);
    expect((await service.listForUser(a.id)).unreadCount).toBe(1);

    const all = await service.markAllRead(a.id);
    expect(all.updated).toBe(1);
    expect((await service.listForUser(a.id)).unreadCount).toBe(0);
  });
});
