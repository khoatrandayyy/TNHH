import type { Prisma } from '@prisma/client';
import { writeAudit } from '../audit/audit';
import { newPickupCode } from './pickup-code';

/** Trạng thái của bản khi không còn ai chờ. */
export type IdleCopyStatus = 'ChoVeKe' | 'SanSang';

/** Kết quả trả bản về luồng giữ: đã chuyển cho người đầu hàng, hoặc không ai chờ. */
export type ReleaseResult =
  | { kind: 'held'; requestId: string; userId: string; titleName: string; holdExpiresAt: Date; pickupCode: string }
  | { kind: 'shelf'; status: IdleCopyStatus };

export interface ReleaseOptions {
  /** Người gây ra việc nhả bản; null = hệ thống (job hết hạn giữ). */
  actorId: string | null;
  holdDurationMinutes: number;
  /** Lý do ghi vào audit, VD "REQUEST_CANCELLED", "HOLD_EXPIRED", "LOAN_RETURNED". */
  reason: string;
  /**
   * Bản đi đâu khi không ai chờ (BR-03): mặc định Chờ về kệ (bản đang nằm ở kệ giữ);
   * trả tại quầy (NV-03) thì về thẳng Sẵn sàng.
   */
  idleStatus?: IdleCopyStatus;
  now?: Date;
}

/**
 * BR-03: một bản vừa rảnh (hủy giữ, hết hạn giữ, trả sách) được giao ngay cho yêu cầu Đang chờ
 * đầu hàng của cùng đầu sách; không ai chờ thì bản sang Chờ về kệ.
 *
 * Gọi BÊN TRONG transaction. Thứ tự khóa: bản sao trước, rồi yêu cầu – các luồng khác (NV-03,
 * HT-01, trả sách) giữ đúng thứ tự này để không deadlock. Hàm tự khóa bản sao (khóa lại trong
 * cùng transaction là an toàn). Thông báo HOLD_READY do bên gọi gửi SAU khi commit.
 */
export async function releaseCopy(tx: Prisma.TransactionClient, copyId: string, opts: ReleaseOptions): Promise<ReleaseResult> {
  const now = opts.now ?? new Date();
  const [copy] = await tx.$queryRaw<{ id: string; title_id: string; status: string }[]>`
    SELECT id, title_id, status FROM copies WHERE id = ${copyId}::uuid FOR UPDATE`;
  if (!copy) throw new Error(`Copy ${copyId} not found`);

  const [next] = await tx.$queryRaw<{ id: string; user_id: string }[]>`
    SELECT id, user_id FROM borrow_requests
    WHERE title_id = ${copy.title_id}::uuid AND status = 'DangCho'
    ORDER BY requested_at, id
    LIMIT 1
    FOR UPDATE`;

  if (!next) {
    const status = opts.idleStatus ?? 'ChoVeKe';
    await tx.copy.update({ where: { id: copyId }, data: { status, version: { increment: 1 } } });
    await writeAudit(tx, {
      entityType: 'Copy',
      entityId: copyId,
      action: status === 'ChoVeKe' ? 'COPY_TO_RESHELVE' : 'COPY_AVAILABLE',
      fromStatus: copy.status,
      toStatus: status,
      actorId: opts.actorId,
      metadata: { reason: opts.reason },
    });
    return { kind: 'shelf', status };
  }

  const holdExpiresAt = new Date(now.getTime() + opts.holdDurationMinutes * 60_000);
  const pickupCode = await newPickupCode(tx);
  const held = await tx.borrowRequest.update({
    where: { id: next.id },
    data: { status: 'DuocGiu', copyId, holdStartedAt: now, holdExpiresAt, pickupCode },
    select: { title: { select: { name: true } } },
  });
  await tx.copy.update({ where: { id: copyId }, data: { status: 'DangGiu', version: { increment: 1 } } });
  await writeAudit(
    tx,
    {
      entityType: 'BorrowRequest',
      entityId: next.id,
      action: 'HOLD_ASSIGNED',
      fromStatus: 'DangCho',
      toStatus: 'DuocGiu',
      actorId: opts.actorId,
      metadata: { copyId, reason: opts.reason, holdExpiresAt: holdExpiresAt.toISOString() },
    },
    {
      entityType: 'Copy',
      entityId: copyId,
      action: 'COPY_HOLD_REASSIGNED',
      fromStatus: copy.status,
      toStatus: 'DangGiu',
      actorId: opts.actorId,
      metadata: { requestId: next.id, reason: opts.reason },
    },
  );
  return { kind: 'held', requestId: next.id, userId: next.user_id, titleName: held.title.name, holdExpiresAt, pickupCode };
}
