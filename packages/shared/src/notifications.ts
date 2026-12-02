export const NotificationType = {
  HOLD_READY: 'HOLD_READY',
  HOLD_EXPIRED: 'HOLD_EXPIRED',
  HOLD_REMINDER: 'HOLD_REMINDER',
  LOAN_DUE_REMINDER: 'LOAN_DUE_REMINDER',
  GENERAL: 'GENERAL',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];

/** Đầu vào của NotificationsPort.notify() – xem apps/api/src/notifications. */
export interface NotifyInput {
  userId: string;
  type: NotificationType;
  title: string;
  body: string;
  payload?: Record<string, unknown>;
}
