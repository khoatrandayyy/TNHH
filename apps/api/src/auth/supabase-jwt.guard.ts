import { CanActivate, ExecutionContext, HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode } from '@dt06/shared';
import { AppException } from '../common/app.exception';
import { UsersService } from '../users/users.service';
import { IS_PUBLIC_KEY } from './auth.decorators';
import type { RequestWithUser } from './auth.types';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier';

export const unauthorized = () =>
  new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.AUTH_UNAUTHORIZED, 'Bạn cần đăng nhập để tiếp tục');

/** Guard toàn cục: mọi API cần token Supabase hợp lệ, trừ route gắn @Public(). */
@Injectable()
export class SupabaseJwtGuard implements CanActivate {
  private readonly logger = new Logger(SupabaseJwtGuard.name);

  constructor(
    private readonly reflector: Reflector,
    @Inject(SupabaseJwtVerifier) private readonly verifier: SupabaseJwtVerifier,
    private readonly users: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<RequestWithUser>();
    const [scheme, token] = (req.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw unauthorized();

    let sub: string;
    try {
      ({ sub } = await this.verifier.verify(token));
    } catch (err) {
      this.logger.debug(`Token bị từ chối: ${(err as Error).message}`);
      throw unauthorized();
    }

    const user = await this.users.findAuthUser(sub);
    if (!user) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.AUTH_PROFILE_NOT_FOUND,
        'Tài khoản chưa có hồ sơ trong hệ thống, vui lòng liên hệ thư viện',
      );
    }
    if (user.disabled) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.AUTH_ACCOUNT_DISABLED, 'Tài khoản đã bị khoá, vui lòng liên hệ thư viện');
    }
    req.user = user;
    return true;
  }
}
