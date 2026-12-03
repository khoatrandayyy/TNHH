import {
  AuditOutlined,
  BellOutlined,
  BookOutlined,
  HistoryOutlined,
  InboxOutlined,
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
  icon: ReactNode;
  /** Mã user story trong SRS. */
  story: string;
  description: string;
}

/** Cổng sinh viên – thanh điều hướng ngang (3 mục). */
export const STUDENT_NAV: NavItem[] = [
  { path: '', label: 'Tìm học liệu', icon: <SearchOutlined />, story: 'SV-01, SV-02', description: 'Gõ một phần tên sách, có dấu hay không dấu đều được.' },
  { path: 'requests', label: 'Yêu cầu của tôi', icon: <UnorderedListOutlined />, story: 'SV-03, SV-05', description: 'Yêu cầu đang chờ, bản đang giữ cho bạn và sách đang mượn.' },
  { path: 'notifications', label: 'Thông báo', icon: <BellOutlined />, story: 'SV-04, SV-06', description: 'Báo đến lượt, nhắc hạn nhận và hạn trả.' },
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

