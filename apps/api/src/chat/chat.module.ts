import { Module } from '@nestjs/common';
import { ChatController } from './chat.controller';
import { ChatService } from './chat.service';
import { GeminiLlmProvider } from './gemini-llm.provider';
import { LLM_PROVIDER, type LlmProvider } from './llm.provider';

/** Chọn nhà cung cấp AI theo LLM_PROVIDER (NFR-07); hiện có `gemini` (mặc định, bản miễn phí – NFR-09). */
export function createLlmProvider(env: NodeJS.ProcessEnv = process.env): LlmProvider {
  const name = (env.LLM_PROVIDER || 'gemini').toLowerCase();
  switch (name) {
    case 'gemini':
      return new GeminiLlmProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined);
    default:
      throw new Error(`LLM_PROVIDER không hỗ trợ: ${name}`);
  }
}

@Module({
  controllers: [ChatController],
  providers: [ChatService, { provide: LLM_PROVIDER, useFactory: () => createLlmProvider() }],
})
export class ChatModule {}
