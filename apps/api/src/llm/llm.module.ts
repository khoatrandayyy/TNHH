import { Module } from '@nestjs/common';
import { GeminiLlmProvider } from './gemini-llm.provider';
import { LLM_PROVIDER, type LlmProvider } from './llm.provider';

/** Chọn nhà cung cấp AI theo LLM_PROVIDER (NFR-07); hiện có `gemini` (mặc định, bản miễn phí – NFR-09). */
export function createLlmProvider(env: NodeJS.ProcessEnv = process.env): LlmProvider {
  const name = (env.LLM_PROVIDER || 'gemini').toLowerCase();
  if (name === 'gemini') return new GeminiLlmProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL || undefined);
  throw new Error(`LLM_PROVIDER không hỗ trợ: ${name}`);
}

@Module({
  providers: [{ provide: LLM_PROVIDER, useFactory: () => createLlmProvider() }],
  exports: [LLM_PROVIDER],
})
export class LlmModule {}
