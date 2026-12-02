import { Module } from '@nestjs/common';
import { HealthController } from './health/health.controller';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [PrismaModule, MailModule, NotificationsModule],
  controllers: [HealthController],
})
export class AppModule {}
