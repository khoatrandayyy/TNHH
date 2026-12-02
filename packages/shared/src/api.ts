// Kiểu dữ liệu trả về của REST API, dùng chung cho apps/api và apps/web.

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
}

export interface TitleSearchResult {
  query: string;
  total: number;
  items: TitleSearchItem[];
}
