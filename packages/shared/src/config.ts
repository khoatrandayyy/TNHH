export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';

/** Khóa trong bảng system_configs (BR-05, BR-08, BR-13, NFR-06). */
export const CONFIG_KEYS = {
  demoMode: 'demoMode',
  holdDurationMinutes: 'holdDurationMinutes',
  loanDurationMinutes: 'loanDurationMinutes',
  demoHoldDurationMinutes: 'demoHoldDurationMinutes',
  demoLoanDurationMinutes: 'demoLoanDurationMinutes',
  maxActiveHoldsAndLoans: 'maxActiveHoldsAndLoans',
  maxWaitingRequests: 'maxWaitingRequests',
  holdReminderBeforeMinutes: 'holdReminderBeforeMinutes',
  loanReminderBeforeMinutes: 'loanReminderBeforeMinutes',
  demoHoldReminderBeforeMinutes: 'demoHoldReminderBeforeMinutes',
  demoLoanReminderBeforeMinutes: 'demoLoanReminderBeforeMinutes',
  pickupLocation: 'pickupLocation',
  reviewScoreThreshold: 'reviewScoreThreshold',
  chatDailyQuestionLimit: 'chatDailyQuestionLimit',
  overdueReminderIntervalMinutes: 'overdueReminderIntervalMinutes',
  demoOverdueReminderIntervalMinutes: 'demoOverdueReminderIntervalMinutes',
  lateReturnBlockThreshold: 'lateReturnBlockThreshold',
  lateReturnBlockMinutes: 'lateReturnBlockMinutes',
  demoLateReturnBlockMinutes: 'demoLateReturnBlockMinutes',
} as const;
export type ConfigKey = (typeof CONFIG_KEYS)[keyof typeof CONFIG_KEYS];
export type ConfigValue = string | number | boolean;

export interface SystemConfigEntry {
  value: ConfigValue;
  description: string;
}

export const DEFAULT_SYSTEM_CONFIG: Record<ConfigKey, SystemConfigEntry> = {
  demoMode: { value: false, description: 'Chế độ demo: hạn giữ / hạn mượn / mốc nhắc tính theo phút (NFR-06)' },
  holdDurationMinutes: { value: 2 * 24 * 60, description: 'Hạn giữ mặc định: 2 ngày (BR-05)' },
  loanDurationMinutes: { value: 14 * 24 * 60, description: 'Hạn mượn mặc định: 14 ngày (BR-05)' },
  demoHoldDurationMinutes: { value: 5, description: 'Hạn giữ khi bật chế độ demo (phút)' },
  demoLoanDurationMinutes: { value: 10, description: 'Hạn mượn khi bật chế độ demo (phút)' },
  maxActiveHoldsAndLoans: { value: 3, description: 'Tối đa yêu cầu Được giữ + lượt Đang mượn mỗi SV (BR-08)' },
  maxWaitingRequests: { value: 5, description: 'Tối đa yêu cầu Đang chờ mỗi SV (BR-08)' },
  holdReminderBeforeMinutes: { value: 4 * 60, description: 'Nhắc trước hạn giữ: 4 giờ (BR-13)' },
  loanReminderBeforeMinutes: { value: 24 * 60, description: 'Nhắc trước hạn trả: 1 ngày (BR-13)' },
  demoHoldReminderBeforeMinutes: { value: 1, description: 'Nhắc trước hạn giữ khi demo (phút)' },
  demoLoanReminderBeforeMinutes: { value: 2, description: 'Nhắc trước hạn trả khi demo (phút)' },
  pickupLocation: { value: 'Quầy mượn trả – Tầng 1, Thư viện', description: 'Nơi nhận sách ghi trong thông báo (SV-04)' },
  reviewScoreThreshold: { value: 6.5, description: 'Môn tiên quyết điểm dưới ngưỡng này được gợi ý "Nên ôn" (BR-15, GĐ2)' },
  chatDailyQuestionLimit: { value: 20, description: 'Số câu hỏi chatbot tối đa mỗi SV mỗi ngày (BR-18, GĐ2)' },
  overdueReminderIntervalMinutes: { value: 24 * 60, description: 'Nhắc lại sau hạn trả: mỗi 1 ngày (BR-20)' },
  demoOverdueReminderIntervalMinutes: { value: 2, description: 'Nhắc lại sau hạn trả khi demo (phút)' },
  lateReturnBlockThreshold: { value: 3, description: 'Số lần trả trễ để bị khóa gửi yêu cầu (BR-21)' },
  lateReturnBlockMinutes: { value: 7 * 24 * 60, description: 'Thời gian khóa gửi yêu cầu sau lần trả trễ gần nhất: 7 ngày (BR-21)' },
  demoLateReturnBlockMinutes: { value: 10, description: 'Thời gian khóa gửi yêu cầu khi demo (phút)' },
};
