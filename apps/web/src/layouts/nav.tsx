import {
  AuditOutlined,
  BookOutlined,
  DeploymentUnitOutlined,
  HistoryOutlined,
  InboxOutlined,
  MessageOutlined,
  RollbackOutlined,
  SearchOutlined,
  SwapOutlined,
  UnorderedListOutlined,
} from '@ant-design/icons';
import type { ReactNode } from 'react';

export interface NavItem {
  /** Đường dẫn con, '' = trang chủ của cổng. */
  path: string;
  label: string;
  /** Nhãn ngắn trên thanh tab dưới đáy (< 640px); thiếu thì dùng label. */
  shortLabel?: string;
  icon: ReactNode;
  /** Mã user story trong SRS. */
  story: string;
  description: string;
}

/** Đường dẫn trang thông báo của SV – mở từ chuông ở thanh đầu, không còn là mục điều hướng. */
export const STUDENT_NOTIFICATIONS_PATH = 'notifications';

/** Cổng sinh viên – thanh điều hướng ngang (4 mục: GĐ1 + bản đồ kiến thức TM-03 và trợ lý TM-04). */
export const STUDENT_NAV: NavItem[] = [
  { path: '', label: 'Tìm học liệu', icon: <SearchOutlined />, story: 'SV-01, SV-02', description: 'Gõ một phần tên sách, có dấu hay không dấu đều được.' },
  { path: 'requests', label: 'Yêu cầu của tôi', shortLabel: 'Yêu cầu', icon: <UnorderedListOutlined />, story: 'SV-03, SV-05', description: 'Yêu cầu đang chờ, bản đang giữ cho bạn và sách đang mượn.' },
  { path: 'map', label: 'Bản đồ kiến thức', shortLabel: 'Bản đồ', icon: <DeploymentUnitOutlined />, story: 'TM-03', description: 'Lộ trình học dưới dạng đồ thị môn học.' },
  { path: 'chat', label: 'Hỏi trợ lý', shortLabel: 'Trợ lý', icon: <MessageOutlined />, story: 'TM-04', description: 'Gợi ý và tóm tắt học liệu của thư viện.' },
];

/** Cổng nhân viên – thanh bên trái (6 mục). */
export const STAFF_NAV: NavItem[] = [
  { path: '', label: 'Cần giữ bản', icon: <InboxOutlined />, story: 'NV-01', description: 'Xếp theo thứ tự hàng chờ. Quét hoặc gõ mã bản sao rồi bấm Giữ bản.' },
  { path: 'handover', label: 'Bàn giao', icon: <SwapOutlined />, story: 'NV-02', description: 'Quét mã nhận sách, thẻ sinh viên hoặc mã bản sao trên kệ giữ.' },
  { path: 'returns', label: 'Ghi nhận trả', icon: <RollbackOutlined />, story: 'NV-03', description: 'Quét mã bản sao.' },
  { path: 'reconcile', label: 'Đối chiếu', icon: <AuditOutlined />, story: 'NV-04', description: 'Lượt giữ vừa kết thúc, bản chờ về kệ và lượt mượn quá hạn trả.' },
  { path: 'history', label: 'Tra lịch sử', icon: <HistoryOutlined />, story: 'NV-05', description: 'Theo đầu sách, bản sao hoặc sinh viên.' },
  { path: 'catalog', label: 'Danh mục', icon: <BookOutlined />, story: 'NV-06', description: 'Thêm đầu sách và bản sao.' },
];

