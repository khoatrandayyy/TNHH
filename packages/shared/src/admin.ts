import type { UserRole } from './status';

/** TK-01: câu trả lời duy nhất của "Quên mật khẩu", không lộ email nào có trong hệ thống. */
export const PASSWORD_LINK_SENT_MESSAGE = 'Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.';
/** TK-02: độ dài tối thiểu mật khẩu. */
export const PASSWORD_MIN_LENGTH = 8;
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type ManagedRole = 'SV' | 'NV';
export interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentCode: string | null;
  major: { code: string; name: string } | null;
  currentSemester: number | null;
  disabled: boolean;
  createdAt: string;
}
export interface AdminUserQuery { q?: string; role?: UserRole; major?: string; status?: 'active' | 'disabled'; page?: number }
export interface AdminUserList { items: AdminUserRow[]; total: number; page: number; pageSize: number }
export interface CreateUserInput { email: string; fullName: string; role: ManagedRole; studentCode?: string | null; majorCode?: string | null; currentSemester?: number | null }
export interface UpdateUserInput { fullName?: string; studentCode?: string | null; majorCode?: string | null; currentSemester?: number | null }
/** Kết quả tạo: `mailSent = false` khi tài khoản đã tạo nhưng gửi link lỗi (Admin bấm Gửi lại link). */
export interface CreateUserResult { user: AdminUserRow; mailSent: boolean }
export interface MajorOption { code: string; name: string }
export const ADMIN_PAGE_SIZE = 20;

export const USER_CSV_HEADER = ['email', 'ho_ten', 'vai_tro', 'ma_sv', 'nganh'] as const;
export const USER_CSV_HEADER_WITH_SEMESTER = [...USER_CSV_HEADER, 'ky_hien_tai'] as const;
export const USER_IMPORT_MAX_ROWS = 500;
export interface ImportRow { line: number; email: string; fullName: string; role: string; studentCode: string; majorCode: string; currentSemester: string; errors: string[] }
export interface ImportPreview { rows: ImportRow[]; valid: number; invalid: number; existing: number }
export type ImportOutcome = 'created' | 'skipped' | 'failed';
export interface ImportResultRow { line: number; email: string; outcome: ImportOutcome; mailSent: boolean; message?: string }
export interface ImportResult { rows: ImportResultRow[]; created: number; skipped: number; failed: number }
