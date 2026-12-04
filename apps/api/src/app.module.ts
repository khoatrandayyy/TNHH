import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { CatalogModule } from './catalog/catalog.module';
import { ChatModule } from './chat/chat.module';
import { HealthController } from './health/health.controller';
import { HistoryModule } from './history/history.module';
import { HistoryLookupModule } from './history-lookup/history-lookup.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { HoldsModule } from './holds/holds.module';
import { LoansModule } from './loans/loans.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './notifications/notifications.module';
import { PrismaModule } from './prisma/prisma.module';
import { RequestsModule } from './requests/requests.module';
import { SystemConfigModule } from './system-config/system-config.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    PrismaModule,
    SystemConfigModule,
    MailModule,
    NotificationsModule,
    UsersModule,
    AuthModule,
    CatalogModule,
    RequestsModule,
    HoldsModule,
    LoansModule,
    HistoryModule,
    HistoryLookupModule,
    RecommendationsModule,
    ChatModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
