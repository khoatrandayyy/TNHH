import { HttpStatus, Injectable } from '@nestjs/common';
import {
  COPY_STATUS_LABEL,
  ErrorCode,
  isPickupCode,
  type CopyStatus,
  type HandoverLookup,
  type HandoverResult,
  type ReturnPreview,
  type ReturnResult,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { normalizeBarcode } from '../holds/holds.service';
import { releaseCopy } from '../holds/release-copy';
import { PrismaService } from '../prisma/prisma.service';
import { RequestsService, TX_OPTIONS } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';

const DAY_MS = 864e5;

/** Số ngày trễ hạn, làm tròn lên; 0 nếu chưa trễ. */
export function overdueDays(dueAt: Date, at: Date): number {
  const late = at.getTime() - dueAt.getTime();
  return late > 0 ? Math.ceil(late / DAY_MS) : 0;
}

export interface HandoverInput {
  requestId: string;
  studentId: string;
  barcode: string;
  via?: 'pickupCode';
}

@Injectable()
export class LoansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    private readonly requests: RequestsService,
  ) {}

  /** NV-03 / BR-11: xem người mượn, hạn trả, cờ quá hạn trước khi ghi nhận trả. */
  async returnLookup(barcodeInput: string): Promise<ReturnPreview> {
    const barcode = normalizeBarcode(barcodeInput);
    const copy = await this.prisma.copy.findUnique({ where: { barcode }, select: { id: true, status: true } });
    if (!copy) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.RETURN_COPY_NOT_FOUND, `Không có bản sao mã ${barcode}`);
    if (copy.status !== 'DangMuon') throw notOnLoan(barcode, copy.status);

    const loan = await this.prisma.loan.findFirst({
      where: { copyId: copy.id, status: 'DangMuon' },
      select: {
        id: true,
        borrowedAt: true,
        dueAt: true,
        user: { select: { id: true, fullName: true, studentCode: true } },
        copy: { select: { title: { select: { id: true, code: true, name: true } } } },
      },
    });
    if (!loan) throw notOnLoan(barcode, copy.status);
    const days = overdueDays(loan.dueAt, new Date());
    return {
      loanId: loan.id,
      copyBarcode: barcode,
      title: loan.copy.title,
      student: loan.user,
      borrowedAt: loan.borrowedAt.toISOString(),
      dueAt: loan.dueAt.toISOString(),
      overdue: days > 0,
      overdueDays: days,
    };
  }

  /**
   * NV-03: ghi nhận trả theo mã bản sao. Trong một giao dịch: khóa bản sao rồi lượt mượn, lượt
   * mượn → Đã trả (gắn cờ quá hạn nếu trễ – BR-11), rồi nhả bản qua BR-03: còn người chờ thì giữ
   * ngay cho người đầu hàng (không bị chặn bởi BR-08), không ai chờ thì bản về Sẵn sàng.
   */
  async returnCopy(staff: AuthUser, barcodeInput: string): Promise<ReturnResult> {
    const barcode = normalizeBarcode(barcodeInput);
    const holdDurationMinutes = await this.config.holdDurationMinutes();

    const result = await this.prisma.$transaction(async (tx) => {
      const [copy] = await tx.$queryRaw<{ id: string; status: CopyStatus }[]>`
        SELECT id, status FROM copies WHERE barcode = ${barcode} FOR UPDATE`;
      if (!copy) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.RETURN_COPY_NOT_FOUND, `Không có bản sao mã ${barcode}`);
      if (copy.status !== 'DangMuon') throw notOnLoan(barcode, copy.status);
      const [loan] = await tx.$queryRaw<{ id: string; due_at: Date }[]>`
        SELECT id, due_at FROM loans WHERE copy_id = ${copy.id}::uuid AND status = 'DangMuon' FOR UPDATE`;
      if (!loan) throw notOnLoan(barcode, copy.status);

      const now = new Date();
      const isOverdue = now.getTime() > loan.due_at.getTime();
      const returned = await tx.loan.update({
        where: { id: loan.id },
        data: { status: 'DaTra', returnedAt: now, isOverdue },
        select: {
          user: { select: { id: true, fullName: true, studentCode: true } },
          copy: { select: { title: { select: { id: true, code: true, name: true } } } },
        },
      });
      await writeAudit(tx, {
        entityType: 'Loan',
        entityId: loan.id,
        action: 'LOAN_RETURNED',
        fromStatus: 'DangMuon',
        toStatus: 'DaTra',
        actorId: staff.id,
        metadata: { copyId: copy.id, isOverdue, dueAt: loan.due_at.toISOString() },
      });

      const released = await releaseCopy(tx, copy.id, {
        actorId: staff.id,
        holdDurationMinutes,
        reason: 'LOAN_RETURNED',
        idleStatus: 'SanSang',
        now,
      });
      const nextStudent =
        released.kind === 'held'
          ? await tx.user.findUniqueOrThrow({ where: { id: released.userId }, select: { id: true, fullName: true, studentCode: true } })
          : null;
      return { loanId: loan.id, now, isOverdue, dueAt: loan.due_at, returned, released, nextStudent };
    }, TX_OPTIONS);

    // SV-04: báo người được giữ sau khi commit.
    await this.requests.notifyHeld(result.released);

    return {
      loanId: result.loanId,
      copyBarcode: barcode,
      title: result.returned.copy.title,
      student: result.returned.user,
      returnedAt: result.now.toISOString(),
      isOverdue: result.isOverdue,
      overdueDays: overdueDays(result.dueAt, result.now),
      next:
        result.released.kind === 'held'
          ? {
              kind: 'held',
              requestId: result.released.requestId,
              student: result.nextStudent!,
              holdExpiresAt: result.released.holdExpiresAt.toISOString(),
            }
          : { kind: 'shelf' },
    };
  }

  /**
   * NV-02: một ô nhận cả mã SV lẫn mã bản sao. Mã SV khớp thì lấy SV đó; không thì coi là mã bản
   * sao đang giữ và lấy SV được giữ bản đó. Trả về mọi bản đang giữ cho SV (Được giữ), đánh dấu
   * bản đã quá hạn giữ để giao diện khóa dòng (BR-10).
   */
  async holdsLookup(query: string): Promise<HandoverLookup> {
    const q = query.trim();
    const notFound = () =>
      new AppException(HttpStatus.NOT_FOUND, ErrorCode.HANDOVER_LOOKUP_NOT_FOUND, `Không tìm thấy sinh viên hoặc bản sao đang giữ “${q}”`);
    if (!q) throw notFound();

    const select = { id: true, fullName: true, studentCode: true, email: true } as const;
    let matchedBy: HandoverLookup['matchedBy'] = 'studentCode';
    let onlyRequestId: string | null = null;
    let student: { id: string; fullName: string; studentCode: string | null; email: string } | null = null;

    if (isPickupCode(q)) {
      const held = await this.prisma.borrowRequest.findUnique({ where: { pickupCode: q }, select: { id: true, status: true, user: { select } } });
      if (!held || held.status !== 'DuocGiu') {
        throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.HANDOVER_LOOKUP_NOT_FOUND, `Mã nhận ${q} không còn hiệu lực hoặc không đúng`);
      }
      student = held.user;
      onlyRequestId = held.id;
      matchedBy = 'pickupCode';
    } else {
      student = await this.prisma.user.findFirst({ where: { role: 'SV', studentCode: { equals: q, mode: 'insensitive' } }, select });
      if (!student) {
        const held = await this.prisma.borrowRequest.findFirst({
          where: { status: 'DuocGiu', copy: { barcode: normalizeBarcode(q) } },
          select: { user: { select } },
        });
        student = held?.user ?? null;
        matchedBy = 'copyBarcode';
      }
    }
    if (!student) throw notFound();

    const now = new Date();
    const [holds, loanDurationMinutes] = await Promise.all([
      this.prisma.borrowRequest.findMany({
        where: { userId: student.id, status: 'DuocGiu', ...(onlyRequestId ? { id: onlyRequestId } : {}) },
        orderBy: { holdExpiresAt: 'asc' },
        select: {
          id: true,
          holdExpiresAt: true,
          title: { select: { id: true, code: true, name: true } },
          copy: { select: { barcode: true } },
        },
      }),
      this.config.loanDurationMinutes(),
    ]);

    return {
      matchedBy,
      student,
      holds: holds.map((h) => ({
        requestId: h.id,
        title: h.title,
        copyBarcode: h.copy?.barcode ?? '',
        holdExpiresAt: h.holdExpiresAt!.toISOString(),
        expired: h.holdExpiresAt!.getTime() <= now.getTime(),
      })),
      dueAtIfNow: new Date(now.getTime() + loanDurationMinutes * 60_000).toISOString(),
    };
  }

  /**
   * NV-02 / BR-10: bàn giao đúng bản đang giữ cho đúng SV khi chưa quá hạn giữ.
   * Trong một giao dịch, khóa bản sao rồi yêu cầu (cùng thứ tự với các luồng khác), kiểm lại
   * sau khi khóa: yêu cầu → Đã nhận, bản → Đang mượn, tạo lượt mượn có hạn trả (BR-05).
   */
  async handover(staff: AuthUser, input: HandoverInput): Promise<HandoverResult> {
    const barcode = normalizeBarcode(input.barcode);
    const loanDurationMinutes = await this.config.loanDurationMinutes();

    return this.prisma.$transaction(async (tx) => {
      const peek = await tx.borrowRequest.findUnique({ where: { id: input.requestId }, select: { copyId: true } });
      if (!peek) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.REQUEST_NOT_FOUND, 'Không tìm thấy yêu cầu');
      if (peek.copyId) await tx.$queryRaw`SELECT id FROM copies WHERE id = ${peek.copyId}::uuid FOR UPDATE`;
      const [request] = await tx.$queryRaw<
        { id: string; user_id: string; status: string; copy_id: string | null; hold_expires_at: Date | null }[]
      >`SELECT id, user_id, status, copy_id, hold_expires_at FROM borrow_requests WHERE id = ${input.requestId}::uuid FOR UPDATE`;

      if (request.status !== 'DuocGiu' || !request.copy_id) {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.HANDOVER_NOT_HELD, 'Yêu cầu này không còn ở trạng thái Được giữ, không bàn giao được');
      }
      if (request.user_id !== input.studentId) {
        throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.HANDOVER_WRONG_STUDENT, 'Bản này không giữ cho sinh viên đang nhận');
      }
      const copy = await tx.copy.findUniqueOrThrow({
        where: { id: request.copy_id },
        select: { id: true, barcode: true, status: true, title: { select: { id: true, code: true, name: true } } },
      });
      if (copy.barcode !== barcode) {
        throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.HANDOVER_WRONG_COPY, `Yêu cầu này giữ bản ${copy.barcode}, không phải ${barcode}`);
      }
      const now = new Date();
      if (!request.hold_expires_at || request.hold_expires_at.getTime() <= now.getTime()) {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.HANDOVER_HOLD_EXPIRED, `Bản ${copy.barcode} đã quá hạn giữ, không bàn giao được (BR-10)`);
      }

      const dueAt = new Date(now.getTime() + loanDurationMinutes * 60_000);
      const updated = await tx.borrowRequest.update({
        where: { id: request.id },
        data: { status: 'DaNhan', closedAt: now, activeKey: null, pickupCode: null },
        select: { user: { select: { id: true, fullName: true, studentCode: true } } },
      });
      await tx.copy.update({ where: { id: copy.id }, data: { status: 'DangMuon', version: { increment: 1 } } });
      const loan = await tx.loan.create({
        data: { requestId: request.id, copyId: copy.id, userId: request.user_id, borrowedAt: now, dueAt },
        select: { id: true },
      });
      await writeAudit(
        tx,
        {
          entityType: 'BorrowRequest',
          entityId: request.id,
          action: 'REQUEST_PICKED_UP',
          fromStatus: 'DuocGiu',
          toStatus: 'DaNhan',
          actorId: staff.id,
          metadata: { copyId: copy.id, loanId: loan.id, ...(input.via ? { via: input.via } : {}) },
        },
        {
          entityType: 'Copy',
          entityId: copy.id,
          action: 'COPY_LOANED',
          fromStatus: copy.status,
          toStatus: 'DangMuon',
          actorId: staff.id,
          metadata: { requestId: request.id, loanId: loan.id, studentId: request.user_id },
        },
        {
          entityType: 'Loan',
          entityId: loan.id,
          action: 'LOAN_CREATED',
          fromStatus: null,
          toStatus: 'DangMuon',
          actorId: staff.id,
          metadata: { requestId: request.id, copyId: copy.id, dueAt: dueAt.toISOString() },
        },
      );

      return {
        loanId: loan.id,
        requestId: request.id,
        copyBarcode: copy.barcode,
        dueAt: dueAt.toISOString(),
        student: updated.user,
        title: copy.title,
      };
    }, TX_OPTIONS);
  }
}

function notOnLoan(barcode: string, status: CopyStatus): AppException {
  return new AppException(
    HttpStatus.CONFLICT,
    ErrorCode.RETURN_NOT_ON_LOAN,
    `Bản ${barcode} không ở trạng thái Đang mượn (hiện: ${COPY_STATUS_LABEL[status]}), không ghi nhận trả được`,
  );
}
