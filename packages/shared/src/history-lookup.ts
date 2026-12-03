import type { CopyStatus } from './status';

export interface HistoryUserBrief {
  id: string;
  fullName: string;
  studentCode: string | null;
  email: string;
}

export interface HistoryCopyItem {
  id: string;
  barcode: string;
  status: CopyStatus;
  /** Người đang giữ (DuocGiu) hoặc đang mượn (DangMuon), nếu có. */
  holder: {
    user: HistoryUserBrief;
    kind: 'HOLD' | 'LOAN';
    until: string;
    isOverdue?: boolean;
  } | null;
}

export interface HistoryWaitlistItem {
  position: number;
  requestId: string;
  requestedAt: string;
  user: HistoryUserBrief;
  /** TM-05 / BR-19: SV đang học môn liên quan tới đầu sách trong kỳ hiện tại (chỉ tham khảo). */
  isStudyingRelatedCourse?: boolean;
}

/** GET /history-lookup/titles/:id (NV-05 theo đầu sách). */
export interface TitleHistoryDetail {
  title: { id: string; code: string; name: string; author: string | null };
  copies: HistoryCopyItem[];
  waitlist: HistoryWaitlistItem[];
}

export type TimelineLookupMode = 'copy' | 'student';

export interface TimelineEventItem {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  actorType: 'USER' | 'SYSTEM';
  actorName: string;
  actorRole: string | null;
  summary: string;
  createdAt: string;
}

/** GET /history-lookup/timeline?mode=copy|student&q=... (NV-05 dòng thời gian BR-12). */
export interface HistoryTimelineResult {
  mode: TimelineLookupMode;
  subjectLabel: string;
  subjectSub: string | null;
  events: TimelineEventItem[];
}
