import { SUMMARY_MAX_LENGTH } from '@dt06/shared';
import { GeminiLlmProvider } from './gemini-llm.provider';

const reply = (text: string) => ({ ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text }] } }] }) }) as Response;

describe('GeminiLlmProvider (NFR-07, NFR-09)', () => {
  it('classifies with a tiny JSON prompt listing only the shown books', async () => {
    const fetchFn = jest.fn().mockResolvedValue(reply('{"intent":"summary","book":2,"query":null}'));
    const llm = new GeminiLlmProvider('key', 'm', fetchFn);
    await expect(llm.classify('cho mình biết cuốn thứ hai nói gì', ['Minna 1', 'Hán ngữ 1'])).resolves.toEqual({ intent: 'summary', book: 2, query: null });
    const body = JSON.parse(fetchFn.mock.calls[0][1].body);
    expect(body.generationConfig).toMatchObject({ responseMimeType: 'application/json', maxOutputTokens: 60, temperature: 0 });
    expect(body.systemInstruction.parts[0].text).toContain('2. Hán ngữ 1');
  });

  it('sends the key only in a header and passes the abort signal on', async () => {
    const fetchFn = jest.fn().mockResolvedValue(reply('{"intent":"greet"}'));
    const signal = new AbortController().signal;
    await new GeminiLlmProvider('secret-key', 'gemini-test', fetchFn).classify('chào', [], signal);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
    expect(init.headers['x-goog-api-key']).toBe('secret-key');
    expect(init.body).not.toContain('secret-key');
    expect(init.signal).toBe(signal);
  });

  it('turns broken or unknown answers into out-of-scope and drops a book number out of range', async () => {
    const llm = (text: string) => new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue(reply(text)));
    await expect(llm('không phải json').classify('x', [])).resolves.toEqual({ intent: 'out-of-scope', book: null, query: null });
    await expect(llm('null').classify('x', [])).resolves.toEqual({ intent: 'out-of-scope', book: null, query: null });
    await expect(llm('{"intent":"hack","book":1}').classify('x', ['A'])).resolves.toEqual({ intent: 'out-of-scope', book: null, query: null });
    await expect(llm('{"intent":"choose","book":5}').classify('x', ['A'])).resolves.toEqual({ intent: 'choose', book: null, query: null });
  });

  it('trims the search keywords', async () => {
    const llm = new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue(reply('{"intent":"find","book":null,"query":"  tiếng Nhật  "}')));
    await expect(llm.classify('x', [])).resolves.toEqual({ intent: 'find', book: null, query: 'tiếng Nhật' });
  });

  it('drafts a summary from the title, author and courses only', async () => {
    const fetchFn = jest.fn().mockResolvedValue(reply('  Đoạn 1.\n\nĐoạn 2.  '));
    const llm = new GeminiLlmProvider('key', 'm', fetchFn);
    await expect(llm.draftSummary({ name: 'Minna 1', author: '3A', courses: ['Tiếng Nhật 1'] })).resolves.toBe('Đoạn 1.\n\nĐoạn 2.');
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).contents[0].parts[0].text).toBe('Sách: Minna 1 – 3A. Dùng cho môn: Tiếng Nhật 1.');
  });

  it('cuts a summary that is longer than the stored limit', async () => {
    const llm = new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue(reply('a'.repeat(SUMMARY_MAX_LENGTH + 10))));
    await expect(llm.draftSummary({ name: 'A', author: null, courses: [] })).resolves.toHaveLength(SUMMARY_MAX_LENGTH);
  });

  it('fails without an API key, on an HTTP error or on an empty answer', async () => {
    await expect(new GeminiLlmProvider(undefined).classify('x', [])).rejects.toThrow('GEMINI_API_KEY');
    const llm = new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue({ ok: false, status: 429 } as Response));
    await expect(llm.draftSummary({ name: 'A', author: null, courses: [] })).rejects.toThrow('429');
    const empty = new GeminiLlmProvider('key', 'm', jest.fn().mockResolvedValue({ ok: true, json: async () => ({ candidates: [] }) } as Response));
    await expect(empty.classify('x', [])).rejects.toThrow();
  });
});
