import { ASSISTANT_INTENTS, type AssistantIntent } from '@dt06/shared';

/** Token tiêm LlmProvider (NFR-07): đổi nhà cung cấp AI bằng biến môi trường LLM_PROVIDER. */
export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export interface LlmClassification {
  intent: AssistantIntent;
  /** Số thứ tự (từ 1) của cuốn được nhắc trong danh sách đang hiện. */
  book: number | null;
  /** Từ khoá môn / chủ đề khi SV muốn tìm. */
  query: string | null;
}

/** Chỉ thông tin danh mục – không bao giờ có dữ liệu cá nhân của SV (BR-18). */
export interface LlmBook {
  name: string;
  author: string | null;
  /** Tên các môn dùng cuốn này. */
  courses: string[];
}

/** Interface chung cho mọi nhà cung cấp AI (NFR-07). Lỗi / quá hạn thì throw. */
export interface LlmProvider {
  /** Ý định của tin nhắn; `books` là tên các sách đang hiện (đánh số từ 1). */
  classify(message: string, books: string[], signal?: AbortSignal): Promise<LlmClassification>;
  /** Tóm tắt 2–3 đoạn, tối đa ~120 từ; được lưu lại và không viết lại. */
  draftSummary(book: LlmBook, signal?: AbortSignal): Promise<string>;
}

export const OUT_OF_SCOPE: LlmClassification = { intent: 'out-of-scope', book: null, query: null };

export function classifyInstruction(books: string[]): string {
  return [
    'Bạn phân loại tin nhắn sinh viên gửi trợ lý thư viện. Chỉ trả JSON {"intent","book","query"}, không giải thích.',
    'intent: next-term (muốn sách cho kỳ tới), more (xem thêm môn khác), find (tìm sách theo môn / chủ đề), summary (muốn tóm tắt một cuốn), choose (chốt hoặc đặt một cuốn), greet (chào hỏi), out-of-scope (mọi thứ khác).',
    'book: số thứ tự cuốn được nhắc trong danh sách dưới, hoặc null. query: từ khoá môn / chủ đề khi intent là find, hoặc null.',
    'Sách đang hiện:',
    ...(books.length ? books.map((b, i) => `${i + 1}. ${b}`) : ['(không có)']),
  ].join('\n');
}

export const SUMMARY_INSTRUCTION =
  'Bạn viết tóm tắt giới thiệu sách cho thư viện trường đại học, tiếng Việt, 2–3 đoạn ngắn, tổng dưới 120 từ. ' +
  'Chỉ nói nội dung chính và người học phù hợp; không bịa số trang, năm xuất bản hay tên chương. ' +
  'Nếu không biết cuốn sách, viết giới thiệu chung dựa trên tên sách và môn học, mở đầu bằng "Theo tên sách,".';

export function summaryPrompt(book: LlmBook): string {
  return `Sách: ${book.name}${book.author ? ` – ${book.author}` : ''}. Dùng cho môn: ${book.courses.join(', ') || 'không rõ'}.`;
}

/** Chuẩn hoá JSON của AI; mọi thứ lạ thành ngoài luồng (BR-17). */
export function parseClassification(text: string, bookCount: number): LlmClassification {
  let raw: { intent?: unknown; book?: unknown; query?: unknown } | null;
  try {
    raw = JSON.parse(text);
  } catch {
    return OUT_OF_SCOPE;
  }
  if (!raw || !ASSISTANT_INTENTS.includes(raw.intent as AssistantIntent)) return OUT_OF_SCOPE;
  const book = Number.isInteger(raw.book) && (raw.book as number) >= 1 && (raw.book as number) <= bookCount ? (raw.book as number) : null;
  const query = typeof raw.query === 'string' && raw.query.trim() ? raw.query.trim().slice(0, 100) : null;
  return { intent: raw.intent as AssistantIntent, book, query };
}
