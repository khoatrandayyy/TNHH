import { SUMMARY_MAX_LENGTH } from '@dt06/shared';
import { classifyInstruction, parseClassification, SUMMARY_INSTRUCTION, summaryPrompt, type LlmBook, type LlmClassification, type LlmProvider } from './llm.provider';

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

interface GenerateOptions {
  system: string;
  user: string;
  maxOutputTokens: number;
  temperature: number;
  json?: boolean;
}

/**
 * Gemini bản miễn phí (NFR-09) qua REST. API key chỉ đọc ở backend (GEMINI_API_KEY), không bao giờ gửi xuống web.
 * Model đổi bằng GEMINI_MODEL. Giới hạn thời gian do nơi gọi đặt (withTimeout).
 */
export class GeminiLlmProvider implements LlmProvider {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly model: string = 'gemini-3.5-flash-lite',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async classify(message: string, books: string[], signal?: AbortSignal): Promise<LlmClassification> {
    const text = await this.generate({ system: classifyInstruction(books), user: message, maxOutputTokens: 60, temperature: 0, json: true }, signal);
    return parseClassification(text, books.length);
  }

  async draftSummary(book: LlmBook, signal?: AbortSignal): Promise<string> {
    const text = await this.generate({ system: SUMMARY_INSTRUCTION, user: summaryPrompt(book), maxOutputTokens: 400, temperature: 0.3 }, signal);
    return text.slice(0, SUMMARY_MAX_LENGTH);
  }

  private async generate(o: GenerateOptions, signal?: AbortSignal): Promise<string> {
    if (!this.apiKey) throw new Error('Chưa cấu hình GEMINI_API_KEY');
    const res = await this.fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: o.system }] },
          contents: [{ role: 'user', parts: [{ text: o.user }] }],
          generationConfig: { temperature: o.temperature, maxOutputTokens: o.maxOutputTokens, ...(o.json && { responseMimeType: 'application/json' }) },
        }),
        signal,
      },
    );
    if (!res.ok) throw new Error(`Gemini trả lỗi ${res.status}`);
    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    if (!text) throw new Error('Gemini không trả nội dung');
    return text;
  }
}
