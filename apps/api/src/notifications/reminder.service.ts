import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma, type ReminderKind } from '@prisma/client';
import { APP_TIMEZONE, ErrorCode, NotificationType, type NotifyInput, type RemindOverdueResult } from '@dt06/shared';
import { AppException } from '../common/app.exception';
import { overdueDays } from '../loans/loans.service';
import { NOTIFICATIONS_PORT, type NotificationsPort } from './notifications.port';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigService } from '../system-config/system-config.service';

export interface ReminderBatchResult {
  holdReminders: number;
  loanReminders: number;
  overdueReminders: number;
}

/** Mốc trong reminder_logs (kind LOAN_DUE) cho nhắc sau hạn: tự động và NV bấm (BR-20). */
export const OVERDUE_PREFIX = 'overdue#';
export const MANUAL_PREFIX = 'manual#';

const overdueLoanSelect = {
  id: true,
  userId: true,
  status: true,
  dueAt: true,
  copy: { select: { barcode: true, title: { select: { name: true } } } },
} satisfies Prisma.LoanSelect;
type OverdueLoanRow = Prisma.LoanGetPayload<{ select: typeof overdueLoanSelect }>;

function overdueNotice(l: OverdueLoanRow, now: Date): NotifyInput {
  const days = overdueDays(l.dueAt, now);
  const dueText = l.dueAt.toLocaleString('vi-VN', { timeZone: APP_TIMEZONE });
  return {
    userId: l.userId,
    type: NotificationType.LOAN_OVERDUE_REMINDER,
    title: `Quá hạn trả “${l.copy.title.name}”`,
    body: `Bản sao ${l.copy.barcode} đã quá hạn trả ${days} ngày (hạn ${dueText}). Vui lòng mang trả sớm; khi còn sách quá hạn, bạn chưa gửi được yêu cầu mượn mới.`,
    payload: { loanId: l.id, copyBarcode: l.copy.barcode, dueAt: l.dueAt.toISOString(), overdueDays: days },
  };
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

    const overdueEveryMin = await this.config.overdueReminderIntervalMinutes(allConfig);

    const holdReminders = holdBeforeMin > 0 ? await this.remindExpiringHolds(now, holdBeforeMin, pickupLocation) : 0;
    const loanReminders = loanBeforeMin > 0 ? await this.remindDueLoans(now, loanBeforeMin) : 0;
    const overdueReminders = overdueEveryMin > 0 ? await this.remindOverdueLoans(now, overdueEveryMin) : 0;
    return { holdReminders, loanReminders, overdueReminders };
  }

  /**
   * BR-20: NV bấm "Nhắc trả" cho một lượt mượn đang quá hạn. Mỗi lượt mượn nhắc tay tối đa một lần
   * mỗi ngày (theo giờ Việt Nam), dùng reminder_logs với mốc `manual#<ngày>`.
   */
  async remindOverdueManually(loanId: string, now = new Date()): Promise<RemindOverdueResult> {
    const loan = await this.prisma.loan.findUnique({ where: { id: loanId }, select: overdueLoanSelect });
    if (!loan) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.LOAN_NOT_FOUND, 'Không tìm thấy lượt mượn');
    if (loan.status !== 'DangMuon' || loan.dueAt.getTime() >= now.getTime()) {
      throw new AppException(HttpStatus.CONFLICT, ErrorCode.LOAN_NOT_OVERDUE, `Bản ${loan.copy.barcode} không còn quá hạn trả`);
    }
    const day = now.toLocaleDateString('en-CA', { timeZone: APP_TIMEZONE });
    const milestone = `${MANUAL_PREFIX}${day}`;
    try {
      await this.prisma.reminderLog.create({ data: { kind: 'LOAN_DUE', targetId: loan.id, milestone } });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.LOAN_ALREADY_REMINDED_TODAY,
          `Hôm nay đã nhắc trả bản ${loan.copy.barcode} rồi. Mai nhắc lại được.`,
        );
      }
      throw err;
    }
    try {
      await this.notifications.notify(overdueNotice(loan, now));
    } catch (err) {
      await this.prisma.reminderLog.deleteMany({ where: { kind: 'LOAN_DUE', targetId: loan.id, milestone } }).catch(() => undefined);
      throw err;
    }
    return { loanId: loan.id, remindedAt: now.toISOString() };
  }

  /**
   * BR-20: sau hạn trả, nhắc lại mỗi `intervalMinutes` cho tới khi trả. Mốc thứ k là
   * `overdue#k@<hạn trả>` (k = số chu kỳ đã trôi qua kể từ hạn), nên mỗi chu kỳ chỉ gửi một lần.
   */
  private async remindOverdueLoans(now: Date, intervalMinutes: number): Promise<number> {
    const loans = await this.prisma.loan.findMany({
      where: { status: 'DangMuon', dueAt: { lt: now } },
      select: overdueLoanSelect,
      orderBy: { dueAt: 'asc' },
    });
    let sent = 0;
    for (const l of loans) {
      const k = Math.floor((now.getTime() - l.dueAt.getTime()) / (intervalMinutes * 60_000));
      const milestone = `${OVERDUE_PREFIX}${k}@${l.dueAt.toISOString()}`;
      if (await this.claimAndSend('LOAN_DUE', l.id, milestone, overdueNotice(l, now))) sent += 1;
    }
    return sent;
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
