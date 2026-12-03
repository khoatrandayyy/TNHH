import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  ErrorCode,
  type CreateRequestResult,
  type MyLoan,
  type MyRequest,
  type MyRequestsOverview,
  type MyTitleState,
  type RequestQuota,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { holdReadyNotice } from '../holds/hold-ready-notice';
import { releaseCopy, type ReleaseResult } from '../holds/release-copy';
import { NOTIFICATIONS_PORT, type NotificationsPort } from '../notifications/notifications.port';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigService } from '../system-config/system-config.service';

/** Giao dịch nghiệp vụ: đủ rộng cho độ trễ tới Supabase (Tokyo). */
export const TX_OPTIONS = { maxWait: 10_000, timeout: 20_000 } as const;

type Db = PrismaService | Prisma.TransactionClient;

const requestInclude = {
  title: { select: { id: true, code: true, name: true, author: true } },
  copy: { select: { barcode: true } },
} satisfies Prisma.BorrowRequestInclude;
type RequestRow = Prisma.BorrowRequestGetPayload<{ include: typeof requestInclude }>;

@Injectable()
export class RequestsService {
  private readonly logger = new Logger(RequestsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    @Inject(NOTIFICATIONS_PORT) private readonly notifications: NotificationsPort,
  ) {}

  /**
   * SV-02: gửi yêu cầu cho một đầu sách. Mọi yêu cầu vào trạng thái Đang chờ (D6: luôn qua bước
   * NV chọn bản để giữ – BR-04). Kiểm BR-09 rồi BR-08 trong cùng giao dịch; khóa dòng users của SV
   * để hai lần bấm đồng thời không cùng lọt qua hạn mức.
   */
  async create(user: AuthUser, titleId: string): Promise<CreateRequestResult> {
    const config = await this.config.getAll();
    const limits = await this.config.requestLimits(config);
    const lateBlock = await this.config.lateReturnBlock(config);

    const created = await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM users WHERE id = ${user.id}::uuid FOR UPDATE`;

      const title = await tx.title.findUnique({ where: { id: titleId }, select: { id: true, name: true } });
      if (!title) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.TITLE_NOT_FOUND, 'Không tìm thấy đầu sách');

      const duplicate = await tx.borrowRequest.findFirst({
        where: { userId: user.id, titleId, status: { in: ['DangCho', 'DuocGiu'] } },
        select: { id: true },
      });
      if (duplicate) {
        throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.REQUEST_DUPLICATE, `Bạn đã có yêu cầu đang hoạt động cho “${title.name}”`);
      }
      const borrowing = await tx.loan.findFirst({
        where: { userId: user.id, status: 'DangMuon', copy: { titleId } },
        select: { id: true },
      });
      if (borrowing) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.REQUEST_ALREADY_BORROWING,
          `Bạn đang mượn “${title.name}”, không gửi thêm yêu cầu cho đầu sách này được`,
        );
      }

      await this.assertNotBlocked(tx, user.id, lateBlock);

      const quota = await this.quotaWith(tx, user.id, limits);
      if (quota.activeHoldsAndLoans >= quota.maxActiveHoldsAndLoans) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.REQUEST_LIMIT_ACTIVE,
          `Bạn đã có ${quota.activeHoldsAndLoans} bản đang giữ hoặc đang mượn (tối đa ${quota.maxActiveHoldsAndLoans}). Nhận hoặc trả bớt rồi gửi lại.`,
        );
      }
      if (quota.waiting >= quota.maxWaitingRequests) {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.REQUEST_LIMIT_WAITING,
          `Bạn đã có ${quota.waiting} yêu cầu đang chờ (tối đa ${quota.maxWaitingRequests}). Hủy bớt ở Yêu cầu của tôi rồi gửi lại.`,
        );
      }

      let request;
      try {
        request = await tx.borrowRequest.create({
          data: { userId: user.id, titleId, status: 'DangCho', activeKey: activeKey(user.id, titleId) },
          select: { id: true },
        });
      } catch (err) {
        // Chốt chặn cuối của BR-09: ràng buộc unique trên active_key.
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
          throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.REQUEST_DUPLICATE, `Bạn đã có yêu cầu đang hoạt động cho “${title.name}”`);
        }
        throw err;
      }
      await writeAudit(tx, {
        entityType: 'BorrowRequest',
        entityId: request.id,
        action: 'REQUEST_CREATED',
        fromStatus: null,
        toStatus: 'DangCho',
        actorId: user.id,
        metadata: { titleId },
      });
      return request.id;
    }, TX_OPTIONS);

    // Đọc song song và dùng lại hạn mức đã nạp: mỗi lượt đi về CSDL tính vào NFR-04.
    const [[request], quota] = await Promise.all([
      this.loadMyRequests(this.prisma, { id: created }),
      this.quotaWith(this.prisma, user.id, limits),
    ]);
    return { request, quota };
  }

  /** SV-03: mọi yêu cầu và lượt mượn của SV, kèm hạn mức và nơi nhận sách. */
  async overview(userId: string): Promise<MyRequestsOverview> {
    const config = await this.config.getAll();
    const [requests, loans, quota] = await Promise.all([
      this.loadMyRequests(this.prisma, { userId }),
      this.prisma.loan.findMany({
        where: { userId },
        orderBy: { borrowedAt: 'desc' },
        include: { copy: { select: { barcode: true, title: { select: { id: true, code: true, name: true } } } } },
      }),
      this.quotaWith(this.prisma, userId, await this.config.requestLimits(config)),
    ]);
    return {
      requests,
      loans: loans.map(
        (l): MyLoan => ({
          id: l.id,
          status: l.status,
          title: l.copy.title,
          copyBarcode: l.copy.barcode,
          borrowedAt: l.borrowedAt.toISOString(),
          dueAt: l.dueAt.toISOString(),
          returnedAt: l.returnedAt?.toISOString() ?? null,
          isOverdue: l.isOverdue,
        }),
      ),
      quota,
      pickupLocation: await this.config.pickupLocation(config),
    };
  }

  /**
   * SV-05: hủy yêu cầu Đang chờ hoặc Được giữ của chính mình.
   * Hủy Đang chờ: người đứng sau tự lên một bậc (vị trí tính động – BR-02).
   * Hủy Được giữ: nhả bản qua BR-03 (người đầu hàng được giữ ngay, hoặc bản sang Chờ về kệ).
   */
  async cancel(user: AuthUser, requestId: string): Promise<MyRequest> {
    const holdDurationMinutes = await this.config.holdDurationMinutes();
    const notFound = () => new AppException(HttpStatus.NOT_FOUND, ErrorCode.REQUEST_NOT_FOUND, 'Không tìm thấy yêu cầu');

    const released = await this.prisma.$transaction(async (tx) => {
      const peek = await tx.borrowRequest.findUnique({ where: { id: requestId }, select: { userId: true, copyId: true } });
      if (!peek || peek.userId !== user.id) throw notFound();
      // Thứ tự khóa: bản sao → yêu cầu (giống releaseCopy và các luồng NV).
      if (peek.copyId) await tx.$queryRaw`SELECT id FROM copies WHERE id = ${peek.copyId}::uuid FOR UPDATE`;
      const [locked] = await tx.$queryRaw<{ status: string; copy_id: string | null }[]>`
        SELECT status, copy_id FROM borrow_requests WHERE id = ${requestId}::uuid FOR UPDATE`;
      if (!locked) throw notFound();
      if (locked.status !== 'DangCho' && locked.status !== 'DuocGiu') {
        throw new AppException(
          HttpStatus.BAD_REQUEST,
          ErrorCode.REQUEST_NOT_CANCELLABLE,
          'Yêu cầu này đã kết thúc hoặc đã nhận sách, không hủy được nữa',
        );
      }

      await tx.borrowRequest.update({
        where: { id: requestId },
        data: { status: 'DaHuy', closedAt: new Date(), activeKey: null, pickupCode: null },
      });
      await writeAudit(tx, {
        entityType: 'BorrowRequest',
        entityId: requestId,
        action: 'REQUEST_CANCELLED',
        fromStatus: locked.status,
        toStatus: 'DaHuy',
        actorId: user.id,
        metadata: locked.copy_id ? { copyId: locked.copy_id } : undefined,
      });

      if (locked.status === 'DuocGiu' && locked.copy_id) {
        return releaseCopy(tx, locked.copy_id, { actorId: user.id, holdDurationMinutes, reason: 'REQUEST_CANCELLED' });
      }
      return null;
    }, TX_OPTIONS);

    if (released) await this.notifyHeld(released);
    const [request] = await this.loadMyRequests(this.prisma, { id: requestId });
    return request;
  }

  /** Báo HOLD_READY sau khi commit; lỗi gửi chỉ ghi log, không làm hỏng thao tác đã xong. */
  async notifyHeld(result: ReleaseResult): Promise<void> {
    if (result.kind !== 'held') return;
    try {
      await this.notifications.notify(holdReadyNotice(result, await this.config.pickupLocation()));
    } catch (err) {
      this.logger.error(`HOLD_READY notify failed for request ${result.requestId}`, err as Error);
    }
  }

  /**
   * BR-21: chặn gửi yêu cầu mới khi (a) SV còn lượt Đang mượn đã quá hạn trả, hoặc (b) SV đã trả trễ
   * từ `threshold` lần trở lên và lần trả trễ gần nhất chưa quá `blockMinutes`. Chỉ kiểm lúc gửi
   * (như BR-08) nên việc HT tự giữ bản cho người đầu hàng (BR-03) không bị ảnh hưởng.
   */
  private async assertNotBlocked(db: Db, userId: string, rule: { threshold: number; blockMinutes: number }, now = new Date()): Promise<void> {
    const overdue = await db.loan.findFirst({
      where: { userId, status: 'DangMuon', dueAt: { lt: now } },
      orderBy: { dueAt: 'asc' },
      select: { copy: { select: { barcode: true, title: { select: { name: true } } } } },
    });
    if (overdue) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.REQUEST_BLOCKED_OVERDUE,
        `Bạn đang có “${overdue.copy.title.name}” (bản ${overdue.copy.barcode}) quá hạn trả. Trả sách rồi gửi yêu cầu mới.`,
      );
    }

    if (rule.threshold <= 0 || rule.blockMinutes <= 0) return;
    const lateWhere = { userId, status: 'DaTra', isOverdue: true } satisfies Prisma.LoanWhereInput;
    const lateCount = await db.loan.count({ where: lateWhere });
    if (lateCount < rule.threshold) return;
    const latest = await db.loan.findFirst({ where: lateWhere, orderBy: { returnedAt: 'desc' }, select: { returnedAt: true } });
    if (!latest?.returnedAt) return;
    const until = new Date(latest.returnedAt.getTime() + rule.blockMinutes * 60_000);
    if (until.getTime() <= now.getTime()) return;
    const untilText = until.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
    throw new AppException(
      HttpStatus.BAD_REQUEST,
      ErrorCode.REQUEST_BLOCKED_LATE_RETURNS,
      `Bạn đã trả trễ ${lateCount} lần nên tạm không gửi được yêu cầu mới đến ${untilText}.`,
    );
  }

  /** Hạn mức BR-08 hiện tại của SV. */
  async quota(userId: string): Promise<RequestQuota> {
    return this.quotaWith(this.prisma, userId, await this.config.requestLimits());
  }

  private async quotaWith(
    db: Db,
    userId: string,
    limits: { maxActiveHoldsAndLoans: number; maxWaitingRequests: number },
  ): Promise<RequestQuota> {
    const [held, loans, waiting] = await Promise.all([
      db.borrowRequest.count({ where: { userId, status: 'DuocGiu' } }),
      db.loan.count({ where: { userId, status: 'DangMuon' } }),
      db.borrowRequest.count({ where: { userId, status: 'DangCho' } }),
    ]);
    return { activeHoldsAndLoans: held + loans, waiting, ...limits };
  }

  /** Trạng thái của chính SV với từng đầu sách trong kết quả tìm kiếm (để ẩn nút gửi khi vi phạm BR-09). */
  async titleStates(userId: string, titleIds: string[]): Promise<Map<string, MyTitleState>> {
    const states = new Map<string, MyTitleState>(titleIds.map((id) => [id, { request: null, borrowing: false }]));
    if (titleIds.length === 0) return states;
    const [requests, loans] = await Promise.all([
      this.loadMyRequests(this.prisma, { userId, titleId: { in: titleIds }, status: { in: ['DangCho', 'DuocGiu'] } }),
      this.prisma.loan.findMany({
        where: { userId, status: 'DangMuon', copy: { titleId: { in: titleIds } } },
        select: { copy: { select: { titleId: true } } },
      }),
    ]);
    for (const r of requests) states.get(r.title.id)!.request = { id: r.id, status: r.status, position: r.position };
    for (const l of loans) states.get(l.copy.titleId)!.borrowing = true;
    return states;
  }

  /** Nạp yêu cầu kèm vị trí hàng chờ (BR-02) – sắp xếp mới nhất trước. */
  async loadMyRequests(db: Db, where: Prisma.BorrowRequestWhereInput): Promise<MyRequest[]> {
    const rows = await db.borrowRequest.findMany({ where, include: requestInclude, orderBy: { requestedAt: 'desc' } });
    const queue = await queuePositions(
      db,
      rows.filter((r) => r.status === 'DangCho').map((r) => r.id),
    );
    return rows.map((r) => toMyRequest(r, queue.get(r.id)));
  }
}

export function activeKey(userId: string, titleId: string): string {
  return `${userId}:${titleId}`;
}

interface QueueInfo {
  position: number;
  freeCopies: number;
}

/**
 * BR-02: vị trí = số yêu cầu Đang chờ của cùng đầu sách gửi trước mình + 1
 * (cùng thời điểm thì so id để thứ tự luôn xác định). Kèm số bản rảnh để biết lượt đã có bản chưa.
 */
export async function queuePositions(db: Db, requestIds: string[]): Promise<Map<string, QueueInfo>> {
  if (requestIds.length === 0) return new Map();
  const rows = await db.$queryRaw<{ id: string; position: bigint; free_copies: bigint }[]>`
    SELECT r.id,
      (SELECT count(*) FROM borrow_requests o
        WHERE o.title_id = r.title_id AND o.status = 'DangCho'
          AND (o.requested_at, o.id) < (r.requested_at, r.id)) + 1 AS position,
      (SELECT count(*) FROM copies c
        WHERE c.title_id = r.title_id AND c.status IN ('SanSang', 'ChoVeKe')) AS free_copies
    FROM borrow_requests r
    WHERE r.id = ANY(${requestIds}::uuid[]) AND r.status = 'DangCho'
  `;
  return new Map(rows.map((r) => [r.id, { position: Number(r.position), freeCopies: Number(r.free_copies) }]));
}

function toMyRequest(r: RequestRow, queue: QueueInfo | undefined): MyRequest {
  const waiting = r.status === 'DangCho' && queue;
  return {
    id: r.id,
    status: r.status,
    title: r.title,
    requestedAt: r.requestedAt.toISOString(),
    position: waiting ? queue.position : null,
    awaitingHold: waiting ? queue.position <= queue.freeCopies : false,
    copyBarcode: r.copy?.barcode ?? null,
    holdExpiresAt: r.holdExpiresAt?.toISOString() ?? null,
    pickupCode: r.status === 'DuocGiu' ? r.pickupCode : null,
    closedAt: r.closedAt?.toISOString() ?? null,
  };
}
