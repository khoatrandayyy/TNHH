import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import {
  APP_TIMEZONE,
  CHAT_LIMIT_MESSAGE,
  ErrorCode,
  type ChatAnswer,
  type ChatQuota,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigService } from '../system-config/system-config.service';
import { LLM_PROVIDER, type LlmProvider } from '../llm/llm.provider';

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * TM-04: trợ lý học liệu. Hạn mức 20 câu/ngày/SV (BR-18).
 * Đang chuyển sang kịch bản trên dữ liệu thật: `ask` tạm trả 503 cho tới khi có các endpoint mới.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async quota(userId: string): Promise<ChatQuota> {
    const dailyLimit = await this.config.chatDailyQuestionLimit();
    const row = await this.prisma.chatDailyUsage.findUnique({
      where: { userId_day: { userId, day: new Date(`${vnDay()}T00:00:00Z`) } },
      select: { count: true },
    });
    return { dailyLimit, remainingToday: Math.max(0, dailyLimit - (row?.count ?? 0)) };
  }

  async ask(_user: AuthUser, _message: unknown): Promise<ChatAnswer> {
    throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHAT_AI_UNAVAILABLE, 'Trợ lý đang được nâng cấp');
  }

  /** Tăng bộ đếm nguyên tử; hết lượt thì từ chối 429 (BR-18). Trả số lượt còn lại sau câu này. */
  private async consume(userId: string, day: string): Promise<number> {
    const limit = await this.config.chatDailyQuestionLimit();
    const rows = await this.prisma.$queryRaw<{ count: number }[]>`
      INSERT INTO chat_daily_usage (user_id, day, count, updated_at)
      VALUES (${userId}::uuid, ${day}::date, 1, now())
      ON CONFLICT (user_id, day) DO UPDATE
        SET count = chat_daily_usage.count + 1, updated_at = now()
        WHERE chat_daily_usage.count < ${limit}
      RETURNING count`;
    if (rows.length === 0 || rows[0].count > limit) {
      throw new AppException(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.CHAT_DAILY_LIMIT, CHAT_LIMIT_MESSAGE);
    }
    return limit - rows[0].count;
  }

  private async refund(userId: string, day: string): Promise<void> {
    await this.prisma.$executeRaw`
      UPDATE chat_daily_usage SET count = count - 1, updated_at = now()
      WHERE user_id = ${userId}::uuid AND day = ${day}::date AND count > 0`;
  }
}
