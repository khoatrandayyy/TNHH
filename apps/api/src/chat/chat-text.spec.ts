import { detectIntent, foldVietnamese, questionTerms, redactPii } from './chat-text';

describe('chat text helpers (TM-04)', () => {
  it('folds Vietnamese accents like unaccent in Postgres', () => {
    expect(foldVietnamese('Đại số tuyến tính')).toBe('dai so tuyen tinh');
  });

  it('keeps only topic words of the question for FTS', () => {
    expect(questionTerms('Gợi ý cho mình sách về Giải tích nhé!')).toEqual(['giai', 'tich']);
    expect(questionTerms('Tóm tắt cuốn Cấu trúc dữ liệu và giải thuật')).toEqual(['cau', 'truc', 'du', 'lieu', 'giai', 'thuat']);
    expect(questionTerms('gợi ý sách cho mình')).toEqual([]);
    // Chỉ [a-z0-9] – an toàn khi ghép thành tsquery.
    expect(questionTerms("x' | ! & : * ( ) <-> y2k")).toEqual(['y2k']);
  });

  it('tells a summary request from a suggestion request', () => {
    expect(detectIntent('Tóm tắt giúp mình sách Học máy')).toBe('tom-tat');
    expect(detectIntent('Gợi ý sách học máy')).toBe('goi-y');
  });

  it('hides the student own name, code and any email (BR-18)', () => {
    const user = { fullName: 'Nguyễn Văn An', studentCode: 'SV001', email: 'sv.a@dt06.test' };
    const out = redactPii('Tôi là nguyễn văn an (sv001), mail sv.a@dt06.test hoặc ban@gmail.com', user);
    expect(out).toBe('Tôi là [đã ẩn] ([đã ẩn]), mail [đã ẩn] hoặc [đã ẩn]');
  });
});
