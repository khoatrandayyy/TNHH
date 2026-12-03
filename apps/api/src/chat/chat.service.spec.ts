import type { AuthUser } from '../auth/auth.types';
import type { LlmProvider } from '../llm/llm.provider';
import type { PrismaService } from '../prisma/prisma.service';
import type { SystemConfigService } from '../system-config/system-config.service';
import { ChatService } from './chat.service';

const user: AuthUser = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn An', role: 'SV', studentCode: 'SV001' };

function setup(used = 0) {
  const prisma = { chatDailyUsage: { findUnique: jest.fn(async () => (used ? { count: used } : null)) } };
  const config = { chatDailyQuestionLimit: jest.fn(async () => 20) };
  return new ChatService(prisma as unknown as PrismaService, config as unknown as SystemConfigService, {} as LlmProvider);
}

describe('ChatService (TM-04)', () => {
  it('answers 503 while the assistant is being upgraded', async () => {
    await expect(setup().ask(user, 'giải tích')).rejects.toMatchObject({ status: 503, code: 'CHAT_AI_UNAVAILABLE' });
  });

  it('reports the remaining questions of today', async () => {
    await expect(setup(3).quota(user.id)).resolves.toEqual({ dailyLimit: 20, remainingToday: 17 });
  });
});
