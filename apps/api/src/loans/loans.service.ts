import { HttpStatus, Injectable } from '@nestjs/common';
import { ErrorCode, type HandoverLookup, type HandoverResult } from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { normalizeBarcode } from '../holds/holds.service';
import { PrismaService } from '../prisma/prisma.service';
import { TX_OPTIONS } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';

export interface HandoverInput {
  requestId: string;
  studentId: string;
  barcode: string;
}

@Injectable()
export class LoansService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
  ) {}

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
    let student = await this.prisma.user.findFirst({ where: { role: 'SV', studentCode: { equals: q, mode: 'insensitive' } }, select });
    if (!student) {
      const held = await this.prisma.borrowRequest.findFirst({
        where: { status: 'DuocGiu', copy: { barcode: normalizeBarcode(q) } },
        select: { user: { select } },
      });
      student = held?.user ?? null;
    }
    if (!student) throw notFound();

    const now = new Date();
    const [holds, loanDurationMinutes] = await Promise.all([
      this.prisma.borrowRequest.findMany({
        where: { userId: student.id, status: 'DuocGiu' },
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
        data: { status: 'DaNhan', closedAt: now, activeKey: null },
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
          metadata: { copyId: copy.id, loanId: loan.id },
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
