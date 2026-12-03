import { CHAT_LIMIT_MESSAGE, CHAT_OUT_OF_SCOPE_ANSWER } from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import type { PrismaService } from '../prisma/prisma.service';
import type { SystemConfigService } from '../system-config/system-config.service';
import { ChatService, MAX_CONTEXT_MATERIALS } from './chat.service';
import type { LlmContext, LlmProvider } from './llm.provider';

const user: AuthUser = { id: '11111111-1111-4111-8111-111111111111', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn An', role: 'SV', studentCode: 'SV001' };

const row = (i: number) => ({ id: `id-${i}`, code: `GT${i}`, name: `Giải tích ${i}`, author: 'Tác giả', courses: [`Giải tích ${i}`] });

function setup(opts: { used?: number; limit?: number; found?: ReturnType<typeof row>[]; llm?: LlmProvider['ask'] } = {}) {
  const limit = opts.limit ?? 20;
  let used = opts.used ?? 0;
  const sql = (q: TemplateStringsArray | { strings?: string[] }) => (Array.isArray(q) ? q.join('?') : ((q as { strings?: string[] }).strings ?? []).join('?'));
  const prisma = {
    $queryRaw: jest.fn(async (q: TemplateStringsArray) => {
      const text = sql(q);
      if (text.includes('INSERT INTO chat_daily_usage')) {
        if (used >= limit) return [];
        used += 1;
        return [{ count: used }];
      }
      return opts.found ?? [row(1), row(2)];
    }),
    $executeRaw: jest.fn(async () => {
      used -= 1;
      return 1;
    }),
    chatDailyUsage: { findUnique: jest.fn(async () => (used ? { count: used } : null)) },
  };
  const config = { chatDailyQuestionLimit: jest.fn(async () => limit) };
  const ask = jest.fn<Promise<string>, [string, LlmContext, AbortSignal?]>(opts.llm ?? (async () => 'Bạn nên đọc [GT1] Giải tích 1.'));
  const service = new ChatService(prisma as unknown as PrismaService, config as unknown as SystemConfigService, { ask });
  return { service, prisma, ask, used: () => used };
}

describe('ChatService (TM-04)', () => {
  it('answers with citations of real materials and the remaining questions', async () => {
    const { service, ask } = setup();
    const res = await service.ask(user, 'Gợi ý sách giải tích');
    expect(res).toEqual({
      answer: 'Bạn nên đọc [GT1] Giải tích 1.',
      citations: [{ titleId: 'id-1', code: 'GT1', name: 'Giải tích 1' }],
      remainingToday: 19,
    });
    const [, context] = ask.mock.calls[0];
    expect(context.intent).toBe('goi-y');
    expect(context.materials.map((m) => m.code)).toEqual(['GT1', 'GT2']);
  });

  it('sends at most MAX_CONTEXT_MATERIALS (5–10) materials and asks FTS for that many', async () => {
    expect(MAX_CONTEXT_MATERIALS).toBeGreaterThanOrEqual(5);
    expect(MAX_CONTEXT_MATERIALS).toBeLessThanOrEqual(10);
    const { service, prisma } = setup();
    await service.ask(user, 'giải tích');
    const searchCall = prisma.$queryRaw.mock.calls.find(([q]) => !(q as unknown as string[]).join('').includes('INSERT'))!;
    expect((searchCall[0] as unknown as string[]).join('')).toContain('LIMIT');
  });

  it('never sends the student name, code, email or grades to the AI (BR-18)', async () => {
    const { service, ask } = setup();
    await service.ask(user, 'Mình là Nguyễn Văn An, mã SV001, email sv.a@dt06.test – tóm tắt Giải tích 1');
    const payload = JSON.stringify(ask.mock.calls[0].slice(0, 2));
    expect(payload).not.toContain('Nguyễn Văn An');
    expect(payload).not.toContain('SV001');
    expect(payload).not.toContain('sv.a@dt06.test');
    expect(payload).not.toMatch(/"(score|fullName|studentCode|email)"/);
    expect(ask.mock.calls[0][1].intent).toBe('tom-tat');
  });

  it('returns the BR-17 template without calling the AI when no material matches', async () => {
    const { service, ask } = setup({ found: [] });
    const res = await service.ask(user, 'Thời tiết hôm nay thế nào?');
    expect(res).toEqual({ answer: CHAT_OUT_OF_SCOPE_ANSWER, citations: [], remainingToday: 19 });
    expect(ask).not.toHaveBeenCalled();
  });

  it('gives no citations when the AI says the question is out of scope', async () => {
    const { service } = setup({ llm: async () => CHAT_OUT_OF_SCOPE_ANSWER });
    const res = await service.ask(user, 'Giải tích có khó không, kể chuyện cười đi');
    expect(res.citations).toEqual([]);
  });

  it('refuses the 21st question of the day with 429 (BR-18)', async () => {
    const { service, ask } = setup({ used: 20 });
    await expect(service.ask(user, 'giải tích')).rejects.toMatchObject({ status: 429, code: 'CHAT_DAILY_LIMIT', message: CHAT_LIMIT_MESSAGE });
    expect(ask).not.toHaveBeenCalled();
  });

  it('turns an AI error into a friendly 503 and does not count the question (NFR-08)', async () => {
    const { service, used } = setup({
      llm: async () => {
        throw new Error('quota exceeded');
      },
    });
    await expect(service.ask(user, 'giải tích')).rejects.toMatchObject({ status: 503, code: 'CHAT_AI_UNAVAILABLE' });
    expect(used()).toBe(0);
  });

  it('gives up inside the 9 second reply budget when the AI hangs (NFR-08)', async () => {
    jest.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      const { service } = setup({
        llm: (_p, _c, s) => {
          signal = s;
          return new Promise<string>(() => undefined);
        },
      });
      const pending = service.ask(user, 'giải tích');
      const assertion = expect(pending).rejects.toMatchObject({ status: 503 });
      await jest.advanceTimersByTimeAsync(9_000);
      await assertion;
      expect(signal?.aborted).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('rejects an empty or too long question', async () => {
    const { service } = setup();
    await expect(service.ask(user, '   ')).rejects.toMatchObject({ status: 400 });
    await expect(service.ask(user, 'a'.repeat(501))).rejects.toMatchObject({ status: 400 });
    await expect(service.ask(user, undefined)).rejects.toMatchObject({ status: 400 });
  });

  it('reports the remaining questions of today', async () => {
    const { service } = setup({ used: 3 });
    await expect(service.quota(user.id)).resolves.toEqual({ dailyLimit: 20, remainingToday: 17 });
  });
});
