// Kiểu dùng chung cho Thư viện thông minh (GĐ2).

/** Tình trạng một môn trong lộ trình của SV (SRS §1.4). */
export type CourseProgressStatus = 'DaHoc' | 'DangHoc' | 'KyToi' | 'SauNay';

/** Vai trò của đầu sách với môn học (SRS §5). */
export type MaterialKind = 'GiaoTrinhChinh' | 'ThamKhao';

export interface NextTermItem {
  title: { id: string; code: string; name: string; author: string | null };
  kind: MaterialKind;
  /** true khi là học liệu của môn tiên quyết điểm dưới ngưỡng ("Nên ôn"). */
  isReview: boolean;
  /** VD "Môn kỳ tới: Giải tích 2". */
  reason: string;
  availableCopies: number;
  totalCopies: number;
  waitingCount: number;
  softCopyUrl: string | null;
}
export interface NextTermGroup {
  course: { id: string; code: string; name: string };
  items: NextTermItem[];
}
export interface NextTermRecommendations {
  /** SV có ít nhất một môn kỳ tới. */
  hasUpcoming: boolean;
  reviewThreshold: number;
  groups: NextTermGroup[];
}
