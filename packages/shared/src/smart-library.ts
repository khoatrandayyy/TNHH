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

/**
 * TM-03 / BR-16: màu một nút môn trên bản đồ kiến thức.
 * Dat = đã học, điểm ≥ ngưỡng (xanh lá) · ChuaDat = đã học, điểm < ngưỡng hoặc trượt (đỏ) ·
 * KyToi = học kỳ tới (cam) · DangHoc = đang học (xanh dương) · ChuaHoc = chưa học (xám).
 */
export type CourseMapState = 'Dat' | 'ChuaDat' | 'KyToi' | 'DangHoc' | 'ChuaHoc';

export interface CourseNode {
  id: string;
  code: string;
  name: string;
  state: CourseMapState;
  /** Điểm tổng kết thang 10, chỉ có khi đã học. */
  score: number | null;
  /** Môn tiên quyết điểm dưới ngưỡng của một môn kỳ tới ("Nên ôn", BR-15). */
  isReview: boolean;
}

/** Cạnh có hướng: phải học `from` trước khi học `to`. */
export interface PrerequisiteEdge {
  from: string;
  to: string;
}

export interface MapMaterialItem {
  title: { id: string; code: string; name: string; author: string | null };
  kind: MaterialKind;
  availableCopies: number;
  totalCopies: number;
  waitingCount: number;
  softCopyUrl: string | null;
}

export interface KnowledgeMap {
  /** SV có ít nhất một dòng lộ trình / bảng điểm. */
  hasProgress: boolean;
  reviewThreshold: number;
  nodes: CourseNode[];
  edges: PrerequisiteEdge[];
  /** Học liệu theo id môn, giáo trình chính trước. */
  materialsByCourse: Record<string, MapMaterialItem[]>;
}
