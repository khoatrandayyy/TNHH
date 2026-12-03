import { Module } from '@nestjs/common';
import { HistoryLookupController } from './history-lookup.controller';
import { HistoryLookupService } from './history-lookup.service';

@Module({
  controllers: [HistoryLookupController],
  providers: [HistoryLookupService],
  exports: [HistoryLookupService],
})
export class HistoryLookupModule {}
