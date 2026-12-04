import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { EMAIL_PATTERN, ErrorCode, PASSWORD_LINK_SENT_MESSAGE } from '@dt06/shared';
import { Public } from '../auth/auth.decorators';
import { AppException } from '../common/app.exception';
import { PasswordLinkService } from './password-link.service';

@Controller('auth')
export class PasswordLinkController {
  constructor(private readonly links: PasswordLinkService) {}

  /** TK-01: POST /auth/password-link { email } – công khai, luôn trả cùng một câu. */
  @Public()
  @Post('password-link')
  @HttpCode(HttpStatus.OK)
  async request(@Body() body: { email?: unknown }) {
    const email = typeof body?.email === 'string' ? body.email.trim() : '';
    if (!EMAIL_PATTERN.test(email) || email.length > 200) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Email không hợp lệ');
    }
    // Không chờ gửi mail: thời gian trả lời không được khác nhau giữa email có và không có tài khoản.
    void this.links.requestReset(email);
    return { message: PASSWORD_LINK_SENT_MESSAGE };
  }
}
