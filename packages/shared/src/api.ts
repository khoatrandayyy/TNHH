// Kiểu dữ liệu trả về của REST API, dùng chung cho apps/api và apps/web.
import type { BorrowRequestStatus, CopyStatus, LoanStatus } from './status';

/** Yêu cầu đang hoạt động của chính SV với một đầu sách (gắn vào kết quả tìm kiếm). */
export interface MyTitleState {
  /** Yêu cầu Đang chờ / Được giữ hiện có (BR-09), nếu có. */
  request: { id: string; status: BorrowRequestStatus; position: number | null } | null;
  /** SV đang mượn một bản của đầu sách này (BR-09 chặn yêu cầu mới). */
  borrowing: boolean;
}

/** GET /catalog/titles – một đầu sách khớp từ khóa (SV-01). */
export interface TitleSearchItem {
  id: string;
  code: string;
  name: string;
  author: string | null;
  /** Bản có thể giữ ngay: Sẵn sàng + Chờ về kệ (BR-04). */
  availableCopies: number;
  totalCopies: number;
  /** Số yêu cầu Đang chờ của đầu sách. */
  waitingCount: number;
  /** Link bản mềm ngoài hệ thống (TM-01, BR-14). */
  softCopyUrl?: string | null;
  /** Chỉ có khi người gọi là SV. */
  mine?: MyTitleState;
}

export interface TitleSearchResult {
  query: string;
  total: number;
  items: TitleSearchItem[];
}

/** Hạn mức BR-08 của một SV tại thời điểm xem. */
export interface RequestQuota {
  /** Yêu cầu Được giữ + lượt Đang mượn. */
  activeHoldsAndLoans: number;
  maxActiveHoldsAndLoans: number;
  waiting: number;
  maxWaitingRequests: number;
}

/** Một yêu cầu mượn của SV (SV-02, SV-03). */
export interface MyRequest {
  id: string;
  status: BorrowRequestStatus;
  title: { id: string; code: string; name: string; author: string | null };
  requestedAt: string;
  /** Vị trí trong hàng chờ (BR-02), chỉ khi Đang chờ. */
  position: number | null;
  /**
   * Đang chờ nhưng đã có bản rảnh cho lượt này – thư viện chỉ còn việc chọn bản để giữ (BR-04).
   * Giao diện hiện "Đang chờ thư viện giữ bản" thay cho vị trí.
   */
  awaitingHold: boolean;
  /** Khi Được giữ / Đã nhận. */
  copyBarcode: string | null;
  holdExpiresAt: string | null;
  /** Mã nhận sách 4 số; chỉ khi Được giữ (NV-02). */
  pickupCode: string | null;
  closedAt: string | null;
}

/** POST /requests – kết quả gửi yêu cầu. */
export interface CreateRequestResult {
  request: MyRequest;
  quota: RequestQuota;
}

/** Một lượt mượn của SV (SV-03). */
export interface MyLoan {
  id: string;
  status: LoanStatus;
  title: { id: string; code: string; name: string };
  copyBarcode: string;
  borrowedAt: string;
  dueAt: string;
  returnedAt: string | null;
  isOverdue: boolean;
}

/** GET /requests/me – mọi yêu cầu và lượt mượn của SV (SV-03). */
export interface MyRequestsOverview {
  requests: MyRequest[];
  loans: MyLoan[];
  quota: RequestQuota;
  pickupLocation: string;
}

/** Sinh viên như nhân viên thấy ở các màn quầy (NV-01 → NV-04). */
export interface StaffStudentRef {
  id: string;
  fullName: string;
  studentCode: string | null;
}

/** Một bản sao còn rảnh (Sẵn sàng / Chờ về kệ) có thể chọn để giữ (BR-04). */
export interface HoldableCopy {
  id: string;
  barcode: string;
  status: CopyStatus;
}

/** GET /holds/pending – một việc "Cần giữ bản" (NV-01, BR-04). */
export interface PendingHoldItem {
  requestId: string;
  requestedAt: string;
  /** Vị trí của yêu cầu trong hàng chờ của đầu sách (BR-02). */
  position: number;
  student: StaffStudentRef;
  title: { id: string; code: string; name: string };
  /** Bản rảnh của đúng đầu sách này. */
  copies: HoldableCopy[];
}

/** POST /holds/assign – kết quả giữ bản (NV-01). */
export interface AssignHoldResult {
  requestId: string;
  copyBarcode: string;
  holdExpiresAt: string;
  student: StaffStudentRef;
  title: { id: string; code: string; name: string };
}

/** Một bản đang giữ cho SV, như quầy bàn giao thấy (NV-02). */
export interface HandoverHold {
  requestId: string;
  title: { id: string; code: string; name: string };
  copyBarcode: string;
  holdExpiresAt: string;
  /** Đã quá hạn giữ → không bàn giao được (BR-10). */
  expired: boolean;
}

