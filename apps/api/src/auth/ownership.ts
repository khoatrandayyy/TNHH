import { HttpStatus } from '@nestjs/common';
import { ErrorCode, UserRole } from '@dt06/shared';
import { AppException } from '../common/app.exception';
import type { AuthUser } from './auth.types';

/** NFR-02: SV chỉ truy cập dữ liệu của chính mình; NV truy cập được của mọi SV. */
export function assertSelfOrStaff(user: AuthUser, targetUserId: string): void {
  if (user.role === UserRole.NV || user.id === targetUserId) return;
  throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.AUTH_FORBIDDEN_OWNER, 'Bạn chỉ được xem dữ liệu của chính mình');
}
