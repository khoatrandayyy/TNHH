import { buildSystemInstruction, type LlmContext, type LlmProvider } from './llm.provider';

/** Giới hạn thời gian gọi AI (NFR-08). */
export const LLM_TIMEOUT_MS = 10_000;

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string }[] } }[];
}

/**
 * Gemini bản miễn phí (NFR-09) qua REST. API key chỉ đọc ở backend (GEMINI_API_KEY), không bao giờ gửi xuống web.
 * Model đổi bằng GEMINI_MODEL.
 */
export class GeminiLlmProvider implements LlmProvider {
  constructor(
    private readonly apiKey: string | undefined,
    private readonly model: string = 'gemini-flash-lite-latest',
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async ask(prompt: string, context: LlmContext, signal?: AbortSignal): Promise<string> {
    if (!this.apiKey) throw new Error('Chưa cấu hình GEMINI_API_KEY');
    const timeout = AbortSignal.timeout(LLM_TIMEOUT_MS);
    const res = await this.fetchFn(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: buildSystemInstruction(context) }] },
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 800 },
        }),
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      },
    );
    if (!res.ok) throw new Error(`Gemini trả lỗi ${res.status}`);
    const data = (await res.json()) as GeminiResponse;
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    if (!text) throw new Error('Gemini không trả nội dung');
    return text;
  }
}
