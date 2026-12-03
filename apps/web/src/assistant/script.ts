import {
  AI_SUMMARY_LABEL, CHAT_OUT_OF_SCOPE_ANSWER,
  type AssistantBook, type AssistantBookDetail, type AssistantContext, type CreateRequestResult, type NextTermPicks,
} from '@dt06/shared';

/** Tiền tố khóa sessionStorage của hội thoại (mỗi SV một khóa). */
export const STORAGE_PREFIX = 'dt06.assistant.';

/** Xóa mọi hội thoại đã giữ trên tab này – gọi khi đăng xuất. */
export function clearConversations(): void {
  Object.keys(sessionStorage)
    .filter((k) => k.startsWith(STORAGE_PREFIX))
    .forEach((k) => sessionStorage.removeItem(k));
}

export type Action =
  | { type: 'next-term' } | { type: 'more'; offset: number } | { type: 'ask-find' }
  | { type: 'summary'; titleId: string } | { type: 'choose'; titleId: string } | { type: 'book'; titleId: string };
export interface Reply { label: string; action: Action }
export interface BotTurn {
  from: 'bot';
  text: string;
  books?: AssistantBook[];
  /** Danh sách đề xuất kỳ tới: mỗi cuốn là giáo trình chính của môn ghi kèm. */
  curriculum?: boolean;
  note?: string;
  replies: Reply[];
  /** Cuốn đang mời đặt (nút "Đặt ngay"). */
  book?: AssistantBook;
}
export interface UserTurn { from: 'me'; text: string }
export type Turn = BotTurn | UserTurn;

const FIND: Reply = { label: 'Tìm sách theo môn', action: { type: 'ask-find' } };
const START: Reply[] = [{ label: 'Gợi ý sách kỳ tới', action: { type: 'next-term' } }, FIND];
const bot = (text: string, extra: Partial<BotTurn> = {}): BotTurn => ({ from: 'bot', text, replies: [], ...extra });
const firstNameOf = (fullName: string) => fullName.trim().split(/\s+/).pop() ?? '';

export function greeting(fullName: string, ctx: AssistantContext): BotTurn {
  const who = ctx.major && ctx.currentSemester !== null
    ? `Bạn đang học kỳ ${ctx.currentSemester} ngành ${ctx.major.name}.`
    : 'Mình là trợ lý học liệu.';
  return bot(`Chào ${firstNameOf(fullName)} 👋 ${who} Mình giúp gì được cho bạn?`, { replies: START });
}

export function nextTermTurn(p: NextTermPicks): BotTurn {
  if (p.books.length === 0) {
    return p.source === 'none'
      ? bot('Mình chưa biết kỳ tới bạn học môn nào. Bạn gõ tên môn để mình tìm sách nhé.', { replies: [FIND] })
      : bot('Các môn kỳ tới thư viện chưa có giáo trình. Bạn thử tìm theo tên môn nhé.', { replies: [FIND] });
  }
  return bot(p.semester !== null ? `Kỳ ${p.semester} mình đề xuất mỗi môn một giáo trình:` : 'Kỳ tới mình đề xuất mỗi môn một giáo trình:', {
    books: p.books,
    curriculum: true,
    note: p.coursesWithoutBook > 0 ? `${p.coursesWithoutBook} môn thư viện chưa có giáo trình.` : undefined,
    replies: p.nextOffset !== null ? [{ label: 'Xem 3 môn tiếp', action: { type: 'more', offset: p.nextOffset } }] : [],
  });
}

/** "xem thêm" gõ tự do: đi tiếp từ danh sách kỳ tới gần nhất; hết trang hoặc chưa có thì từ đầu. */
export function lastMoreOffset(turns: Turn[]): number {
  for (let i = turns.length - 1; i >= 0; i--) {
    const t = turns[i]!;
    if (t.from !== 'bot' || !t.curriculum) continue;
    const more = t.replies.find((r) => r.action.type === 'more');
    return more?.action.type === 'more' ? more.action.offset : 0;
  }
  return 0;
}

