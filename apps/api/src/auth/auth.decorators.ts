import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { UserRole } from '@dt06/shared';
import type { AuthUser, RequestWithUser } from './auth.types';

export const IS_PUBLIC_KEY = 'auth:isPublic';
export const ROLES_KEY = 'auth:roles';

/** Bỏ qua xác thực (VD /health). */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

/** Chỉ cho các vai trò được liệt kê, VD @Roles('NV'). */
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

/** Người dùng hiện tại (đã nạp từ bảng users). */
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthUser => ctx.switchToHttp().getRequest<RequestWithUser>().user!,
);
