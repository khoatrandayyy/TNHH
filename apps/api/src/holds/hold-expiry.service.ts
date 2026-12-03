import { Inject, Injectable, Logger } from '@nestjs/common';
import { NotificationType } from '@dt06/shared';
import { writeAudit } from '../audit/audit';
import { releaseCopy, type ReleaseResult } from './release-copy';
import { NOTIFICATIONS_PORT, type NotificationsPort } from '../notifications/notifications.port';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigService } from '../system-config/system-config.service';

const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

interface LockedHoldRow {
  id: string;
  user_id: string;
  title_id: string;
  status: string;
  copy_id: string | null;
  hold_expires_at: Date | null;
}

interface ExpiryOutcome {
  expiredRequestId: string;
  expiredUserId: string;
  expiredTitleId: string;
  titleName: string;
  released: ReleaseResult | null;
}

/**
 * HT-01 (BR-06, BR-03, D7): tự động hết hạn các lượt Được giữ quá hạn,
 * tăng missedCount của SV và chuyển bản sao sang người chờ đầu hàng (hoặc Chờ về kệ).
 */
@Injectable()
export class HoldExpiryService {
  private readonly logger = new Logger(HoldExpiryService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    @Inject(NOTIFICATIONS_PORT) private readonly notifications: NotificationsPort,
  ) {}

  /** Quét và xử lý toàn bộ yêu cầu Được giữ đã quá hạn tại thời điểm `now`. Trả về số lượt đã hết hạn. */
  async processExpiredHolds(now = new Date()): Promise<number> {
    const allConfig = await this.config.getAll();
    const holdDurationMinutes = await this.config.holdDurationMinutes(allConfig);
    const pickupLocation = await this.config.pickupLocation(allConfig);

    const candidates = await this.prisma.borrowRequest.findMany({
      where: { status: 'DuocGiu', holdExpiresAt: { lte: now } },
      select: { id: true, copyId: true },
      orderBy: [{ holdExpiresAt: 'asc' }, { id: 'asc' }],
    });

    let processed = 0;
    for (const candidate of candidates) {
      try {
        const outcome = await this.expireOne(candidate.id, candidate.copyId, holdDurationMinutes, now);
        if (!outcome) continue;
        processed += 1;
        await this.notifyAfterCommit(outcome, pickupLocation);
      } catch (err) {
        this.logger.error(`Không thể xử lý hết hạn cho yêu cầu ${candidate.id}`, err as Error);
      }
    }
    return processed;
  }

  private async expireOne(
    requestId: string,
    peekCopyId: string | null,
    holdDurationMinutes: number,
    now: Date,
  ): Promise<ExpiryOutcome | null> {
    return this.prisma.$transaction(async (tx) => {
      // Giữ đúng thứ tự khóa với releaseCopy & NV-02: bản sao trước, yêu cầu sau.
      if (peekCopyId) {
        await tx.$queryRaw`SELECT id FROM copies WHERE id = ${peekCopyId}::uuid FOR UPDATE`;
      }
      const [locked] = await tx.$queryRaw<LockedHoldRow[]>`
        SELECT id, user_id, title_id, status, copy_id, hold_expires_at
        FROM borrow_requests
        WHERE id = ${requestId}::uuid
        FOR UPDATE`;

      if (!locked || locked.status !== 'DuocGiu' || !locked.hold_expires_at || locked.hold_expires_at > now) {
        return null;
      }

      // Nếu bản sao được gán khác với peekCopyId (hiếm), khóa thêm cho chắc chắn trước khi nhả bản.
      if (locked.copy_id && locked.copy_id !== peekCopyId) {
        await tx.$queryRaw`SELECT id FROM copies WHERE id = ${locked.copy_id}::uuid FOR UPDATE`;
      }

      const title = await tx.title.findUnique({ where: { id: locked.title_id }, select: { name: true } });

      await tx.borrowRequest.update({
        where: { id: locked.id },
        data: { status: 'QuaHanNhan', closedAt: now, activeKey: null },
      });
      await tx.user.update({
        where: { id: locked.user_id },
        data: { missedCount: { increment: 1 } },
      });
      await writeAudit(tx, {
        entityType: 'BorrowRequest',
        entityId: locked.id,
        action: 'HOLD_EXPIRED',
        fromStatus: 'DuocGiu',
        toStatus: 'QuaHanNhan',
        actorId: null,
        metadata: locked.copy_id ? { copyId: locked.copy_id } : undefined,
      });

      const released = locked.copy_id
        ? await releaseCopy(tx, locked.copy_id, {
            actorId: null,
            holdDurationMinutes,
            reason: 'HOLD_EXPIRED',
            now,
          })
        : null;

      return {
        expiredRequestId: locked.id,
        expiredUserId: locked.user_id,
        expiredTitleId: locked.title_id,
        titleName: title?.name ?? 'Học liệu',
        released,
      };
    }, TX_OPTIONS);
  }

  private async notifyAfterCommit(outcome: ExpiryOutcome, pickupLocation: string): Promise<void> {
    await this.safeNotify({
      userId: outcome.expiredUserId,
      type: NotificationType.HOLD_EXPIRED,
      title: `Đã quá hạn nhận “${outcome.titleName}”`,
      body: 'Lượt giữ bản của bạn đã hết hạn và bị hủy lượt theo quy định.',
      payload: { requestId: outcome.expiredRequestId, titleId: outcome.expiredTitleId },
    });

    if (outcome.released?.kind === 'held') {
      const { released } = outcome;
      await this.safeNotify({
        userId: released.userId,
        type: NotificationType.HOLD_READY,
        title: `Đã có bản giữ cho “${released.titleName}”`,
        body: `Đến nhận tại ${pickupLocation} trước ${released.holdExpiresAt.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}.`,
        payload: { requestId: released.requestId, holdExpiresAt: released.holdExpiresAt.toISOString() },
      });
    }
  }

  private async safeNotify(input: Parameters<NotificationsPort['notify']>[0]): Promise<void> {
    try {
      await this.notifications.notify(input);
    } catch (err) {
      this.logger.error(`Gửi thông báo ${input.type} thất bại cho user ${input.userId}`, err as Error);
    }
  }
}
