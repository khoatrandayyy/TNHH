import { Module } from '@nestjs/common';
import { HoldExpiryScheduler } from './hold-expiry.scheduler';
import { HoldExpiryService } from './hold-expiry.service';

@Module({
  providers: [HoldExpiryService, HoldExpiryScheduler],
  exports: [HoldExpiryService],
})
export class HoldsModule {}
