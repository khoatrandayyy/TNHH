import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  ErrorCode,
  type NotificationItem,
  type NotificationsOverview,
  type NotifyInput,
} from '@dt06/shared';
import { AppException } from '../common/app.exception';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import type { NotificationsPort } from './notifications.port';

const MAX_EMAIL_ATTEMPTS = 3;

/**
 * SV-04 & HT-02: ghi thông báo trong app (kích hoạt Supabase Realtime qua RLS)
 * và gửi email qua Mailpit. Lỗi SMTP không làm hỏng nghiệp vụ: bản ghi in-app vẫn lưu,
 * email đánh dấu FAILED để scheduler thử lại tối đa 3 lần.
 */
@Injectable()
export class NotificationsService implements NotificationsPort {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  async notify(input: NotifyInput): Promise<void> {
    const created = await this.prisma.notification.create({
      data: {
        userId: input.userId,
        type: input.type,
        title: input.title,
        body: input.body,
        payload: input.payload as Prisma.InputJsonValue | undefined,
        emailStatus: 'PENDING',
      },
      select: { id: true, title: true, body: true },
    });

    const recipient = await this.prisma.user.findUnique({
      where: { id: input.userId },
      select: { email: true, fullName: true },
    });
    if (!recipient?.email) {
      await this.markEmailFailed(created.id, 'Không tìm thấy địa chỉ email người nhận');
      return;
    }

    await this.deliverEmail(created.id, recipient.email, created.title, created.body);
  }

  /** Thử lại các email gửi lỗi (HT-02), tối đa MAX_EMAIL_ATTEMPTS lần. */
  async retryFailedEmails(maxAttempts = MAX_EMAIL_ATTEMPTS): Promise<number> {
    const failed = await this.prisma.notification.findMany({
      where: { emailStatus: 'FAILED', emailAttempts: { lt: maxAttempts } },
      select: {
        id: true,
        title: true,
        body: true,
        user: { select: { email: true } },
      },
      orderBy: { createdAt: 'asc' },
      take: 50,
    });

    let recovered = 0;
    for (const row of failed) {
      if (!row.user.email) continue;
      const sent = await this.deliverEmail(row.id, row.user.email, row.title, row.body);
      if (sent) recovered += 1;
    }
    return recovered;
  }

  async listForUser(userId: string, limit = 50): Promise<NotificationsOverview> {
    const [rows, unreadCount] = await Promise.all([
      this.prisma.notification.findMany({
        where: { userId },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: limit,
      }),
      this.prisma.notification.count({ where: { userId, readAt: null } }),
    ]);

    return {
      items: rows.map(toNotificationItem),
      unreadCount,
    };
  }

  async markRead(userId: string, id: string): Promise<NotificationItem> {
    const existing = await this.prisma.notification.findUnique({ where: { id } });
    if (!existing || existing.userId !== userId) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOTIFICATION_NOT_FOUND, 'Không tìm thấy thông báo');
    }
    if (existing.readAt) return toNotificationItem(existing);

    const updated = await this.prisma.notification.update({
      where: { id },
      data: { readAt: new Date() },
    });
    return toNotificationItem(updated);
  }

  async markAllRead(userId: string): Promise<{ updated: number }> {
    const result = await this.prisma.notification.updateMany({
      where: { userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updated: result.count };
  }

  private async deliverEmail(notificationId: string, to: string, title: string, body: string): Promise<boolean> {
    try {
      await this.mail.send({
        to,
        subject: `[Thư viện DT-06] ${title}`,
        text: `${title}\n\n${body}`,
        html: `<p><strong>${escapeHtml(title)}</strong></p><p>${escapeHtml(body)}</p>`,
      });
      await this.prisma.notification.update({
        where: { id: notificationId },
        data: { emailStatus: 'SENT', emailAttempts: { increment: 1 }, emailLastError: null },
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`Gửi email thông báo ${notificationId} thất bại: ${message}`);
      await this.markEmailFailed(notificationId, message);
      return false;
    }
  }

  private async markEmailFailed(notificationId: string, reason: string): Promise<void> {
    await this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        emailStatus: 'FAILED',
        emailAttempts: { increment: 1 },
        emailLastError: reason.slice(0, 500),
      },
    });
  }
}

function toNotificationItem(row: {
  id: string;
  type: string;
  title: string;
  body: string;
  payload: Prisma.JsonValue;
  readAt: Date | null;
  emailStatus: 'PENDING' | 'SENT' | 'FAILED';
  createdAt: Date;
}): NotificationItem {
  const payload =
    row.payload && typeof row.payload === 'object' && !Array.isArray(row.payload)
      ? (row.payload as Record<string, unknown>)
      : null;
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    payload,
    readAt: row.readAt?.toISOString() ?? null,
    emailStatus: row.emailStatus,
    createdAt: row.createdAt.toISOString(),
  };
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
