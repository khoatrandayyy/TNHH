import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { HoldExpiryService } from './hold-expiry.service';

/** Tác vụ nền HT-01: kiểm tra hết hạn giữ mỗi 30 giây (BR-06, cong-nghe.md §1). */
@Injectable()
export class HoldExpiryScheduler {
  private readonly logger = new Logger(HoldExpiryScheduler.name);
  private running = false;

  constructor(private readonly holdExpiry: HoldExpiryService) {}

  @Cron('*/30 * * * * *')
  async handleCron(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const count = await this.holdExpiry.processExpiredHolds();
      if (count > 0) this.logger.log(`Đã tự động hết hạn ${count} lượt giữ bản.`);
    } catch (err) {
      this.logger.error('Lỗi khi chạy tác vụ hết hạn giữ', err as Error);
    } finally {
      this.running = false;
    }
  }
}