export const askBackAfterList = (): BotTurn => bot('Bạn muốn xem tóm tắt cuốn nào không? Hay đã chốt được cuốn nào rồi?');

export function searchTurn(query: string, books: AssistantBook[]): BotTurn {
  return books.length
    ? bot(`Mình tìm được ${books.length} cuốn cho “${query}”:`, { books })
    : bot(`Mình chưa thấy sách nào cho “${query}”. Bạn thử gõ tên môn khác nhé.`, { replies: START });
}

export function summaryTurn(b: AssistantBookDetail): BotTurn {
  const replies: Reply[] = [
    { label: 'Chốt cuốn này', action: { type: 'choose', titleId: b.titleId } },
    { label: 'Xem cuốn khác', action: { type: 'next-term' } },
  ];
  if (!b.summary) return bot('Thư viện chưa có tóm tắt cuốn này.', { replies });
  return bot(b.summary, { note: b.summaryAiDrafted ? AI_SUMMARY_LABEL : undefined, replies });
}

/** Câu hỏi ngược sau tóm tắt; mang theo nút của lượt tóm tắt vì chỉ lượt cuối hiện nút. */
export const askBackAfterSummary = (summary: BotTurn): BotTurn => bot('Bạn chốt được cuốn này chưa?', { replies: summary.replies });

export function stockLine(b: AssistantBook): string {
  if (b.availableCopies === 0) return `Cuốn này đã hết bản. Đặt bây giờ bạn sẽ vào hàng chờ ở vị trí ${b.waitingCount + 1}.`;
  if (b.availableCopies <= 2) return `Chỉ còn ${b.availableCopies} bản thôi, bạn đặt sớm để giữ chỗ nhé!`;
  return `Còn ${b.availableCopies}/${b.totalCopies} bản, bạn đặt lúc nào cũng được.`;
}

/** Chốt sách: đọc số bản còn và mời đặt; đã chờ / được giữ / đang mượn thì chỉ nói rõ. */
export function chooseTurn(b: AssistantBook): BotTurn {
  if (b.mine?.status === 'DangMuon') return bot('Bạn đang mượn cuốn này rồi.', { replies: START });
  if (b.mine?.status === 'DuocGiu') return bot('Cuốn này đang được giữ cho bạn, nhớ đến quầy nhận nhé.', { replies: START });
  if (b.mine?.status === 'DangCho') return bot(`Bạn đã đặt cuốn này rồi, đang ở vị trí ${b.mine.position ?? '?'} trong hàng chờ.`, { replies: START });
  return bot(stockLine(b), { book: b });
}

/** Đã có bản rảnh cho lượt này (awaitingHold) thì không báo vị trí hàng chờ. */
export function bookedTurn(r: CreateRequestResult): BotTurn {
  const text = r.request.position && !r.request.awaitingHold
    ? `Đã đặt! Bạn đang ở vị trí ${r.request.position} trong hàng chờ, có bản là mình báo ngay.`
    : 'Đã gửi yêu cầu! Thư viện sẽ giữ bản và báo bạn khi đến nhận.';
  return bot(`${text} Bạn còn cần sách cho môn nào nữa không?`, { replies: START });
}

export function pickBookTurn(books: AssistantBook[], purpose: 'summary' | 'choose'): BotTurn {
  return bot(purpose === 'summary' ? 'Bạn muốn xem tóm tắt cuốn nào?' : 'Bạn chốt cuốn nào?', {
    replies: books.map((b, i) => ({ label: `${i + 1}. ${b.name}`, action: { type: purpose, titleId: b.titleId } })),
  });
}

export const outOfScopeTurn = (): BotTurn => bot(`${CHAT_OUT_OF_SCOPE_ANSWER}. Bạn muốn mình gợi ý sách kỳ tới không?`, { replies: START });
export const askFindTurn = (): BotTurn => bot('Bạn gõ tên môn hoặc tên sách nhé, ví dụ “tiếng Nhật”.');
export const errorTurn = (message: string): BotTurn => bot(message, { replies: START });
