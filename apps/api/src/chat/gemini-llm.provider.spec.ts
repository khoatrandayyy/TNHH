import { GeminiLlmProvider } from './gemini-llm.provider';
import type { LlmContext } from './llm.provider';

const context: LlmContext = {
  intent: 'goi-y',
  outOfScopeAnswer: 'Mình chỉ hỗ trợ gợi ý và tóm tắt học liệu của thư viện',
  materials: [{ code: 'GT1', name: 'Giải tích 1', author: 'Tác giả', courses: ['Giải tích 1'] }],
};

const ok = (text: string) => ({ ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) });

describe('GeminiLlmProvider (NFR-07, NFR-09)', () => {
  it('sends the key only in a header and the catalogue as system instruction', async () => {
    const fetchFn = jest.fn().mockResolvedValue(ok(' Đọc [GT1]. '));
    const provider = new GeminiLlmProvider('secret-key', 'gemini-test', fetchFn as unknown as typeof fetch);
    await expect(provider.ask('giải tích', context)).resolves.toBe('Đọc [GT1].');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect(url).not.toContain('secret-key');
    expect(init.headers['x-goog-api-key']).toBe('secret-key');
    const body = JSON.parse(init.body);
    expect(body.contents[0].parts[0].text).toBe('giải tích');
    expect(body.systemInstruction.parts[0].text).toContain('[GT1] Giải tích 1 – Tác giả (môn: Giải tích 1)');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('fails clearly without an API key, on HTTP errors and on empty answers', async () => {
    await expect(new GeminiLlmProvider(undefined).ask('x', context)).rejects.toThrow('GEMINI_API_KEY');
    const http = jest.fn().mockResolvedValue({ ok: false, status: 429, json: async () => ({}) });
    await expect(new GeminiLlmProvider('k', 'm', http as unknown as typeof fetch).ask('x', context)).rejects.toThrow('429');
    const empty = jest.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ candidates: [] }) });
    await expect(new GeminiLlmProvider('k', 'm', empty as unknown as typeof fetch).ask('x', context)).rejects.toThrow();
  });
});
