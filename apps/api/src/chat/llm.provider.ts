/** Token tiêm LlmProvider (NFR-07): đổi nhà cung cấp AI bằng biến môi trường LLM_PROVIDER. */
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

/** Loại câu hỏi chatbot hỗ trợ (TM-04). */
export type ChatIntent = 'goi-y' | 'tom-tat';

/**
 * Một học liệu có thật trong CSDL gửi cho AI làm ngữ cảnh.
 * Chỉ thông tin danh mục – tuyệt đối không có dữ liệu cá nhân của SV (BR-18).
 */
export interface LlmMaterial {
  code: string;
  name: string;
  author: string | null;
  /** Tên các môn dùng học liệu này. */
  courses: string[];
}

export interface LlmContext {
  intent: ChatIntent;
  materials: LlmMaterial[];
  /** Câu trả lời bắt buộc khi câu hỏi ngoài phạm vi (BR-17). */
  outOfScopeAnswer: string;
}

/** Interface chung cho mọi nhà cung cấp AI (NFR-07). Lỗi / quá hạn thì throw. */
export interface LlmProvider {
  ask(prompt: string, context: LlmContext, signal?: AbortSignal): Promise<string>;
}

/** Lời dặn hệ thống dùng chung: chỉ nêu học liệu trong danh sách, ghi mã trong ngoặc vuông để trích dẫn. */
export function buildSystemInstruction(context: LlmContext): string {
  const task =
    context.intent === 'tom-tat'
      ? 'Tóm tắt ngắn gọn (3–5 câu) học liệu phù hợp nhất với câu hỏi.'
      : 'Gợi ý tối đa 5 học liệu phù hợp nhất với câu hỏi, mỗi học liệu một dòng kèm một câu lý do.';
  return [
    'Bạn là trợ lý của thư viện trường đại học, trả lời bằng tiếng Việt, ngắn gọn.',
    'Bạn chỉ hỗ trợ hai việc: gợi ý học liệu và tóm tắt học liệu của thư viện.',
    task,
    'Chỉ được nêu học liệu có trong danh sách dưới đây; không bịa thêm sách khác.',
    'Mỗi lần nêu một học liệu, ghi mã của nó trong ngoặc vuông, ví dụ [GT1].',
    `Nếu câu hỏi không phải gợi ý hoặc tóm tắt học liệu, chỉ trả lời đúng câu: "${context.outOfScopeAnswer}".`,
    '',
    'Danh sách học liệu của thư viện:',
    ...context.materials.map(
      (m) => `- [${m.code}] ${m.name}${m.author ? ` – ${m.author}` : ''}${m.courses.length ? ` (môn: ${m.courses.join(', ')})` : ''}`,
    ),
  ].join('\n');
}
