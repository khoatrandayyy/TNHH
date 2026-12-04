export const NotificationType = {
  HOLD_READY: 'HOLD_READY',
  HOLD_EXPIRED: 'HOLD_EXPIRED',
  HOLD_REMINDER: 'HOLD_REMINDER',
  LOAN_DUE_REMINDER: 'LOAN_DUE_REMINDER',
  LOAN_OVERDUE_REMINDER: 'LOAN_OVERDUE_REMINDER',
  GENERAL: 'GENERAL',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

export type EmailDeliveryStatus = 'PENDING' | 'SENT' | 'FAILED';

/** Đầu vào của NotificationsPort.notify() – xem apps/api/src/notifications. */
export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  payload?: Record<string, unknown>;
}

/** Một thông báo trong ứng dụng (SV-04, SV-06). */
export interface NotificationItem {
  id: string;
  type: string;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  readAt: string | null;
  emailStatus: EmailDeliveryStatus;
  createdAt: string;
}

/** GET /notifications */
export interface NotificationsOverview {
  items: NotificationItem[];
  unreadCount: number;
}
