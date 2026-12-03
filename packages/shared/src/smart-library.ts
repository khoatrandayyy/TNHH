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
  /** Kỳ học của môn trong lộ trình của SV (VD "2026-2"); null nếu môn không có trong lộ trình. Dùng để xếp cột. */
  term: string | null;
  /** Kỳ của môn trong khung chương trình ngành SV (0 = kỳ dự bị); null nếu SV chưa có ngành hoặc môn ngoài khung. */
  semester: number | null;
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
  /** Ngành của SV; null nếu chưa gán. */
  major: { code: string; name: string } | null;
  reviewThreshold: number;
  nodes: CourseNode[];
  edges: PrerequisiteEdge[];
  /** Học liệu theo id môn, giáo trình chính trước. */
  materialsByCourse: Record<string, MapMaterialItem[]>;
}

/** TM-04 / BR-17: câu trả lời mẫu khi câu hỏi ngoài phạm vi hoặc không có học liệu phù hợp. */
export const CHAT_OUT_OF_SCOPE_ANSWER = 'Mình chỉ hỗ trợ gợi ý và tóm tắt học liệu của thư viện';
/** TM-04 / BR-18: vượt số câu hỏi trong ngày. */
export const CHAT_LIMIT_MESSAGE = 'Bạn đã dùng hết lượt hỏi hôm nay';
/** Độ dài tối đa một câu hỏi (ký tự). */
export const CHAT_MAX_MESSAGE_LENGTH = 500;

export interface ChatCitation {
  titleId: string;
  code: string;
  name: string;
}
export interface ChatAnswer {
  answer: string;
  /** Học liệu có thật trong danh mục được nêu trong câu trả lời (BR-17). */
  citations: ChatCitation[];
  remainingToday: number;
}
export interface ChatQuota {
  remainingToday: number;
  dailyLimit: number;
}
