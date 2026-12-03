import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { NotificationsService } from './notifications.service';

/** Tác vụ nền HT-02: thử gửi lại email thông báo bị lỗi mỗi 30 giây (tối đa 3 lần). */
@Injectable()
export class NotificationsRetryScheduler {
  private readonly logger = new Logger(NotificationsRetryScheduler.name);
  private running = false;

  constructor(private readonly notifications: NotificationsService) {}

  @Cron('*/30 * * * * *')
  async handleCron(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const recovered = await this.notifications.retryFailedEmails();
      if (recovered > 0) this.logger.log(`Đã gửi lại thành công ${recovered} email thông báo.`);
    } catch (err) {
      this.logger.error('Lỗi khi thử gửi lại email thông báo', err as Error);
    } finally {
      this.running = false;
    }
  }
}
