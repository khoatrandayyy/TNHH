// Kiểu dùng chung cho Thư viện thông minh (GĐ2).

/** Tình trạng một môn trong lộ trình của SV (SRS §1.4). */
export type CourseProgressStatus = 'DaHoc' | 'DangHoc' | 'KyToi' | 'SauNay';

/** Vai trò của đầu sách với môn học (SRS §5). */
export type MaterialKind = 'GiaoTrinhChinh' | 'ThamKhao';
