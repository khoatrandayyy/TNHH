import { HttpStatus, Injectable } from '@nestjs/common';
import {
  COPY_STATUS_LABEL,
  ErrorCode,
  type CopyStatus,
  type EndedHoldItem,
  type ReconciliationReport,
  type ReshelveItem,
  type ShelveResult,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { overdueDays } from '../loans/loans.service';
import { MANUAL_PREFIX, OVERDUE_PREFIX } from '../notifications/reminder.service';
import { PrismaService } from '../prisma/prisma.service';
import { TX_OPTIONS } from '../requests/requests.service';

/** Lượt giữ kết thúc mà NV cần đối chiếu (BR-06, BR-07). */
const ENDED_HOLD_STATUSES = ['QuaHanNhan', 'DaHuy'] as const;
/** Audit trên bản sao khi bản được giao cho một yêu cầu (NV-01 hoặc BR-03). */
const ASSIGN_ACTIONS = ['COPY_HOLD_ASSIGNED', 'COPY_HOLD_REASSIGNED'];
/** Audit của releaseCopy khi bản được nhả: chuyển cho người kế tiếp hoặc về kệ (BR-03). */
const RELEASE_ACTIONS = ['COPY_HOLD_REASSIGNED', 'COPY_TO_RESHELVE'];

const studentSelect = { id: true, fullName: true, studentCode: true } as const;
const titleSelect = { id: true, code: true, name: true } as const;

@Injectable()
export class HistoryService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * NV-04: ba câu hỏi của đối chiếu – bản nào đang chờ cất về kệ, lượt giữ nào vừa kết thúc
   * (quá hạn nhận / hủy) và hệ thống đã làm gì với bản đó, lượt mượn nào quá hạn trả.
   */
  async reconciliation(from: Date, to: Date): Promise<ReconciliationReport> {
    const now = new Date();
    const [reshelveCopies, ended, overdue] = await Promise.all([
      this.prisma.copy.findMany({
        where: { status: 'ChoVeKe' },
        orderBy: { updatedAt: 'asc' },
        select: { id: true, barcode: true, title: { select: titleSelect } },
      }),
      this.prisma.borrowRequest.findMany({
        where: { status: { in: [...ENDED_HOLD_STATUSES] }, copyId: { not: null }, closedAt: { gte: from, lte: to } },
        orderBy: { closedAt: 'desc' },
        select: {
          id: true,
          status: true,
          closedAt: true,
          holdStartedAt: true,
          copyId: true,
          user: { select: studentSelect },
          title: { select: titleSelect },
          copy: { select: { barcode: true } },
        },
      }),
      this.prisma.loan.findMany({
        where: { status: 'DangMuon', dueAt: { lt: now } },
        orderBy: { dueAt: 'asc' },
        select: { id: true, dueAt: true, user: { select: studentSelect }, copy: { select: { barcode: true, title: { select: titleSelect } } } },
      }),
    ]);

    const reminded = await this.lastOverdueReminders(overdue.map((l) => l.id));
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      reshelve: await this.withLastEnded(reshelveCopies),
      endedHolds: await this.withOutcome(ended),
      overdueLoans: overdue.map((l) => ({
        loanId: l.id,
        copyBarcode: l.copy.barcode,
        title: l.copy.title,
        student: l.user,
        dueAt: l.dueAt.toISOString(),
        overdueDays: overdueDays(l.dueAt, now),
        lastRemindedAt: reminded.get(l.id)?.toISOString() ?? null,
      })),
    };
  }

  /** Lần nhắc sau hạn gần nhất (tự động hoặc NV bấm) của từng lượt mượn (BR-20). */
  private async lastOverdueReminders(loanIds: string[]): Promise<Map<string, Date>> {
    if (loanIds.length === 0) return new Map();
    const logs = await this.prisma.reminderLog.groupBy({
      by: ['targetId'],
      where: {
        kind: 'LOAN_DUE',
        targetId: { in: loanIds },
        OR: [{ milestone: { startsWith: OVERDUE_PREFIX } }, { milestone: { startsWith: MANUAL_PREFIX } }],
      },
      _max: { sentAt: true },
    });
    const result = new Map<string, Date>();
    for (const l of logs) if (l._max.sentAt) result.set(l.targetId, l._max.sentAt);
    return result;
  }

  /** NV-04: NV xác nhận đã cất bản về kệ – Chờ về kệ → Sẵn sàng, nguyên tử, ghi audit (BR-12). */
  async shelve(staff: AuthUser, copyId: string): Promise<ShelveResult> {
    return this.prisma.$transaction(async (tx) => {
      const [copy] = await tx.$queryRaw<{ id: string; barcode: string; status: CopyStatus }[]>`
        SELECT id, barcode, status FROM copies WHERE id = ${copyId}::uuid FOR UPDATE`;
      if (!copy) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.COPY_NOT_FOUND, 'Không tìm thấy bản sao');
      if (copy.status !== 'ChoVeKe') {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.SHELVE_NOT_PENDING,
          `Bản ${copy.barcode} không còn ở Chờ về kệ (hiện: ${COPY_STATUS_LABEL[copy.status]})`,
        );
      }
      await tx.copy.update({ where: { id: copy.id }, data: { status: 'SanSang', version: { increment: 1 } } });
      await writeAudit(tx, {
        entityType: 'Copy',
        entityId: copy.id,
        action: 'COPY_SHELVED',
        fromStatus: 'ChoVeKe',
        toStatus: 'SanSang',
        actorId: staff.id,
      });
      return { copyId: copy.id, barcode: copy.barcode, status: 'SanSang' };
    }, TX_OPTIONS);
  }

  /** Gắn lượt giữ kết thúc gần nhất của mỗi bản đang Chờ về kệ (để NV biết vì sao bản ở đó). */
  private async withLastEnded(copies: { id: string; barcode: string; title: ReshelveItem['title'] }[]): Promise<ReshelveItem[]> {
    if (copies.length === 0) return [];
    const ended = await this.prisma.borrowRequest.findMany({
      where: { copyId: { in: copies.map((c) => c.id) }, status: { in: [...ENDED_HOLD_STATUSES] } },
      orderBy: { closedAt: 'desc' },
      select: { id: true, status: true, closedAt: true, copyId: true, user: { select: studentSelect } },
    });
    return copies.map((c) => {
      const last = ended.find((e) => e.copyId === c.id);
      return {
        copyId: c.id,
        barcode: c.barcode,
        title: c.title,
        lastEnded: last ? { requestId: last.id, status: last.status, student: last.user, closedAt: last.closedAt!.toISOString() } : null,
      };
    });
  }

  /**
   * "Hệ thống đã làm": tìm dòng audit giao bản C cho yêu cầu R (metadata.requestId = R); trong lúc
   * R giữ C, C không thể bị nhả cho ai khác, nên dòng nhả bản (COPY_HOLD_REASSIGNED /
   * COPY_TO_RESHELVE) kế tiếp trên C là kết quả khi R kết thúc.
   */
  private async withOutcome(
    ended: {
      id: string;
      status: EndedHoldItem['status'];
      closedAt: Date | null;
      holdStartedAt: Date | null;
      copyId: string | null;
      user: EndedHoldItem['student'];
      title: EndedHoldItem['title'];
      copy: { barcode: string } | null;
    }[],
  ): Promise<EndedHoldItem[]> {
    if (ended.length === 0) return [];
    const earliest = new Date(Math.min(...ended.map((e) => (e.holdStartedAt ?? e.closedAt!).getTime())));
    const audits = await this.prisma.auditLog.findMany({
      where: {
        entityType: 'Copy',
        entityId: { in: [...new Set(ended.map((e) => e.copyId!))] },
        action: { in: [...new Set([...ASSIGN_ACTIONS, ...RELEASE_ACTIONS])] },
        // Lùi một phút phòng lệch giờ giữa máy chủ ứng dụng và CSDL.
        createdAt: { gte: new Date(earliest.getTime() - 60_000) },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      select: { entityId: true, action: true, createdAt: true, metadata: true },
    });
    const nextRequestIds = audits.map((a) => metaRequestId(a.metadata)).filter((id): id is string => !!id);
    const nextRequests = await this.prisma.borrowRequest.findMany({
      where: { id: { in: nextRequestIds } },
      select: { id: true, user: { select: studentSelect } },
    });
    const studentByRequest = new Map(nextRequests.map((r) => [r.id, r.user]));

    return ended.map((e) => {
      const onCopy = audits.filter((a) => a.entityId === e.copyId);
      const assignedAt = onCopy.findIndex((a) => ASSIGN_ACTIONS.includes(a.action) && metaRequestId(a.metadata) === e.id);
      const release = assignedAt >= 0 ? onCopy.slice(assignedAt + 1).find((a) => RELEASE_ACTIONS.includes(a.action)) : undefined;
      let outcome: EndedHoldItem['outcome'] = { kind: 'unknown' };
      if (release?.action === 'COPY_TO_RESHELVE') outcome = { kind: 'shelf' };
      if (release?.action === 'COPY_HOLD_REASSIGNED') {
        const student = studentByRequest.get(metaRequestId(release.metadata) ?? '');
        if (student) outcome = { kind: 'held', student };
      }
      return {
        requestId: e.id,
        status: e.status,
        student: e.user,
        title: e.title,
        copyBarcode: e.copy?.barcode ?? '',
        closedAt: e.closedAt!.toISOString(),
        outcome,
      };
    });
  }
}

function metaRequestId(metadata: unknown): string | null {
  const id = (metadata as { requestId?: unknown } | null)?.requestId;
  return typeof id === 'string' ? id : null;
}
