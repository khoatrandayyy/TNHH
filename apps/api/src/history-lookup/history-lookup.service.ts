import { HttpStatus, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  BORROW_REQUEST_STATUS_LABEL,
  COPY_STATUS_LABEL,
  ErrorCode,
  LOAN_STATUS_LABEL,
  type BorrowRequestStatus,
  type CopyStatus,
  type HistoryCopyItem,
  type HistoryTimelineResult,
  type HistoryUserBrief,
  type HistoryWaitlistItem,
  type LoanStatus,
  type TimelineEventItem,
  type TimelineLookupMode,
  type TitleHistoryDetail,
} from '@dt06/shared';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const ACTION_LABEL: Record<string, string> = {
  REQUEST_CREATED: 'Gửi yêu cầu mượn',
  REQUEST_CANCELLED: 'Hủy yêu cầu',
  HOLD_ASSIGNED: 'Giữ bản cho sinh viên',
  HOLD_EXPIRED: 'Hết hạn giữ bản',
  COPY_HOLD_ASSIGNED: 'Gán giữ bản sao',
  COPY_HOLD_REASSIGNED: 'Chuyển giữ cho người kế tiếp',
  COPY_TO_RESHELVE: 'Chuyển bản sang chờ về kệ',
  COPY_SHELVED: 'Đã cất bản về kệ',
  COPY_RESHELVED: 'Đã cất bản về kệ',
  LOAN_CREATED: 'Bàn giao sách cho sinh viên',
  REQUEST_PICKED_UP: 'Sinh viên đã nhận sách',
  COPY_LOANED: 'Bàn giao bản sao (đang mượn)',
  LOAN_RETURNED: 'Ghi nhận trả sách',
  COPY_CREATED: 'Thêm bản sao mới',
  COPY_ADDED: 'Thêm bản sao mới',
};

const ALL_STATUS_LABELS: Record<string, string> = {
  ...COPY_STATUS_LABEL,
  ...BORROW_REQUEST_STATUS_LABEL,
  ...LOAN_STATUS_LABEL,
};

function statusText(code: string | null): string | null {
  if (!code) return null;
  return ALL_STATUS_LABELS[code] ?? code;
}

/**
 * NV-05 (BR-12): Tra cứu trạng thái hiện tại theo đầu sách và dòng thời gian lịch sử theo bản sao / sinh viên.
 */
@Injectable()
export class HistoryLookupService {
  constructor(private readonly prisma: PrismaService) {}

