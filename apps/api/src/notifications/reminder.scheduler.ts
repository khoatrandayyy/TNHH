import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ReminderService } from './reminder.service';

/** Tác vụ nền HT-03: quét nhắc hạn nhận & nhắc hạn trả mỗi 30 giây (BR-13). */
@Injectable()
export class ReminderScheduler {
  private readonly logger = new Logger(ReminderScheduler.name);
  private running = false;

  constructor(private readonly reminders: ReminderService) {}

  @Cron('*/30 * * * * *')
  async handleCron(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const res = await this.reminders.processDueReminders();
      const total = res.holdReminders + res.loanReminders;
      if (total > 0) {
        this.logger.log(`Đã gửi ${res.holdReminders} nhắc hạn giữ, ${res.loanReminders} nhắc hạn trả.`);
      }
    } catch (err) {
      this.logger.error('Lỗi khi chạy tác vụ nhắc hạn', err as Error);
    } finally {
      this.running = false;
    }
  }
}
