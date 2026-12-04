import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { ErrorCode, UserRole, type HandoverLookup, type HandoverResult, type ReturnPreview, type ReturnResult } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { UUID } from '../holds/holds.controller';
import { LoansService } from './loans.service';

const bad = (message: string) => new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message);

@Controller('loans')
@Roles(UserRole.NV)
export class LoansController {
  constructor(private readonly loans: LoansService) {}

  /** NV-02: tìm bản đang giữ theo mã SV hoặc mã bản sao. */
  @Get('holds-lookup')
  holdsLookup(@Query('q') q: unknown): Promise<HandoverLookup> {
    if (typeof q !== 'string' || q.trim() === '') throw bad('Quét thẻ sinh viên hoặc mã bản sao');
    return this.loans.holdsLookup(q);
  }

  /** NV-02: bàn giao một cuốn. Body: { requestId, studentId, barcode }. */
  @Post('handover')
  @HttpCode(HttpStatus.OK)
  handover(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<HandoverResult> {
    const { requestId, studentId, barcode, via } = (body ?? {}) as { requestId?: unknown; studentId?: unknown; barcode?: unknown; via?: unknown };
    if (typeof requestId !== 'string' || !UUID.test(requestId)) throw bad('Thiếu hoặc sai mã yêu cầu');
    if (typeof studentId !== 'string' || !UUID.test(studentId)) throw bad('Thiếu hoặc sai mã sinh viên');
    if (typeof barcode !== 'string' || barcode.trim() === '') throw bad('Thiếu mã bản sao');
    if (via !== undefined && via !== 'pickupCode') throw bad('Giá trị via không hợp lệ');
    return this.loans.handover(user, { requestId, studentId, barcode, ...(via === 'pickupCode' ? { via } : {}) });
  }

  /** NV-03: xem trước lượt mượn của một bản sao (BR-11). */
  @Get('return-lookup')
  returnLookup(@Query('barcode') barcode: unknown): Promise<ReturnPreview> {
    if (typeof barcode !== 'string' || barcode.trim() === '') throw bad('Quét hoặc gõ mã bản sao');
    return this.loans.returnLookup(barcode);
  }

  /** NV-03: ghi nhận trả theo mã bản sao. Body: { barcode }. */
  @Post('return')
  @HttpCode(HttpStatus.OK)
  returnCopy(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<ReturnResult> {
    const barcode = (body as { barcode?: unknown } | null)?.barcode;
    if (typeof barcode !== 'string' || barcode.trim() === '') throw bad('Quét hoặc gõ mã bản sao');
    return this.loans.returnCopy(user, barcode);
  }
}
