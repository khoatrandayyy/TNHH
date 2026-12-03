import { Body, Controller, Post } from '@nestjs/common';
import { APP_TIMEZONE, UserRole } from '@dt06/shared';
import { Roles } from '../auth/auth.decorators';
import { MailService } from './mail.service';

/** Chỉ dùng ở môi trường dev/demo để kiểm tra Mailpit, và chỉ NV đã đăng nhập (không đăng ký khi NODE_ENV=production). */
@Roles(UserRole.NV)
@Controller('dev/mail')
export class DevMailController {
  constructor(private readonly mail: MailService) {}

  @Post('test')
  async sendTest(@Body() body: { to?: string } = {}) {
    const to = body?.to || 'sv.a@dt06.test';
    const now = new Date().toLocaleString('vi-VN', { timeZone: APP_TIMEZONE });
    const { messageId } = await this.mail.send({
      to,
      subject: '[DT-06] Email thử nghiệm',
      text: `Xin chào! Đây là email thử từ hệ thống mượn học liệu DT-06, gửi lúc ${now} (giờ Việt Nam).`,
      html: `<p>Xin chào!</p><p>Đây là email thử từ hệ thống mượn học liệu <b>DT-06</b>, gửi lúc <b>${now}</b> (giờ Việt Nam).</p>`,
    });
    return { messageId, to };
  }
}
