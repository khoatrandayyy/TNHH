import type { Request } from 'express';
import type { UserRole } from '@dt06/shared';

/** Người dùng đã xác thực – vai trò lấy từ bảng users, không lấy từ JWT. */
export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentCode: string | null;
  /** Tài khoản bị Admin khoá (AD-05); guard từ chối. */
  disabled?: boolean;
}

export interface RequestWithUser extends Request {
  user?: AuthUser;
}
