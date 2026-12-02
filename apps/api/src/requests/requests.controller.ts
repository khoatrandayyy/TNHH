import { Body, Controller, Get, HttpStatus, Post } from '@nestjs/common';
import { ErrorCode, UserRole, type CreateRequestResult, type RequestQuota } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { RequestsService } from './requests.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('requests')
@Roles(UserRole.SV)
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  /** SV-02: gửi yêu cầu mượn một đầu sách. Body: { titleId }. */
  @Post()
  create(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<CreateRequestResult> {
    const titleId = (body as { titleId?: unknown } | null)?.titleId;
    if (typeof titleId !== 'string' || !UUID.test(titleId)) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Thiếu hoặc sai mã đầu sách');
    }
    return this.requests.create(user, titleId);
  }

  /** Hạn mức BR-08 hiện tại (hiện dưới ô tìm kiếm). */
  @Get('quota')
  quota(@CurrentUser() user: AuthUser): Promise<RequestQuota> {
    return this.requests.quota(user.id);
  }
}
