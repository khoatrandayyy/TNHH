import { Controller, Get } from '@nestjs/common';
import { UserRole } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';

/** Endpoint mẫu chỉ dành cho NV – các module nghiệp vụ NV (#7…) khai báo @Roles('NV') tương tự. */
@Controller('staff')
@Roles(UserRole.NV)
export class StaffController {
  @Get('ping')
  ping(@CurrentUser() user: AuthUser) {
    return { ok: true, role: user.role, fullName: user.fullName };
  }
}
