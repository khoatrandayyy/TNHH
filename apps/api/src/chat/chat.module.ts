import { Module } from '@nestjs/common';
import { LlmModule } from '../llm/llm.module';
import { RecommendationsModule } from '../recommendations/recommendations.module';
import { RequestsModule } from '../requests/requests.module';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';

@Module({
  imports: [LlmModule, RecommendationsModule, RequestsModule],
  controllers: [ChatController],
  providers: [ChatService],
})
export class ChatModule {}
