import { escapeLike, MAX_QUERY_LENGTH, normalizeQuery } from './search-query';

describe('normalizeQuery', () => {
  it('collapses whitespace and trims', () => expect(normalizeQuery('  giai   tich \n 1 ')).toBe('giai tich 1'));
  it('treats non-strings as empty', () => {
    expect(normalizeQuery(undefined)).toBe('');
    expect(normalizeQuery(['a'])).toBe('');
  });
  it('caps the length', () => expect(normalizeQuery('x'.repeat(500))).toHaveLength(MAX_QUERY_LENGTH));
});

describe('escapeLike', () => {
  it('escapes LIKE wildcards and the escape char', () => expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\'));
  it('leaves normal text alone', () => expect(escapeLike('Giải tích')).toBe('Giải tích'));
});
