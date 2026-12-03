import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NOTIFICATIONS_PORT } from './notifications.port';
import { NotificationsRetryScheduler } from './notifications-retry.scheduler';
import { NotificationsService } from './notifications.service';
import { ReminderScheduler } from './reminder.scheduler';
import { ReminderService } from './reminder.service';

@Global()
@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    { provide: NOTIFICATIONS_PORT, useExisting: NotificationsService },
    NotificationsRetryScheduler,
    ReminderService,
    ReminderScheduler,
  ],
  exports: [NOTIFICATIONS_PORT, NotificationsService, ReminderService],
})
export class NotificationsModule {}
