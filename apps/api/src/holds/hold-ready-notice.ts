import { APP_TIMEZONE, NotificationType, type NotifyInput } from '@dt06/shared';

export interface HeldInfo {
  requestId: string;
  userId: string;
  titleName: string;
  holdExpiresAt: Date;
  pickupCode: string;
}

/** SV-04: thông báo "đến lượt" (trong app + email), kèm mã nhận sách. Email chỉ ghi số mã. */
export function holdReadyNotice(h: HeldInfo, pickupLocation?: string): NotifyInput {
  const deadline = h.holdExpiresAt.toLocaleString('vi-VN', { timeZone: APP_TIMEZONE });
  const place = pickupLocation ? ` tại ${pickupLocation}` : '';
  return {
    userId: h.userId,
    type: NotificationType.HOLD_READY,
    title: `Đã có bản giữ cho “${h.titleName}”`,
    body: `Mã nhận sách: ${h.pickupCode}. Đến nhận${place} trước ${deadline} và đưa mã này cho thủ thư.`,
    payload: { requestId: h.requestId, holdExpiresAt: h.holdExpiresAt.toISOString(), pickupCode: h.pickupCode },
  };
}
