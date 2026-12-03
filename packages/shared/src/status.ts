// Giá trị enum khớp đúng SRS §4 và enum trong apps/api/prisma/schema.prisma
// (được kiểm tra bởi apps/api/src/prisma/enum-parity.spec.ts).

export const UserRole = { SV: 'SV', NV: 'NV', AD: 'AD' } as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const CopyStatus = {
  SanSang: 'SanSang',
  DangGiu: 'DangGiu',
  DangMuon: 'DangMuon',
  ChoVeKe: 'ChoVeKe',
} as const;
export type CopyStatus = (typeof CopyStatus)[keyof typeof CopyStatus];

export const BorrowRequestStatus = {
  DangCho: 'DangCho',
  DuocGiu: 'DuocGiu',
  DaNhan: 'DaNhan',
  DaHuy: 'DaHuy',
  QuaHanNhan: 'QuaHanNhan',
} as const;
export type BorrowRequestStatus = (typeof BorrowRequestStatus)[keyof typeof BorrowRequestStatus];

export const LoanStatus = { DangMuon: 'DangMuon', DaTra: 'DaTra' } as const;
export type LoanStatus = (typeof LoanStatus)[keyof typeof LoanStatus];

/** Yêu cầu còn hoạt động (BR-09). */
export const ACTIVE_REQUEST_STATUSES: readonly BorrowRequestStatus[] = [
  BorrowRequestStatus.DangCho,
  BorrowRequestStatus.DuocGiu,
];

export const USER_ROLE_LABEL: Record<UserRole, string> = {
  SV: 'Sinh viên',
  NV: 'Nhân viên thư viện',
  AD: 'Quản trị viên',
};

export const COPY_STATUS_LABEL: Record<CopyStatus, string> = {
  SanSang: 'Sẵn sàng',
  DangGiu: 'Đang giữ',
  DangMuon: 'Đang mượn',
  ChoVeKe: 'Chờ về kệ',
};

export const BORROW_REQUEST_STATUS_LABEL: Record<BorrowRequestStatus, string> = {
  DangCho: 'Đang chờ',
  DuocGiu: 'Được giữ',
  DaNhan: 'Đã nhận',
  DaHuy: 'Đã hủy',
  QuaHanNhan: 'Quá hạn nhận',
};

export const LOAN_STATUS_LABEL: Record<LoanStatus, string> = {
  DangMuon: 'Đang mượn',
  DaTra: 'Đã trả',
};
