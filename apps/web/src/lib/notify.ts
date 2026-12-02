import { App } from 'antd';
import type { ReactNode } from 'react';

interface NotifyArgs {
  title: ReactNode;
  description?: ReactNode;
  /** Tối đa một nút hành động, VD "Xem yêu cầu". */
  action?: ReactNode;
}

/** Thời gian hiện (giây) theo wireframe mục 6b; lỗi không tự tắt. */
const DURATION = { success: 4, info: 4, warning: 6, error: 0 } as const;

/**
 * Thông báo nổi sau thao tác, cùng một chỗ (góc dưới phải, cấu hình ở main.tsx).
 * Dòng 1 nói việc đã xảy ra ("Đã…", "Không … được"); dòng 2 là đối tượng hoặc lý do.
 */
export function useNotify() {
  const { notification } = App.useApp();
  const show = (type: keyof typeof DURATION) => (args: NotifyArgs) =>
    notification[type]({
      message: args.title,
      description: args.description,
      btn: args.action,
      duration: DURATION[type],
      role: type === 'error' ? 'alert' : 'status',
    });
  return { success: show('success'), info: show('info'), warning: show('warning'), error: show('error') };
}
