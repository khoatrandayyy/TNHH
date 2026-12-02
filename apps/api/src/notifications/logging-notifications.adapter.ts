import { Injectable, Logger } from '@nestjs/common';
import type { NotifyInput } from '@dt06/shared';
import type { NotificationsPort } from './notifications.port';

/** Bản tạm: chỉ ghi log. Được thay bằng bản thật ở issue #4. */
@Injectable()
export class LoggingNotificationsAdapter implements NotificationsPort {
  private readonly logger = new Logger('Notifications');

  async notify(input: NotifyInput): Promise<void> {
    this.logger.log(`[stub] ${input.type} → user ${input.userId}: ${input.title}`);
  }
}
