import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ErrorCode, type CreateRequestResult, type MyRequest, type MyTitleState, type RequestQuota } from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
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
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
  ) {}

  /**
   * SV-02: gửi yêu cầu cho một đầu sách. Mọi yêu cầu vào trạng thái Đang chờ (D6: luôn qua bước
   * NV chọn bản để giữ – BR-04). Kiểm BR-09 rồi BR-08 trong cùng giao dịch; khóa dòng users của SV
   * để hai lần bấm đồng thời không cùng lọt qua hạn mức.
   */
  async create(user: AuthUser, titleId: string): Promise<CreateRequestResult> {
    const limits = await this.config.requestLimits();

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

    const [request] = await this.loadMyRequests(this.prisma, { id: created });
    return { request, quota: await this.quota(user.id) };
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
    closedAt: r.closedAt?.toISOString() ?? null,
  };
}
