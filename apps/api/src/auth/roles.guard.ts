import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode, type UserRole } from '@dt06/shared';
import { AppException } from '../common/app.exception';
import { ROLES_KEY } from './auth.decorators';
import type { RequestWithUser } from './auth.types';

/** Guard toàn cục, chạy sau SupabaseJwtGuard: kiểm tra @Roles(...). Không khai báo @Roles = mọi người đã đăng nhập. */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<UserRole[] | undefined>(ROLES_KEY, [context.getHandler(), context.getClass()]);
    if (!roles?.length) return true;
    const user = context.switchToHttp().getRequest<RequestWithUser>().user;
    if (user && roles.includes(user.role)) return true;
    throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.AUTH_FORBIDDEN_ROLE, 'Bạn không có quyền thực hiện thao tác này');
  }
}
