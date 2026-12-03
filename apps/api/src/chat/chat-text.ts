import type { AssistantIntent } from '@dt06/shared';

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

export interface RuleIntent { intent: AssistantIntent; index: number | null; query: string | null }

const ORDINAL: Record<string, number> = { '1': 0, mot: 0, 'dau tien': 0, dau: 0, '2': 1, hai: 1, '3': 2, ba: 2 };

/** Lấy lại chữ có dấu SV đã gõ cho đoạn `folded` (đoạn từ của câu đã bỏ dấu `t`). */
function originalWords(message: string, t: string, folded: string): string {
  const words = message.normalize('NFC').split(/[^\p{L}\p{M}\p{N}]+/u).filter((w) => /[a-z0-9]/.test(foldVietnamese(w)));
  if (words.map(foldVietnamese).join(' ') !== t.trim()) return folded;
  const start = t.slice(0, t.lastIndexOf(` ${folded} `)).split(' ').filter(Boolean).length;
  return words.slice(start, start + folded.split(' ').length).join(' ');
}

/**
 * Nhận ý định bằng luật (0 token). null = không chắc, để AI phân loại.
 * index: thứ tự cuốn (0-based) trong các sách đang hiện, nếu câu có nói rõ.
 */
export function ruleIntent(message: string, candidateCount: number): RuleIntent | null {
  const t = ` ${foldVietnamese(message).replace(/[^a-z0-9]+/g, ' ').trim()} `;
  const ord = t.match(/ (?:cuon|quyen|sach|so) (?:thu )?(dau tien|dau|mot|hai|ba|1|2|3) /);
  let index = ord ? ORDINAL[ord[1]] : null;
  if (index === null && candidateCount === 1 && / (?:cuon|quyen|sach) (?:nay|do|kia) /.test(t)) index = 0;
  if (index !== null && index >= candidateCount) index = null;
  const result = (intent: AssistantIntent, query: string | null = null): RuleIntent => ({ intent, index: intent === 'summary' || intent === 'choose' ? index : null, query });

  if (/ (?:tom tat|tom luoc|noi dung|gioi thieu) /.test(t)) return result('summary');
  if (/ (?:chot|chon|dat|lay|muon) /.test(t) && (ord || / (?:cuon|quyen|sach) (?:nay|do|kia) /.test(t))) return result('choose');
  if (/ (?:xem them|mon khac|mon tiep|tiep theo|xem tiep) /.test(t)) return result('more');
  if (/ (?:ky|ki) (?:toi|sau|tiep|moi) /.test(t)) return result('next-term');
  const find = t.match(/ (?:sach|giao trinh|tai lieu) (?:cho |cua |ve |hoc )?mon (.+?) (?:(?:voi|nhe|nha|a|di) )*$/);
  if (find) {
    // "Có sách … không?": chữ "không" cuối câu hỏi không thuộc tên môn.
    const topic = /^ (?:ban )?co /.test(t) ? find[1].replace(/ khong$/, '') : find[1];
    return result('find', originalWords(message, t, topic));
  }
  if (/^ (?:xin chao|chao|hello|hi|alo)(?: ban| tro ly| ad)?(?: oi| a| nhe)? $/.test(t)) return result('greet');
  return null;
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
