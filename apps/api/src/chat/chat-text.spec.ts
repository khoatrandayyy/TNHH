import { foldVietnamese, questionTerms, redactPii, ruleIntent } from './chat-text';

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

  it('hides the student own name, code and any email (BR-18)', () => {
    const user = { fullName: 'Nguyễn Văn An', studentCode: 'SE180001', email: 'sv.a@dt06.test' };
    const out = redactPii('Tôi là nguyễn văn an (se180001), mail sv.a@dt06.test hoặc ban@gmail.com', user);
    expect(out).toBe('Tôi là [đã ẩn] ([đã ẩn]), mail [đã ẩn] hoặc [đã ẩn]');
  });
});

describe('ruleIntent', () => {
  it.each([
    ['Gợi ý sách kỳ tới', 0, { intent: 'next-term', index: null, query: null }],
    ['cho mình sách học kỳ sau với', 0, { intent: 'next-term', index: null, query: null }],
    ['Xem 3 môn tiếp', 3, { intent: 'more', index: null, query: null }],
    ['tóm tắt cuốn 2', 3, { intent: 'summary', index: 1, query: null }],
    ['Tóm tắt cuốn thứ ba giúp mình', 3, { intent: 'summary', index: 2, query: null }],
    ['tóm tắt đi', 3, { intent: 'summary', index: null, query: null }],
    ['tóm tắt cuốn này', 1, { intent: 'summary', index: 0, query: null }],
    ['chốt cuốn 1', 3, { intent: 'choose', index: 0, query: null }],
    ['mình đặt cuốn đầu tiên nhé', 3, { intent: 'choose', index: 0, query: null }],
    ['sách cho môn tiếng Nhật', 0, { intent: 'find', index: null, query: 'tiếng Nhật' }],
    ['Có sách cho môn cơ sở dữ liệu không?', 0, { intent: 'find', index: null, query: 'cơ sở dữ liệu' }],
    ['tìm giáo trình về môn Quản trị hàng không nhé', 0, { intent: 'find', index: null, query: 'Quản trị hàng không' }],
    ['học kì tới cần sách nào', 0, { intent: 'next-term', index: null, query: null }],
    ['chào bạn ơi', 0, { intent: 'greet', index: null, query: null }],
    ['xin chào', 0, { intent: 'greet', index: null, query: null }],
  ])('%s', (message, count, expected) => expect(ruleIntent(message, count)).toEqual(expected));

  it('ignores a book number beyond the shown books', () => expect(ruleIntent('tóm tắt cuốn 3', 2)).toEqual({ intent: 'summary', index: null, query: null }));
  it('leaves unclear messages to the AI', () => {
    expect(ruleIntent('cuốn nào dễ đọc hơn?', 3)).toBeNull();
    expect(ruleIntent('hôm nay thời tiết thế nào', 0)).toBeNull();
    expect(ruleIntent('mình muốn sách kỳ tới', 3)).toEqual({ intent: 'next-term', index: null, query: null });
  });
});
