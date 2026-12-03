/** Loại câu hỏi chatbot hỗ trợ (TM-04). */
type ChatIntent = 'goi-y' | 'tom-tat';

/** Bỏ dấu tiếng Việt (gồm đ → d), chữ thường – khớp với name_search = lower(unaccent(name)) trong CSDL. */
export function foldVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

/** Cụm từ hỏi đáp không mang chủ đề – bỏ trước khi tìm học liệu. */
const STOP_PHRASES = ['goi y', 'tom tat', 'hoc lieu', 'tai lieu', 'cuon sach', 'mon hoc', 'giao trinh', 'the nao', 'nhu the nao', 'cho minh', 'cho em', 'cho toi'];
const STOP_WORDS = new Set([
  'sach', 'cuon', 'quyen', 'cho', 'toi', 'minh', 'em', 'ban', 've', 'nao', 'gi', 'la', 'cua', 'voi', 'mot', 'cac', 'nhung', 'hay',
  'giup', 'can', 'muon', 'doc', 'nen', 'khong', 'co', 'duoc', 'va', 'the', 'thi', 'nhe', 'a', 'oi', 'mon', 'xin', 'vui', 'long',
  'nay', 'do', 'kia', 'hoi', 've', 'dum', 'giup', 'ah', 'nha', 'ne',
]);

/** Từ khóa chủ đề của câu hỏi (đã bỏ dấu, chỉ [a-z0-9]) dùng cho Postgres FTS. */
export function questionTerms(message: string): string[] {
  let text = ` ${foldVietnamese(message).replace(/[^a-z0-9]+/g, ' ')} `;
  for (const phrase of STOP_PHRASES) text = text.split(` ${phrase} `).join(' ');
  const words = text.split(' ').filter((w) => w.length >= 2 && !STOP_WORDS.has(w));
  return [...new Set(words)].slice(0, 12);
}

export function detectIntent(message: string): ChatIntent {
  return /\btom tat\b|\btom luoc\b|\bnoi dung\b/.test(foldVietnamese(message)) ? 'tom-tat' : 'goi-y';
}

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * BR-18: không gửi PII ra AI. Che họ tên, mã SV, email của chính SV nếu SV lỡ gõ vào câu hỏi,
 * và mọi địa chỉ email khác.
 */
export function redactPii(message: string, user: { fullName: string; studentCode: string | null; email: string }): string {
  let text = message.replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, '[đã ẩn]');
  for (const secret of [user.email, user.studentCode, user.fullName]) {
    if (secret && secret.trim().length >= 2) text = text.replace(new RegExp(escapeRegExp(secret.trim()), 'gi'), '[đã ẩn]');
  }
  return text;
}
