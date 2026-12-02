import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Gửi email qua SMTP (dev/demo: Mailpit, xem http://localhost:8025). */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'localhost',
    port: Number(process.env.SMTP_PORT || 1025),
    secure: false,
  });
  private readonly from = process.env.MAIL_FROM || 'Thư viện DT-06 <thu-vien@dt06.test>';

  async send(message: MailMessage): Promise<{ messageId: string }> {
    const info = await this.transporter.sendMail({ from: this.from, ...message });
    this.logger.log(`Đã gửi email "${message.subject}" tới ${message.to}`);
    return { messageId: info.messageId };
  }
}
