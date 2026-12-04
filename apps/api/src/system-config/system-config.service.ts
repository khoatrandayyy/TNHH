import { Injectable } from '@nestjs/common';
import { DEFAULT_SYSTEM_CONFIG, type ConfigKey, type ConfigValue } from '@dt06/shared';
import { PrismaService } from '../prisma/prisma.service';

export type SystemConfig = Record<ConfigKey, ConfigValue>;

/**
 * Đọc tham số nghiệp vụ từ bảng system_configs (BR-05, BR-08, BR-13, NFR-06).
 * Khóa thiếu trong DB lấy giá trị mặc định ở @dt06/shared. Đọc mỗi lần gọi để nhóm
 * đổi cấu hình (VD bật chế độ demo) là có hiệu lực ngay, không cần khởi động lại.
 */
@Injectable()
export class SystemConfigService {
  constructor(private readonly prisma: PrismaService) {}

  async getAll(): Promise<SystemConfig> {
    const rows = await this.prisma.systemConfig.findMany();
    const config = Object.fromEntries(Object.entries(DEFAULT_SYSTEM_CONFIG).map(([key, entry]) => [key, entry.value])) as SystemConfig;
    for (const row of rows) {
      if (row.key in config && isConfigValue(row.value)) config[row.key as ConfigKey] = row.value;
    }
    return config;
  }

  /** Hạn giữ (phút): theo chế độ demo nếu bật (BR-05, NFR-06). */
  async holdDurationMinutes(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.demoMode === true ? c.demoHoldDurationMinutes : c.holdDurationMinutes);
  }

  /** Hạn mượn (phút): theo chế độ demo nếu bật (BR-05, NFR-06). */
  async loanDurationMinutes(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.demoMode === true ? c.demoLoanDurationMinutes : c.loanDurationMinutes);
  }

  /** Mốc nhắc trước hạn giữ (phút): theo chế độ demo nếu bật (BR-13, NFR-06). */
  async holdReminderBeforeMinutes(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.demoMode === true ? c.demoHoldReminderBeforeMinutes : c.holdReminderBeforeMinutes);
  }

  /** Mốc nhắc trước hạn trả (phút): theo chế độ demo nếu bật (BR-13, NFR-06). */
  async loanReminderBeforeMinutes(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.demoMode === true ? c.demoLoanReminderBeforeMinutes : c.loanReminderBeforeMinutes);
  }

  /** Chu kỳ nhắc lại sau hạn trả (phút): theo chế độ demo nếu bật (BR-20). */
  async overdueReminderIntervalMinutes(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.demoMode === true ? c.demoOverdueReminderIntervalMinutes : c.overdueReminderIntervalMinutes);
  }

  /** Ngưỡng số lần trả trễ và thời gian khóa gửi yêu cầu (BR-21). */
  async lateReturnBlock(config?: SystemConfig): Promise<{ threshold: number; blockMinutes: number }> {
    const c = config ?? (await this.getAll());
    return {
      threshold: num(c.lateReturnBlockThreshold),
      blockMinutes: num(c.demoMode === true ? c.demoLateReturnBlockMinutes : c.lateReturnBlockMinutes),
    };
  }

  /** Hạn mức BR-08. */
  async requestLimits(config?: SystemConfig): Promise<{ maxActiveHoldsAndLoans: number; maxWaitingRequests: number }> {
    const c = config ?? (await this.getAll());
    return { maxActiveHoldsAndLoans: num(c.maxActiveHoldsAndLoans), maxWaitingRequests: num(c.maxWaitingRequests) };
  }

  async pickupLocation(config?: SystemConfig): Promise<string> {
    const c = config ?? (await this.getAll());
    return String(c.pickupLocation);
  }

  /** Ngưỡng điểm môn tiên quyết cần ôn (BR-15). */
  async reviewScoreThreshold(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.reviewScoreThreshold);
  }

  /** Số câu hỏi chatbot tối đa mỗi SV mỗi ngày (BR-18). */
  async chatDailyQuestionLimit(config?: SystemConfig): Promise<number> {
    const c = config ?? (await this.getAll());
    return num(c.chatDailyQuestionLimit);
  }
}

function isConfigValue(value: unknown): value is ConfigValue {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

function num(value: ConfigValue): number {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`Tham số cấu hình không phải số: ${String(value)}`);
  return n;
}
