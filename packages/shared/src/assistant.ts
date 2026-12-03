/** Số sách (mỗi sách một môn) mỗi lần trợ lý đề xuất. */
export const ASSISTANT_PAGE_SIZE = 3;
export const SEMESTER_MIN = 0;
export const SEMESTER_MAX = 9;
export const SUMMARY_MAX_LENGTH = 1500;
export const AI_SUMMARY_LABEL = 'Tóm tắt do AI tạo, thư viện chưa kiểm tra';

export type AssistantIntent = 'next-term' | 'more' | 'find' | 'summary' | 'choose' | 'greet' | 'out-of-scope';
export const ASSISTANT_INTENTS: readonly AssistantIntent[] = ['next-term', 'more', 'find', 'summary', 'choose', 'greet', 'out-of-scope'];

export interface AssistantContext {
  major: { code: string; name: string } | null;
  currentSemester: number | null;
  dailyLimit: number;
  remainingToday: number;
}
/** Quan hệ hiện tại của SV với đầu sách. */
export interface MyBookState { status: 'DangCho' | 'DuocGiu' | 'DangMuon'; position: number | null }
export interface AssistantBook {
  titleId: string;
  code: string;
  name: string;
  author: string | null;
  /** Môn mà sách được đề xuất cho; null khi tìm tự do không gắn môn. */
  course: { code: string; name: string } | null;
  isElective: boolean;
  availableCopies: number;
  totalCopies: number;
  waitingCount: number;
  mine: MyBookState | null;
}
export interface AssistantBookDetail extends AssistantBook {
  summary: string | null;
  summaryAiDrafted: boolean;
}
export interface NextTermPicks {
  source: 'curriculum' | 'progress' | 'none';
  /** Kỳ tới trong khung (kỳ hiện tại + 1); null khi không dùng khung. */
  semester: number | null;
  books: AssistantBook[];
  /** Số môn kỳ tới chưa có giáo trình chính. */
  coursesWithoutBook: number;
  /** offset cho "Xem 3 môn tiếp"; null khi hết. */
  nextOffset: number | null;
}
export interface UnderstandInput { message: string; candidates: string[] }
export interface UnderstandResult {
  intent: AssistantIntent;
  titleId: string | null;
  query: string | null;
  usedAi: boolean;
  remainingToday: number;
}
