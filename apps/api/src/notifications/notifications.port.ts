import type { NotifyInput } from '@dt06/shared';

/**
 * Cổng gửi thông báo (in-app + email). Code nghiệp vụ (#5–#11) chỉ gọi qua cổng này:
 *
 *   constructor(@Inject(NOTIFICATIONS_PORT) private readonly notifications: NotificationsPort) {}
 *   await this.notifications.notify({ userId, type: NotificationType.HOLD_READY, title, body, payload });
 *
 * Issue #4 thay LoggingNotificationsAdapter bằng bản thật (Supabase Realtime + Mailpit)
 * trong notifications.module.ts mà không phải sửa code nghiệp vụ.
 */
export const NOTIFICATIONS_PORT = Symbol('NOTIFICATIONS_PORT');

export interface NotificationsPort {
  notify(input: NotifyInput): Promise<void>;
}
