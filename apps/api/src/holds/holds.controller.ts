import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ErrorCode, UserRole, type AssignHoldResult, type PendingHoldItem } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { HoldsService } from './holds.service';

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('holds')
@Roles(UserRole.NV)
export class HoldsController {
  constructor(private readonly holds: HoldsService) {}

  /** NV-01: danh sách "Cần giữ bản" theo thứ tự hàng chờ (BR-04). */
  @Get('pending')
  pending(): Promise<PendingHoldItem[]> {
    return this.holds.pending();
  }

  /** NV-01: giữ một bản sao cho yêu cầu. Body: { requestId, barcode }. */
  @Post('assign')
  @HttpCode(HttpStatus.OK)
  assign(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<AssignHoldResult> {
    const { requestId, barcode } = (body ?? {}) as { requestId?: unknown; barcode?: unknown };
    if (typeof requestId !== 'string' || !UUID.test(requestId)) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Thiếu hoặc sai mã yêu cầu');
    }
    if (typeof barcode !== 'string' || barcode.trim() === '') {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Nhập hoặc quét mã bản sao');
    }
    return this.holds.assign(user, requestId, barcode);
  }
}
