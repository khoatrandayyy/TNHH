import { Global, Module } from '@nestjs/common';
import { LoggingNotificationsAdapter } from './logging-notifications.adapter';
import { NOTIFICATIONS_PORT } from './notifications.port';

@Global()
@Module({
  providers: [{ provide: NOTIFICATIONS_PORT, useClass: LoggingNotificationsAdapter }],
  exports: [NOTIFICATIONS_PORT],
})
export class NotificationsModule {}
