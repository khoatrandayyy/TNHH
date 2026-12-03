import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from './auth.decorators';
import type { AuthUser } from './auth.types';

@Controller('auth')
export class AuthController {
  /** Hồ sơ người đang đăng nhập (frontend dùng để điều hướng theo vai trò). */
  @Get('me')
  me(@CurrentUser() user: AuthUser): Omit<AuthUser, 'disabled'> {
    const { id, email, fullName, role, studentCode } = user;
    return { id, email, fullName, role, studentCode };
  }
}
