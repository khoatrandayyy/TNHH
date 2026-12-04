import type { Prisma } from '@prisma/client';

export type AuditEntity = 'Copy' | 'BorrowRequest' | 'Loan' | 'User';

export interface AuditEntry {
  entityType: AuditEntity;
  entityId: string;
  /** Tên thao tác, VD REQUEST_CREATED, REQUEST_CANCELLED, HOLD_ASSIGNED. */
  action: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  /** null = hệ thống tự làm (BR-12: "người/HT thực hiện"). */
  actorId: string | null;
  metadata?: Prisma.InputJsonValue;
}

/** BR-12: ghi nhật ký trong CÙNG giao dịch với thay đổi trạng thái. */
export async function writeAudit(tx: Prisma.TransactionClient, ...entries: AuditEntry[]): Promise<void> {
  if (entries.length === 0) return;
  await tx.auditLog.createMany({
    data: entries.map((e) => ({
      entityType: e.entityType,
      entityId: e.entityId,
      action: e.action,
      fromStatus: e.fromStatus ?? null,
      toStatus: e.toStatus ?? null,
      actorType: e.actorId ? 'USER' : 'SYSTEM',
      actorId: e.actorId,
      metadata: e.metadata,
    })),
  });
}
