import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { AUTH_ADMIN, type AuthAdminGateway } from './auth-admin.gateway';

export const CLOCK = Symbol('CLOCK');
const RESET_COOLDOWN_MS = 60_000;

@Injectable()
export class PasswordLinkService {
  private readonly logger = new Logger(PasswordLinkService.name);
  private readonly lastReset = new Map<string, number>();
  private readonly now: () => number;

  constructor(
    @Inject(AUTH_ADMIN) private readonly gateway: AuthAdminGateway,
    private readonly mail: MailService,
    private readonly prisma: PrismaService,
    @Optional() @Inject(CLOCK) now?: () => number,
  ) {
    this.now = now ?? Date.now;
  }

  /** AD-02, AD-03, AD-06: gửi link đặt mật khẩu. Không ghi link vào log. */
  async send(user: { email: string; fullName: string }): Promise<void> {
    const link = await this.gateway.recoveryLink(user.email);
    await this.mail.send({
      to: user.email,
      subject: 'Đặt mật khẩu tài khoản thư viện',
      text:
        `Chào ${user.fullName},\n\nBấm link sau để đặt mật khẩu tài khoản thư viện ĐT06:\n${link}\n\n` +
        'Link chỉ dùng được một lần và sẽ hết hạn. Hết hạn thì vào trang đăng nhập, chọn "Quên mật khẩu?" để nhận link mới.\n' +
        'Nếu bạn không yêu cầu, hãy bỏ qua email này.',
    });
  }

  /** TK-01: không bao giờ ném lỗi, để kết quả không lộ email nào có trong hệ thống. */
  async requestReset(rawEmail: string): Promise<void> {
    const email = rawEmail.trim().toLowerCase();
    const at = this.now();
    if (at - (this.lastReset.get(email) ?? -Infinity) < RESET_COOLDOWN_MS) return;
    this.lastReset.set(email, at);
    try {
      const user = await this.prisma.user.findUnique({ where: { email }, select: { email: true, fullName: true, disabledAt: true } });
      if (!user || user.disabledAt) return;
      await this.send(user);
    } catch (err) {
      this.logger.warn(`Không gửi được link đặt lại mật khẩu: ${(err as Error).message}`);
    }
  }
}
