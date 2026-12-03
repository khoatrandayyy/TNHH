import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, type AssignHoldResult, type CopyStatus, type PendingHoldItem } from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService, TX_OPTIONS } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';
import { newPickupCode } from './pickup-code';

/** Bản sao còn rảnh – có thể chọn để giữ (BR-04). */
export const HOLDABLE_COPY_STATUSES: CopyStatus[] = ['SanSang', 'ChoVeKe'];

/** Chuẩn hóa mã bản sao gõ tay / quét: bỏ khoảng trắng, viết hoa. */
export function normalizeBarcode(value: string): string {
  return value.trim().toUpperCase();
}

@Injectable()
export class HoldsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    private readonly requests: RequestsService,
  ) {}

  /**
   * NV-01 / BR-04: danh sách "Cần giữ bản". Với mỗi đầu sách có k bản rảnh, k yêu cầu Đang chờ
   * đứng đầu hàng (FIFO – BR-02) là việc cần làm. Cả danh sách xếp theo thời điểm gửi.
   */
  async pending(): Promise<PendingHoldItem[]> {
    const rows = await this.prisma.$queryRaw<{ id: string; title_id: string; user_id: string; requested_at: Date; position: bigint }[]>`
      WITH free AS (
        SELECT title_id, count(*) AS n FROM copies
        WHERE status IN ('SanSang', 'ChoVeKe')
        GROUP BY title_id
      ), ranked AS (
        SELECT r.id, r.title_id, r.user_id, r.requested_at,
          row_number() OVER (PARTITION BY r.title_id ORDER BY r.requested_at, r.id) AS position
        FROM borrow_requests r
        JOIN free f ON f.title_id = r.title_id
        WHERE r.status = 'DangCho'
      )
      SELECT ranked.id, ranked.title_id, ranked.user_id, ranked.requested_at, ranked.position
      FROM ranked JOIN free f ON f.title_id = ranked.title_id
      WHERE ranked.position <= f.n
      ORDER BY ranked.requested_at, ranked.id`;
    if (rows.length === 0) return [];

    const titleIds = [...new Set(rows.map((r) => r.title_id))];
    const userIds = [...new Set(rows.map((r) => r.user_id))];
    const [titles, users, copies] = await Promise.all([
      this.prisma.title.findMany({ where: { id: { in: titleIds } }, select: { id: true, code: true, name: true } }),
      this.prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, fullName: true, studentCode: true } }),
      this.prisma.copy.findMany({
        where: { titleId: { in: titleIds }, status: { in: HOLDABLE_COPY_STATUSES } },
        select: { id: true, barcode: true, status: true, titleId: true },
        orderBy: { barcode: 'asc' },
      }),
    ]);
    const titleById = new Map(titles.map((t) => [t.id, t]));
    const userById = new Map(users.map((u) => [u.id, u]));

    return rows.map((r) => ({
      requestId: r.id,
      requestedAt: r.requested_at.toISOString(),
      position: Number(r.position),
      student: userById.get(r.user_id)!,
      title: titleById.get(r.title_id)!,
      copies: copies.filter((c) => c.titleId === r.title_id).map(({ id, barcode, status }) => ({ id, barcode, status })),
    }));
  }

  /**
   * NV-01: giữ một bản sao cụ thể cho một yêu cầu Đang chờ.
   * Trong một giao dịch: khóa bản sao rồi yêu cầu (cùng thứ tự với releaseCopy / hủy yêu cầu),
   * kiểm lại mọi điều kiện sau khi khóa → hai NV thao tác cùng lúc thì chỉ một người thành công,
   * người kia nhận 409 (BR-01, NFR-03).
   */
  async assign(staff: AuthUser, requestId: string, barcodeInput: string): Promise<AssignHoldResult> {
    const barcode = normalizeBarcode(barcodeInput);
    const holdDurationMinutes = await this.config.holdDurationMinutes();

    const result = await this.prisma.$transaction(async (tx) => {
      const copy = await tx.copy.findUnique({ where: { barcode }, select: { id: true } });
      if (!copy) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.HOLD_COPY_NOT_FOUND, `Không có bản sao mã ${barcode}`);

      const [lockedCopy] = await tx.$queryRaw<{ id: string; title_id: string; status: CopyStatus }[]>`
        SELECT id, title_id, status FROM copies WHERE id = ${copy.id}::uuid FOR UPDATE`;
      const [request] = await tx.$queryRaw<{ id: string; title_id: string; user_id: string; status: string; requested_at: Date }[]>`
        SELECT id, title_id, user_id, status, requested_at FROM borrow_requests WHERE id = ${requestId}::uuid FOR UPDATE`;
      if (!request) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.REQUEST_NOT_FOUND, 'Không tìm thấy yêu cầu');
      if (request.status !== 'DangCho') {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.HOLD_REQUEST_NOT_WAITING,
          'Yêu cầu này không còn ở trạng thái Đang chờ (có thể vừa được giữ hoặc đã hủy)',
        );
      }
      if (lockedCopy.title_id !== request.title_id) {
        throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.HOLD_COPY_WRONG_TITLE, `Bản ${barcode} không thuộc đầu sách của yêu cầu này`);
      }
      if (!HOLDABLE_COPY_STATUSES.includes(lockedCopy.status)) {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.HOLD_COPY_UNAVAILABLE, `Bản ${barcode} vừa được người khác giữ hoặc đang mượn. Chọn bản khác.`);
      }

      // BR-04 + BR-02: chỉ giữ cho yêu cầu nằm trong nhóm đầu hàng vừa đủ số bản rảnh.
      const [line] = await tx.$queryRaw<{ ahead: bigint; free: bigint }[]>`
        SELECT
          (SELECT count(*) FROM borrow_requests o
            WHERE o.title_id = ${request.title_id}::uuid AND o.status = 'DangCho'
              AND (o.requested_at, o.id) < (${request.requested_at}::timestamptz, ${request.id}::uuid)) AS ahead,
          (SELECT count(*) FROM copies c
            WHERE c.title_id = ${request.title_id}::uuid AND c.status IN ('SanSang', 'ChoVeKe')) AS free`;
      if (Number(line.ahead) >= Number(line.free)) {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.HOLD_NOT_IN_LINE, 'Chưa đến lượt yêu cầu này: còn người gửi trước đang chờ cùng đầu sách');
      }

      const now = new Date();
      const holdExpiresAt = new Date(now.getTime() + holdDurationMinutes * 60_000);
      const pickupCode = await newPickupCode(tx);
      const updated = await tx.borrowRequest.update({
        where: { id: request.id },
        data: { status: 'DuocGiu', copyId: lockedCopy.id, holdStartedAt: now, holdExpiresAt, pickupCode },
        select: {
          user: { select: { id: true, fullName: true, studentCode: true } },
          title: { select: { id: true, code: true, name: true } },
        },
      });
      await tx.copy.update({ where: { id: lockedCopy.id }, data: { status: 'DangGiu', version: { increment: 1 } } });
      await writeAudit(
        tx,
        {
          entityType: 'BorrowRequest',
          entityId: request.id,
          action: 'HOLD_ASSIGNED',
          fromStatus: 'DangCho',
          toStatus: 'DuocGiu',
          actorId: staff.id,
          metadata: { copyId: lockedCopy.id, barcode, holdExpiresAt: holdExpiresAt.toISOString() },
        },
        {
          entityType: 'Copy',
          entityId: lockedCopy.id,
          action: 'COPY_HOLD_ASSIGNED',
          fromStatus: lockedCopy.status,
          toStatus: 'DangGiu',
          actorId: staff.id,
          metadata: { requestId: request.id },
        },
      );
      return { request: updated, holdExpiresAt, pickupCode };
    }, TX_OPTIONS);

    // SV-04: báo sau khi commit; lỗi gửi không làm hỏng thao tác đã xong.
    await this.requests.notifyHeld({
      kind: 'held',
      requestId,
      userId: result.request.user.id,
      titleName: result.request.title.name,
      holdExpiresAt: result.holdExpiresAt,
      pickupCode: result.pickupCode,
    });

    return {
      requestId,
      copyBarcode: barcode,
      holdExpiresAt: result.holdExpiresAt.toISOString(),
      student: result.request.user,
      title: result.request.title,
    };
  }
}
