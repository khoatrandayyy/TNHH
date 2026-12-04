import { Module } from '@nestjs/common';
import { RequestsModule } from '../requests/requests.module';
import { HoldExpiryScheduler } from './hold-expiry.scheduler';
import { HoldExpiryService } from './hold-expiry.service';
import { HoldsController } from './holds.controller';
import { HoldsService } from './holds.service';

@Module({
  imports: [RequestsModule],
  controllers: [HoldsController],
  providers: [HoldsService, HoldExpiryService, HoldExpiryScheduler],
  exports: [HoldsService, HoldExpiryService],
})
export class HoldsModule {}
