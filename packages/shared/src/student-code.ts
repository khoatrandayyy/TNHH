/** Mã sinh viên = mã ngành trong khung chương trình + 6 chữ số, ví dụ SE180728, SS180002. */
export const STUDENT_CODE_DIGITS = 6;

export const normalizeStudentCode = (raw: unknown): string => (raw === null || raw === undefined ? '' : String(raw).trim().toUpperCase());

/** Lý do mã không hợp lệ với ngành của sinh viên; null nếu hợp lệ. Mã cần chuẩn hoá trước (normalizeStudentCode). */
export function studentCodeError(code: string, majorCode: string | null | undefined): string | null {
  if (!majorCode) return 'Sinh viên phải có ngành';
  const digits = code.startsWith(majorCode) ? code.slice(majorCode.length) : '';
  if (!new RegExp(`^\\d{${STUDENT_CODE_DIGITS}}$`).test(digits)) {
    return `Mã sinh viên phải là ${majorCode} + ${STUDENT_CODE_DIGITS} chữ số, ví dụ ${majorCode}180001`;
  }
  return null;
}
