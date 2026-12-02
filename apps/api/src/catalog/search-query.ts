/** Độ dài tối đa từ khóa tìm kiếm (ký tự). */
export const MAX_QUERY_LENGTH = 100;

/** Gom khoảng trắng, cắt độ dài. */
export function normalizeQuery(raw: unknown): string {
  const text = typeof raw === 'string' ? raw : '';
  return text.replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY_LENGTH);
}

/** Thoát ký tự đặc biệt của LIKE (`\`, `%`, `_`) để người dùng gõ chúng như chữ thường. */
export function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (ch) => `\\${ch}`);
}