/** GET /loans/holds-lookup?q= – tìm theo mã SV hoặc mã bản sao (NV-02). */
export interface HandoverLookup {
  /** Tra bằng gì. Mã nhận sách → `holds` chỉ gồm đúng lượt giữ của mã đó. */
  matchedBy: 'studentCode' | 'copyBarcode' | 'pickupCode';
  student: StaffStudentRef & { email: string };
  holds: HandoverHold[];
  /** Hạn trả nếu bàn giao ngay bây giờ (BR-05). */
  dueAtIfNow: string;
}

/** POST /loans/handover – kết quả bàn giao một cuốn (NV-02). */
export interface HandoverResult {
  loanId: string;
  requestId: string;
  copyBarcode: string;
  dueAt: string;
  student: StaffStudentRef;
  title: { id: string; code: string; name: string };
}

/** GET /loans/return-lookup?barcode= – xem trước khi ghi nhận trả (NV-03, BR-11). */
export interface ReturnPreview {
  loanId: string;
  copyBarcode: string;
  title: { id: string; code: string; name: string };
  student: StaffStudentRef;
  borrowedAt: string;
  dueAt: string;
  /** Trả bây giờ là trễ hạn. */
  overdue: boolean;
  /** Số ngày trễ (làm tròn lên), 0 nếu không trễ. */
  overdueDays: number;
}

/** POST /loans/return – kết quả ghi nhận trả (NV-03, BR-03). */
export interface ReturnResult {
  loanId: string;
  copyBarcode: string;
  title: { id: string; code: string; name: string };
  student: StaffStudentRef;
  returnedAt: string;
  isOverdue: boolean;
  overdueDays: number;
  /** Bản đi đâu: giữ cho người đầu hàng, hoặc về kệ (Sẵn sàng). */
  next: { kind: 'held'; requestId: string; student: StaffStudentRef; holdExpiresAt: string } | { kind: 'shelf' };
}

/** Bản đang Chờ về kệ – việc NV cần làm (NV-04). */
export interface ReshelveItem {
  copyId: string;
  barcode: string;
  title: { id: string; code: string; name: string };
  /** Lượt giữ vừa kết thúc khiến bản về kệ giữ (nếu tìm được). */
  lastEnded: { requestId: string; status: BorrowRequestStatus; student: StaffStudentRef; closedAt: string } | null;
}

/** Lượt giữ đã kết thúc (Quá hạn nhận / Đã hủy) trong khoảng thời gian, kèm việc hệ thống đã làm (NV-04). */
export interface EndedHoldItem {
  requestId: string;
  status: BorrowRequestStatus;
  student: StaffStudentRef;
  title: { id: string; code: string; name: string };
  copyBarcode: string;
  closedAt: string;
  /** "Đã chuyển cho [SV]" hoặc "Chờ về kệ" (BR-03). */
  outcome: { kind: 'held'; student: StaffStudentRef } | { kind: 'shelf' } | { kind: 'unknown' };
}

/** Lượt mượn quá hạn trả (NV-04). */
export interface OverdueLoanItem {
  loanId: string;
  copyBarcode: string;
  title: { id: string; code: string; name: string };
  student: StaffStudentRef;
  dueAt: string;
  overdueDays: number;
  /** Lần nhắc trả gần nhất sau hạn (tự động hoặc NV bấm), null nếu chưa nhắc (BR-20). */
  lastRemindedAt: string | null;
}

/** POST /history/loans/:id/remind – NV nhắc SV trả sách quá hạn (BR-20). */
export interface RemindOverdueResult {
  loanId: string;
  remindedAt: string;
}

/** GET /history/reconciliation?from=&to= (NV-04). */
export interface ReconciliationReport {
  from: string;
  to: string;
  /** Mọi bản đang Chờ về kệ (việc tồn, không lọc theo thời gian). */
  reshelve: ReshelveItem[];
  /** Lượt giữ kết thúc trong khoảng from → to. */
  endedHolds: EndedHoldItem[];
  /** Mọi lượt mượn đang quá hạn trả. */
  overdueLoans: OverdueLoanItem[];
}

/** POST /history/copies/:id/shelve – bản đã cất về kệ (NV-04). */
export interface ShelveResult {
  copyId: string;
  barcode: string;
  status: CopyStatus;
}

/** POST /catalog/titles – đầu sách vừa thêm (NV-06). */
export interface CreatedTitle {
  id: string;
  code: string;
  name: string;
  author: string | null;
}

/** PATCH /catalog/titles/:id/soft-copy – cập nhật link bản mềm (TM-01). */
export interface UpdateSoftCopyResult {
  id: string;
  code: string;
  name: string;
  softCopyUrl: string | null;
}

/** POST /catalog/titles/:id/copies – kết quả thêm bản sao (NV-06). */
export interface AddCopiesResult {
  title: { id: string; code: string; name: string };
  /** Mã các bản vừa thêm, đều ở Sẵn sàng. */
  barcodes: string[];
  /** Số yêu cầu Đang chờ của đầu sách nay đã vào "Cần giữ bản" (BR-04). */
  pendingHolds: number;
}
