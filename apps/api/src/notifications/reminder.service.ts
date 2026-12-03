import { Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma, type ReminderKind } from '@prisma/client';
import { NotificationType, type NotifyInput } from '@dt06/shared';
import { NOTIFICATIONS_PORT, type NotificationsPort } from './notifications.port';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigService } from '../system-config/system-config.service';

export interface ReminderBatchResult {
  holdReminders: number;
  loanReminders: number;
}

/**
 * SV-06 & HT-03 (BR-13): nhắc trước hạn nhận (mặc định 4h) và hạn trả (mặc định 1 ngày).
 * Dùng bảng reminder_logs (unique kind + targetId + milestone) để mỗi mốc chỉ gửi một lần.
 */
@Injectable()
export class ReminderService {
  private readonly logger = new Logger(ReminderService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    @Inject(NOTIFICATIONS_PORT) private readonly notifications: NotificationsPort,
  ) {}

  async processDueReminders(now = new Date()): Promise<ReminderBatchResult> {
    const allConfig = await this.config.getAll();
    const holdBeforeMin = await this.config.holdReminderBeforeMinutes(allConfig);
    const loanBeforeMin = await this.config.loanReminderBeforeMinutes(allConfig);
    const pickupLocation = await this.config.pickupLocation(allConfig);

    const holdReminders = holdBeforeMin > 0 ? await this.remindExpiringHolds(now, holdBeforeMin, pickupLocation) : 0;
    const loanReminders = loanBeforeMin > 0 ? await this.remindDueLoans(now, loanBeforeMin) : 0;
    return { holdReminders, loanReminders };
  }

  private async remindExpiringHolds(now: Date, beforeMinutes: number, pickupLocation: string): Promise<number> {
    const windowEnd = new Date(now.getTime() + beforeMinutes * 60_000);
    const holds = await this.prisma.borrowRequest.findMany({
      where: { status: 'DuocGiu', holdExpiresAt: { gt: now, lte: windowEnd } },
      select: {
        id: true,
        userId: true,
        holdExpiresAt: true,
        title: { select: { name: true } },
        copy: { select: { barcode: true } },
      },
      orderBy: { holdExpiresAt: 'asc' },
    });

    let sent = 0;
    for (const h of holds) {
      if (!h.holdExpiresAt) continue;
      const milestone = h.holdExpiresAt.toISOString();
      const deadlineText = h.holdExpiresAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      const barcodePart = h.copy?.barcode ? ` (bản sao ${h.copy.barcode})` : '';
      const ok = await this.claimAndSend('HOLD_EXPIRY', h.id, milestone, {
        userId: h.userId,
        type: NotificationType.HOLD_REMINDER,
        title: `Sắp hết hạn nhận “${h.title.name}”`,
        body: `Vui lòng đến nhận${barcodePart} tại ${pickupLocation} trước ${deadlineText}.`,
        payload: { requestId: h.id, copyBarcode: h.copy?.barcode ?? null, holdExpiresAt: milestone },
      });
      if (ok) sent += 1;
    }
    return sent;
  }

  private async remindDueLoans(now: Date, beforeMinutes: number): Promise<number> {
    const windowEnd = new Date(now.getTime() + beforeMinutes * 60_000);
    const loans = await this.prisma.loan.findMany({
      where: { status: 'DangMuon', dueAt: { gt: now, lte: windowEnd } },
      select: {
        id: true,
        userId: true,
        dueAt: true,
        copy: { select: { barcode: true, title: { select: { name: true } } } },
      },
      orderBy: { dueAt: 'asc' },
    });

    let sent = 0;
    for (const l of loans) {
      const milestone = l.dueAt.toISOString();
      const dueText = l.dueAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
      const ok = await this.claimAndSend('LOAN_DUE', l.id, milestone, {
        userId: l.userId,
        type: NotificationType.LOAN_DUE_REMINDER,
        title: `Sắp đến hạn trả “${l.copy.title.name}”`,
        body: `Bản sao ${l.copy.barcode} cần được trả trước ${dueText}.`,
        payload: { loanId: l.id, copyBarcode: l.copy.barcode, dueAt: milestone },
      });
      if (ok) sent += 1;
    }
    return sent;
  }

  /** Đảm bảo mỗi mốc nhắc chỉ gửi tối đa một lần; hoàn lại nếu gửi thất bại để lần sau thử lại. */
  private async claimAndSend(kind: ReminderKind, targetId: string, milestone: string, input: NotifyInput): Promise<boolean> {
    try {
      await this.prisma.reminderLog.create({ data: { kind, targetId, milestone } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        return false;
      }
      this.logger.error(`Lỗi ghi reminder_logs (${kind}, ${targetId})`, err as Error);
      return false;
    }

    try {
      await this.notifications.notify(input);
      return true;
    } catch (err) {
      this.logger.error(`Gửi nhắc hạn ${kind} thất bại cho ${targetId}`, err as Error);
      await this.prisma.reminderLog.deleteMany({ where: { kind, targetId, milestone } }).catch(() => undefined);
      return false;
    }
  }
}
