import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  APP_TIMEZONE,
  CHAT_LIMIT_MESSAGE,
  CHAT_MAX_MESSAGE_LENGTH,
  CHAT_OUT_OF_SCOPE_ANSWER,
  ErrorCode,
  type ChatAnswer,
  type ChatCitation,
  type ChatQuota,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { SystemConfigService } from '../system-config/system-config.service';
import { detectIntent, questionTerms, redactPii } from './chat-text';
import { LLM_PROVIDER, type LlmMaterial, type LlmProvider } from './llm.provider';

/** Số học liệu tối đa gửi cho AI (BR-17: 5–10). */
export const MAX_CONTEXT_MATERIALS = 8;

/**
 * NFR-08 tính theo thời gian SV phải chờ: cả câu hỏi (đọc CSDL + gọi AI) có 9 giây,
 * chừa khoảng 1 giây cho xác thực, hoàn lượt và đường mạng.
 */
export const REPLY_BUDGET_MS = 9_000;

interface MaterialRow {
  id: string;
  code: string;
  name: string;
  author: string | null;
  courses: string[] | null;
}

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/**
 * TM-04: chatbot gợi ý & tóm tắt học liệu.
 * Postgres FTS tìm trước học liệu có thật → chỉ gửi danh mục (không PII) cho LlmProvider (BR-17, BR-18);
 * 20 câu/ngày/SV; AI lỗi hoặc quá 10 giây → báo lỗi thân thiện, không làm sập API (NFR-08).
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

  async ask(user: AuthUser, rawMessage: unknown): Promise<ChatAnswer> {
    const message = typeof rawMessage === 'string' ? rawMessage.replace(/\s+/g, ' ').trim() : '';
    if (!message) throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Bạn chưa nhập câu hỏi');
    if (message.length > CHAT_MAX_MESSAGE_LENGTH) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, `Câu hỏi tối đa ${CHAT_MAX_MESSAGE_LENGTH} ký tự`);
    }

    const deadline = Date.now() + REPLY_BUDGET_MS;
    const day = vnDay();
    const remainingToday = await this.consume(user.id, day);
    const found = await this.searchMaterials(questionTerms(message));
    if (found.length === 0) return { answer: CHAT_OUT_OF_SCOPE_ANSWER, citations: [], remainingToday };

    const materials: LlmMaterial[] = found.map((m) => ({ code: m.code, name: m.name, author: m.author, courses: m.courses ?? [] }));
    let answer: string;
    try {
      answer = await this.askWithTimeout(
        redactPii(message, user),
        { intent: detectIntent(message), materials, outOfScopeAnswer: CHAT_OUT_OF_SCOPE_ANSWER },
        Math.max(0, deadline - Date.now()),
      );
    } catch (err) {
      this.logger.warn(`AI lỗi: ${err instanceof Error ? err.message : String(err)}`);
      await this.refund(user.id, day);
      throw new AppException(
        HttpStatus.SERVICE_UNAVAILABLE,
        ErrorCode.CHAT_AI_UNAVAILABLE,
        'Trợ lý đang bận, bạn thử lại sau ít phút. Lượt hỏi này không bị tính.',
      );
    }
    return { answer, citations: citationsIn(answer, found), remainingToday };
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

  /**
   * Postgres FTS trên tên sách (không dấu), tác giả và tên môn dùng sách; khớp bất kỳ từ khóa nào,
   * xếp theo mức khớp. Tối đa MAX_CONTEXT_MATERIALS đầu sách có thật.
   */
  private async searchMaterials(terms: string[]): Promise<MaterialRow[]> {
    if (terms.length === 0) return [];
    const tsQuery = terms.join(' | ');
    return this.prisma.$queryRaw<MaterialRow[]>`
      WITH docs AS (
        SELECT t.id, t.code, t.name, t.author,
          array_remove(array_agg(DISTINCT c.name), NULL) AS courses,
          to_tsvector('simple',
            t.name_search || ' ' ||
            lower(public.immutable_unaccent(coalesce(t.author, ''))) || ' ' ||
            lower(public.immutable_unaccent(coalesce(string_agg(DISTINCT c.name, ' '), '')))
          ) AS doc
        FROM titles t
        LEFT JOIN course_materials cm ON cm.title_id = t.id
        LEFT JOIN courses c ON c.id = cm.course_id
        GROUP BY t.id
      )
      SELECT id, code, name, author, courses
      FROM docs, to_tsquery('simple', ${tsQuery}) q
      WHERE doc @@ q
      ORDER BY ts_rank(doc, q) DESC, name ASC
      LIMIT ${Prisma.raw(String(MAX_CONTEXT_MATERIALS))}`;
  }

  private askWithTimeout(prompt: string, context: Parameters<LlmProvider['ask']>[1], timeoutMs: number): Promise<string> {
    const controller = new AbortController();
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new Error(`AI không kịp trả lời trong ${Math.round(timeoutMs / 1000)} giây`));
      }, timeoutMs);
    });
    return Promise.race([this.llm.ask(prompt, context, controller.signal), timeout]).finally(() => clearTimeout(timer));
  }
}

/** Học liệu được nêu trong câu trả lời: theo mã [CODE] hoặc tên đầy đủ (BR-17 – chỉ học liệu có thật). */
function citationsIn(answer: string, materials: MaterialRow[]): ChatCitation[] {
  if (answer.includes(CHAT_OUT_OF_SCOPE_ANSWER)) return [];
  const lower = answer.toLowerCase();
  return materials
    .filter((m) => lower.includes(`[${m.code.toLowerCase()}]`) || lower.includes(m.name.toLowerCase()))
    .map((m) => ({ titleId: m.id, code: m.code, name: m.name }));
}
