import { describe, expect, it } from 'vitest';
import type { AssistantBook, CreateRequestResult, NextTermPicks } from '@dt06/shared';
import { bookedTurn, chooseTurn, clearConversations, greeting, lastMoreOffset, nextTermTurn, pickBookTurn, STORAGE_PREFIX, stockLine, summaryTurn } from './script';

const book = (o: Partial<AssistantBook> = {}): AssistantBook => ({
  titleId: 't1', code: 'MINNA1', name: 'Minna no Nihongo 1', author: null, course: { code: 'JPD113', name: 'Tiếng Nhật 1' },
  isElective: false, availableCopies: 1, totalCopies: 2, waitingCount: 0, mine: null, ...o,
});
const picks = (o: Partial<NextTermPicks> = {}): NextTermPicks => ({
  source: 'curriculum', semester: 3, books: [book(), book({ titleId: 't2' }), book({ titleId: 't3' })], coursesWithoutBook: 2, nextOffset: 3, ...o,
});
const booked = (position: number | null, awaitingHold: boolean) =>
  ({ request: { position, awaitingHold }, quota: {} }) as unknown as CreateRequestResult;

describe('assistant script', () => {
  it('greets by first name with major and semester and offers the two paths', () => {
    const t = greeting('Phạm Trường Long', { major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2, dailyLimit: 20, remainingToday: 20 });
    expect(t.text).toBe('Chào Long 👋 Bạn đang học kỳ 2 ngành Kỹ thuật phần mềm. Mình giúp gì được cho bạn?');
    expect(t.replies.map((r) => r.label)).toEqual(['Gợi ý sách kỳ tới', 'Tìm sách theo môn']);
  });

  it('greets without semester when it is unknown', () => {
    expect(greeting('Lan', { major: null, currentSemester: null, dailyLimit: 20, remainingToday: 20 }).text).toBe('Chào Lan 👋 Mình là trợ lý học liệu. Mình giúp gì được cho bạn?');
  });

  it('lists three books, notes courses without textbook and offers more', () => {
    const t = nextTermTurn(picks());
    expect(t.text).toBe('Kỳ 3 mình đề xuất mỗi môn một giáo trình:');
    expect(t.note).toBe('2 môn thư viện chưa có giáo trình.');
    expect(t.replies.map((r) => r.label)).toEqual(['Xem 3 môn tiếp']);
    expect(t.books).toHaveLength(3);
    expect(t.curriculum).toBe(true);
  });

  it('asks for a course name when there is no next-term course', () => {
    const t = nextTermTurn(picks({ source: 'none', semester: null, books: [], coursesWithoutBook: 0, nextOffset: null }));
    expect(t.text).toBe('Mình chưa biết kỳ tới bạn học môn nào. Bạn gõ tên môn để mình tìm sách nhé.');
  });

  it('continues from the latest next-term list when the student types "xem thêm"', () => {
    expect(lastMoreOffset([])).toBe(0);
    expect(lastMoreOffset([nextTermTurn(picks())])).toBe(3);
    // Đã ở trang cuối thì quay lại từ đầu, không lấy nút của danh sách cũ.
    expect(lastMoreOffset([nextTermTurn(picks()), nextTermTurn(picks({ nextOffset: null }))])).toBe(0);
  });

  it.each([
    [book({ availableCopies: 0, waitingCount: 2 }), 'Cuốn này đã hết bản. Đặt bây giờ bạn sẽ vào hàng chờ ở vị trí 3.'],
    [book({ availableCopies: 1 }), 'Chỉ còn 1 bản thôi, bạn đặt sớm để giữ chỗ nhé!'],
    [book({ availableCopies: 2 }), 'Chỉ còn 2 bản thôi, bạn đặt sớm để giữ chỗ nhé!'],
    [book({ availableCopies: 5, totalCopies: 6 }), 'Còn 5/6 bản, bạn đặt lúc nào cũng được.'],
  ])('reads the stock', (b, line) => expect(stockLine(b)).toBe(line));

  it('offers booking only when the student has nothing on the book', () => {
    expect(chooseTurn(book()).replies).toEqual([]);
    expect(chooseTurn(book()).book?.titleId).toBe('t1');
    const waiting = chooseTurn(book({ mine: { status: 'DangCho', position: 2 } }));
    expect(waiting.text).toBe('Bạn đã đặt cuốn này rồi, đang ở vị trí 2 trong hàng chờ.');
    expect(waiting.book).toBeUndefined();
    expect(chooseTurn(book({ mine: { status: 'DangMuon', position: null } })).text).toBe('Bạn đang mượn cuốn này rồi.');
    expect(chooseTurn(book({ mine: { status: 'DuocGiu', position: null } })).book).toBeUndefined();
  });

  it('shows the saved summary with the AI label only when AI wrote it', () => {
    const withAi = summaryTurn({ ...book(), summary: 'Đoạn 1.\n\nĐoạn 2.', summaryAiDrafted: true });
    expect(withAi.text).toBe('Đoạn 1.\n\nĐoạn 2.');
    expect(withAi.note).toBe('Tóm tắt do AI tạo, thư viện chưa kiểm tra');
    expect(withAi.replies.map((r) => r.label)).toEqual(['Chốt cuốn này', 'Xem cuốn khác']);
    expect(summaryTurn({ ...book(), summary: 'Thư viện viết.', summaryAiDrafted: false }).note).toBeUndefined();
  });

  it('reports the queue position only when no copy is free for the new request', () => {
    expect(bookedTurn(booked(3, false)).text).toBe('Đã đặt! Bạn đang ở vị trí 3 trong hàng chờ, có bản là mình báo ngay. Bạn còn cần sách cho môn nào nữa không?');
    expect(bookedTurn(booked(1, true)).text).toBe('Đã gửi yêu cầu! Thư viện sẽ giữ bản và báo bạn khi đến nhận. Bạn còn cần sách cho môn nào nữa không?');
  });

  it('asks which book when the student did not say', () => {
    const t = pickBookTurn([book(), book({ titleId: 't2', name: 'CTDL' })], 'summary');
    expect(t.text).toBe('Bạn muốn xem tóm tắt cuốn nào?');
    expect(t.replies).toEqual([
      { label: '1. Minna no Nihongo 1', action: { type: 'summary', titleId: 't1' } },
      { label: '2. CTDL', action: { type: 'summary', titleId: 't2' } },
    ]);
  });

  it('forgets every saved conversation and nothing else', () => {
    sessionStorage.setItem(`${STORAGE_PREFIX}u1`, '{}');
    sessionStorage.setItem(`${STORAGE_PREFIX}u2`, '{}');
    sessionStorage.setItem('other', '1');
    clearConversations();
    expect(Object.keys(sessionStorage)).toEqual(['other']);
    sessionStorage.clear();
  });
});
