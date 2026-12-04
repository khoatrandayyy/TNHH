import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/**
 * Cấu hình SMTP từ biến môi trường. Không có SMTP_USER thì gửi không đăng nhập (Mailpit);
 * có thì đăng nhập (VD Gmail + App Password). TLS ngay từ đầu khi SMTP_SECURE=true hoặc cổng 465.
 */
export function smtpOptions(env: NodeJS.ProcessEnv = process.env) {
  const port = Number(env.SMTP_PORT || 1025);
  const secure = env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465;
  const user = env.SMTP_USER?.trim();
  return { host: env.SMTP_HOST || 'localhost', port, secure, ...(user ? { auth: { user, pass: env.SMTP_PASS ?? '' } } : {}) };
}

/** Gửi email qua SMTP (dev/demo: Mailpit, xem http://localhost:8025; thật: điền SMTP_USER/SMTP_PASS). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter = nodemailer.createTransport(smtpOptions());
  private readonly from = process.env.MAIL_FROM || 'Thư viện DT-06 <thu-vien@dt06.test>';

  async send(message: MailMessage): Promise<{ messageId: string }> {
    const info = await this.transporter.sendMail({ from: this.from, ...message });
    this.logger.log(`Đã gửi email "${message.subject}" tới ${message.to}`);
    return { messageId: info.messageId };
  }
}
