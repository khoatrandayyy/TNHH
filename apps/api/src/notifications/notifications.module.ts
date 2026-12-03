import { Global, Module } from '@nestjs/common';
import { LoggingNotificationsAdapter } from './logging-notifications.adapter';
import { NOTIFICATIONS_PORT } from './notifications.port';
import { ReminderScheduler } from './reminder.scheduler';
import { ReminderService } from './reminder.service';

@Global()
@Module({
  providers: [
    { provide: NOTIFICATIONS_PORT, useClass: LoggingNotificationsAdapter },
    ReminderService,
    ReminderScheduler,
  ],
  exports: [NOTIFICATIONS_PORT, ReminderService],
})
export class NotificationsModule {}
