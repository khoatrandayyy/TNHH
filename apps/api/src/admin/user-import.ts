import { EMAIL_PATTERN, normalizeStudentCode, SEMESTER_MAX, SEMESTER_MIN, studentCodeError, USER_CSV_HEADER, USER_CSV_HEADER_WITH_SEMESTER, USER_IMPORT_MAX_ROWS, type ImportRow } from '@dt06/shared';
import { splitCsvLine } from '../common/csv';

export function parseUserCsv(text: string): ImportRow[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const header = splitCsvLine(lines[0] ?? '').join(',').toLowerCase();
  const columns = [USER_CSV_HEADER, USER_CSV_HEADER_WITH_SEMESTER].find((c) => header === c.join(','))?.length;
  if (!columns) throw new Error(`Dòng tiêu đề phải là ${USER_CSV_HEADER.join(',')} (có thể thêm ,ky_hien_tai)`);
  const rows: ImportRow[] = [];
  lines.forEach((line, i) => {
    if (i === 0 || !line.trim()) return;
    const cells = splitCsvLine(line);
    if (cells.length !== columns) throw new Error(`Dòng ${i + 1}: cần ${columns} cột, có ${cells.length}`);
    const [email, fullName, role, studentCode, majorCode, semester = ''] = cells;
    rows.push({ line: i + 1, email: email.toLowerCase(), fullName, role: role.toUpperCase(), studentCode: role.trim().toUpperCase() === 'SV' ? normalizeStudentCode(studentCode) : studentCode, majorCode, currentSemester: semester.trim(), errors: [] });
  });
  if (rows.length === 0) throw new Error('File không có dòng dữ liệu nào');
  if (rows.length > USER_IMPORT_MAX_ROWS) throw new Error(`Mỗi lần nhập tối đa ${USER_IMPORT_MAX_ROWS} dòng`);

  const firstEmail = new Map<string, number>();
  const firstCode = new Map<string, number>();
  for (const r of rows) {
    if (!EMAIL_PATTERN.test(r.email) || r.email.length > 200) r.errors.push('Email không hợp lệ');
    if (!r.fullName) r.errors.push('Thiếu họ tên');
    if (r.role !== 'SV' && r.role !== 'NV') r.errors.push('Vai trò chỉ được là SV hoặc NV');
    if (r.role === 'SV' && !r.studentCode) r.errors.push('Sinh viên phải có mã sinh viên');
    const codeError = r.role === 'SV' && r.studentCode ? studentCodeError(r.studentCode, r.majorCode) : null;
    if (codeError) r.errors.push(codeError);
    if (r.role === 'NV' && (r.studentCode || r.majorCode)) r.errors.push('Nhân viên không có mã sinh viên hay ngành');
    if (r.currentSemester) {
      const n = Number(r.currentSemester);
      if (!Number.isInteger(n) || n < SEMESTER_MIN || n > SEMESTER_MAX) r.errors.push(`Kỳ hiện tại phải từ ${SEMESTER_MIN} đến ${SEMESTER_MAX}`);
      else if (r.role !== 'SV') r.errors.push('Chỉ sinh viên mới có kỳ hiện tại');
    }
    const e = firstEmail.get(r.email);
    if (e !== undefined) r.errors.push(`Email trùng dòng ${e}`);
    else firstEmail.set(r.email, r.line);
    if (r.studentCode) {
      const c = firstCode.get(r.studentCode);
      if (c !== undefined) r.errors.push(`Mã sinh viên trùng dòng ${c}`);
      else firstCode.set(r.studentCode, r.line);
    }
  }
  return rows;
}