  async getTitleDetail(titleId: string): Promise<TitleHistoryDetail> {
    const title = await this.prisma.title.findUnique({
      where: { id: titleId },
      select: { id: true, code: true, name: true, author: true },
    });
    if (!title) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, 'Không tìm thấy đầu sách');
    }

    const [copies, activeHolds, activeLoans, waiting] = await Promise.all([
      this.prisma.copy.findMany({
        where: { titleId },
        orderBy: { barcode: 'asc' },
        select: { id: true, barcode: true, status: true },
      }),
      this.prisma.borrowRequest.findMany({
        where: { titleId, status: 'DuocGiu', copyId: { not: null } },
        select: {
          copyId: true,
          holdExpiresAt: true,
          user: { select: { id: true, fullName: true, studentCode: true, email: true } },
        },
      }),
      this.prisma.loan.findMany({
        where: { status: 'DangMuon', copy: { titleId } },
        select: {
          copyId: true,
          dueAt: true,
          isOverdue: true,
          user: { select: { id: true, fullName: true, studentCode: true, email: true } },
        },
      }),
      this.prisma.borrowRequest.findMany({
        where: { titleId, status: 'DangCho' },
        orderBy: [{ requestedAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          requestedAt: true,
          user: { select: { id: true, fullName: true, studentCode: true, email: true } },
        },
      }),
    ]);

    const holdByCopy = new Map<string, HistoryCopyItem['holder']>();
    for (const h of activeHolds) {
      if (!h.copyId || !h.holdExpiresAt) continue;
      holdByCopy.set(h.copyId, {
        user: h.user,
        kind: 'HOLD',
        until: h.holdExpiresAt.toISOString(),
      });
    }
    const loanByCopy = new Map<string, HistoryCopyItem['holder']>();
    const nowMs = Date.now();
    for (const l of activeLoans) {
      loanByCopy.set(l.copyId, {
        user: l.user,
        kind: 'LOAN',
        until: l.dueAt.toISOString(),
        isOverdue: l.isOverdue || l.dueAt.getTime() < nowMs,
      });
    }

    const studyingSet = new Set<string>();
    if (waiting.length > 0) {
      const studying = await this.prisma.studentCourseProgress.findMany({
        where: {
          userId: { in: waiting.map((w) => w.user.id) },
          status: 'DangHoc',
          course: { materials: { some: { titleId } } },
        },
        select: { userId: true },
      });
      for (const row of studying) studyingSet.add(row.userId);
    }

    return {
      title,
      copies: copies.map((c) => ({
        id: c.id,
        barcode: c.barcode,
        status: c.status as CopyStatus,
        holder: loanByCopy.get(c.id) ?? holdByCopy.get(c.id) ?? null,
      })),
      waitlist: waiting.map(
        (w, idx): HistoryWaitlistItem => ({
          position: idx + 1,
          requestId: w.id,
          requestedAt: w.requestedAt.toISOString(),
          user: w.user,
          isStudyingRelatedCourse: studyingSet.has(w.user.id),
        }),
      ),
    };
  }

  async getTimeline(mode: TimelineLookupMode, rawQuery: string): Promise<HistoryTimelineResult> {
    const q = rawQuery.trim();
    if (!q) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Vui lòng nhập từ khóa tra cứu');
    }

    return mode === 'copy' ? this.timelineByCopy(q) : this.timelineByStudent(q);
  }

  private async timelineByCopy(barcodeQuery: string): Promise<HistoryTimelineResult> {
    const copy = await this.prisma.copy.findFirst({
      where: { barcode: { equals: barcodeQuery, mode: 'insensitive' } },
      select: {
        id: true,
        barcode: true,
        status: true,
        title: { select: { name: true, code: true } },
      },
    });
    if (!copy) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, `Không tìm thấy bản sao có mã “${barcodeQuery}”`);
    }

    const [requests, loans] = await Promise.all([
      this.prisma.borrowRequest.findMany({
        where: { copyId: copy.id },
        select: { id: true, user: { select: { id: true, fullName: true, studentCode: true, email: true } } },
      }),
      this.prisma.loan.findMany({
        where: { copyId: copy.id },
        select: { id: true, user: { select: { id: true, fullName: true, studentCode: true, email: true } } },
      }),
    ]);

    const requestUsers = new Map(requests.map((r) => [r.id, r.user]));
    const loanUsers = new Map(loans.map((l) => [l.id, l.user]));

    const orFilters: Prisma.AuditLogWhereInput[] = [{ entityType: 'Copy', entityId: copy.id }];
    if (requests.length > 0) orFilters.push({ entityType: 'BorrowRequest', entityId: { in: requests.map((r) => r.id) } });
    if (loans.length > 0) orFilters.push({ entityType: 'Loan', entityId: { in: loans.map((l) => l.id) } });

    const logs = await this.prisma.auditLog.findMany({
      where: { OR: orFilters },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });

    const events = await this.enrichLogs(logs, (log) => {
      const targetUser =
        log.entityType === 'BorrowRequest'
          ? requestUsers.get(log.entityId)
          : log.entityType === 'Loan'
            ? loanUsers.get(log.entityId)
            : undefined;
      return buildSummary(log.action, targetUser, copy.barcode, copy.title.name);
    });

    return {
      mode: 'copy',
      subjectLabel: copy.barcode,
      subjectSub: `${copy.title.name} · ${COPY_STATUS_LABEL[copy.status as CopyStatus]}`,
      events,
    };
  }

  private async timelineByStudent(studentQuery: string): Promise<HistoryTimelineResult> {
    const student = await this.prisma.user.findFirst({
      where: {
        role: 'SV',
        OR: [
          { studentCode: { equals: studentQuery, mode: 'insensitive' } },
          { email: { equals: studentQuery, mode: 'insensitive' } },
        ],
      },
      select: { id: true, fullName: true, studentCode: true, email: true, missedCount: true },
    });
    if (!student) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, `Không tìm thấy sinh viên “${studentQuery}”`);
    }

    const [requests, loans] = await Promise.all([
      this.prisma.borrowRequest.findMany({
        where: { userId: student.id },
        select: { id: true, title: { select: { name: true } }, copy: { select: { barcode: true } } },
      }),
      this.prisma.loan.findMany({
        where: { userId: student.id },
        select: { id: true, copy: { select: { barcode: true, title: { select: { name: true } } } } },
      }),
    ]);

    const requestMeta = new Map(requests.map((r) => [r.id, { title: r.title.name, barcode: r.copy?.barcode ?? null }]));
    const loanMeta = new Map(loans.map((l) => [l.id, { title: l.copy.title.name, barcode: l.copy.barcode }]));

    const orFilters: Prisma.AuditLogWhereInput[] = [{ actorId: student.id }];
    if (requests.length > 0) orFilters.push({ entityType: 'BorrowRequest', entityId: { in: requests.map((r) => r.id) } });
    if (loans.length > 0) orFilters.push({ entityType: 'Loan', entityId: { in: loans.map((l) => l.id) } });

    const logs = await this.prisma.auditLog.findMany({
      where: { OR: orFilters },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 200,
    });

    const events = await this.enrichLogs(logs, (log) => {
      const meta =
        log.entityType === 'BorrowRequest'
          ? requestMeta.get(log.entityId)
          : log.entityType === 'Loan'
            ? loanMeta.get(log.entityId)
            : undefined;
      return buildSummary(log.action, student, meta?.barcode ?? null, meta?.title ?? null);
    });

    return {
      mode: 'student',
      subjectLabel: student.studentCode ? `${student.fullName} (${student.studentCode})` : student.fullName,
      subjectSub: `${student.email} · Bỏ lỡ: ${student.missedCount} lần`,
      events,
    };
  }

  private async enrichLogs(
    logs: Array<{
      id: string;
      entityType: string;
      entityId: string;
      action: string;
      fromStatus: string | null;
      toStatus: string | null;
      actorType: 'USER' | 'SYSTEM';
      actorId: string | null;
      createdAt: Date;
    }>,
    summarize: (log: { entityType: string; entityId: string; action: string }) => string,
  ): Promise<TimelineEventItem[]> {
    const actorIds = [...new Set(logs.map((l) => l.actorId).filter((id): id is string => Boolean(id)))];
    const actors = actorIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, fullName: true, role: true, studentCode: true },
        })
      : [];
    const actorMap = new Map(actors.map((a) => [a.id, a]));

    return logs.map((l) => {
      const actor = l.actorId ? actorMap.get(l.actorId) : undefined;
      const actorName =
        l.actorType === 'SYSTEM' || !actor
          ? 'Hệ thống'
          : actor.studentCode
            ? `${actor.fullName} (${actor.studentCode})`
            : actor.fullName;
      return {
        id: l.id,
        entityType: l.entityType,
        entityId: l.entityId,
        action: l.action,
        fromStatus: statusText(l.fromStatus) as BorrowRequestStatus | CopyStatus | LoanStatus | null,
        toStatus: statusText(l.toStatus) as BorrowRequestStatus | CopyStatus | LoanStatus | null,
        actorType: l.actorType,
        actorName,
        actorRole: actor?.role ?? null,
        summary: summarize(l),
        createdAt: l.createdAt.toISOString(),
      };
    });
  }
}

function buildSummary(
  action: string,
  user: HistoryUserBrief | undefined,
  barcode: string | null,
  titleName: string | null,
): string {
  const base = ACTION_LABEL[action] ?? action;
  const parts: string[] = [base];
  if (titleName) parts.push(`“${titleName}”`);
  if (barcode) parts.push(`bản ${barcode}`);
  if (user) {
    parts.push(user.studentCode ? `SV ${user.studentCode} (${user.fullName})` : user.fullName);
  }
  return parts.join(' · ');
}
