import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  APP_TIMEZONE, ASSISTANT_PAGE_SIZE, CHAT_LIMIT_MESSAGE, CHAT_MAX_MESSAGE_LENGTH, ErrorCode, SUMMARY_MAX_LENGTH,
  type AssistantBook, type AssistantBookDetail, type AssistantContext, type MyBookState, type NextTermPicks,
  type UnderstandInput, type UnderstandResult,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { LLM_PROVIDER, type LlmProvider } from '../llm/llm.provider';
import { withTimeout } from '../llm/with-timeout';
import { PrismaService } from '../prisma/prisma.service';
import { RecommendationsService } from '../recommendations/recommendations.service';
import { RequestsService } from '../requests/requests.service';
import { SystemConfigService } from '../system-config/system-config.service';
import { questionTerms, redactPii, ruleIntent } from './chat-text';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const bad = (message: string) => new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message);

/** Ngày hiện tại theo giờ Việt Nam, dạng YYYY-MM-DD. */
export function vnDay(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

interface Pick { titleId: string; course: { code: string; name: string } | null; isElective: boolean }

/**
 * TM-04: trợ lý học liệu. Kịch bản chạy trên dữ liệu thật (0 token); AI chỉ phân loại ý định
 * khi luật không hiểu, chỉ nhận tên sách (BR-17, BR-18). Chỉ lượt gọi AI mới trừ hạn mức 20 câu/ngày.
 */
@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: SystemConfigService,
    private readonly recommendations: RecommendationsService,
    private readonly requests: RequestsService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
  ) {}

  async context(userId: string): Promise<AssistantContext> {
    const [user, quota] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { currentSemester: true, major: { select: { code: true, name: true } } } }),
      this.quota(userId),
    ]);
    return { major: user?.major ?? null, currentSemester: user?.major ? (user.currentSemester ?? null) : null, ...quota };
  }

  /** Mỗi môn kỳ tới một giáo trình chính (cuốn đầu theo tên), mỗi lần 3 môn theo thứ tự khung. */
  async nextTermPicks(userId: string, offset: number): Promise<NextTermPicks> {
    const up = await this.recommendations.upcomingCourses(userId);
    const materials = await this.prisma.courseMaterial.findMany({
      where: { courseId: { in: up.courses.map((c) => c.id) }, kind: 'GiaoTrinhChinh' },
      select: { courseId: true, title: { select: { id: true, name: true } } },
    });
    const seen = new Set<string>();
    const picks: Pick[] = [];
    let coursesWithoutBook = 0;
    for (const c of up.courses) {
      const main = materials.filter((m) => m.courseId === c.id).sort((a, b) => a.title.name.localeCompare(b.title.name, 'vi'))[0];
      if (!main) coursesWithoutBook += 1;
      if (!main || seen.has(main.title.id)) continue;
      seen.add(main.title.id);
      picks.push({ titleId: main.title.id, course: { code: c.code, name: c.name }, isElective: c.isElective });
    }
    const start = Math.max(0, Math.floor(offset) || 0);
    const page = picks.slice(start, start + ASSISTANT_PAGE_SIZE);
    return {
      source: up.source,
      semester: up.semester,
      books: await this.toBooks(userId, page),
      coursesWithoutBook,
      nextOffset: start + ASSISTANT_PAGE_SIZE < picks.length ? start + ASSISTANT_PAGE_SIZE : null,
    };
  }

  async book(userId: string, titleId: string): Promise<AssistantBookDetail> {
    const title = await this.prisma.title.findUnique({
      where: { id: titleId },
      select: { summary: true, summaryAiDrafted: true, courseMaterials: { orderBy: [{ kind: 'asc' }, { course: { code: 'asc' } }], take: 1, select: { course: { select: { code: true, name: true } } } } },
    });
    if (!title) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.TITLE_NOT_FOUND, 'Không tìm thấy đầu sách');
    const [book] = await this.toBooks(userId, [{ titleId, course: title.courseMaterials[0]?.course ?? null, isElective: false }]);
    return { ...book, summary: title.summary, summaryAiDrafted: title.summary ? title.summaryAiDrafted : false };
  }

  /**
   * Tìm theo tên sách (không dấu), tác giả, tên / mã môn. Tối đa 3 cuốn, không gọi AI.
   * Có cuốn khớp đủ mọi từ thì chỉ trả các cuốn đó ("tiếng Trung" không kéo theo sách "tiếng Nhật"); không thì khớp từ nào cũng được.
   */
  async search(userId: string, raw: unknown): Promise<AssistantBook[]> {
    const terms = questionTerms(typeof raw === 'string' ? raw.slice(0, CHAT_MAX_MESSAGE_LENGTH) : '');
    if (terms.length === 0) return [];
    const rows = await this.prisma.$queryRaw<{ id: string; course_code: string | null; course_name: string | null }[]>`
      WITH docs AS (
        SELECT t.id,
          (array_agg(c.code ORDER BY cm.kind, c.code))[1] AS course_code,
          (array_agg(c.name ORDER BY cm.kind, c.code))[1] AS course_name,
          to_tsvector('simple',
            t.name_search || ' ' || lower(public.immutable_unaccent(coalesce(t.author, ''))) || ' ' ||
            lower(public.immutable_unaccent(coalesce(string_agg(DISTINCT c.name || ' ' || c.code, ' '), '')))
          ) AS doc
        FROM titles t
        LEFT JOIN course_materials cm ON cm.title_id = t.id
        LEFT JOIN courses c ON c.id = cm.course_id
        GROUP BY t.id
      ),
      hits AS (
        SELECT id, course_code, course_name,
          doc @@ to_tsquery('simple', ${terms.join(' & ')}) AS every_word,
          ts_rank(doc, q) AS rank
        FROM docs, to_tsquery('simple', ${terms.join(' | ')}) q
        WHERE doc @@ q
      )
      SELECT id, course_code, course_name FROM hits
      WHERE every_word OR NOT EXISTS (SELECT 1 FROM hits WHERE every_word)
      ORDER BY rank DESC, id
      LIMIT ${Prisma.raw(String(ASSISTANT_PAGE_SIZE))}`;
    return this.toBooks(userId, rows.map((r) => ({ titleId: r.id, course: r.course_code ? { code: r.course_code, name: r.course_name! } : null, isElective: false })));
  }

  async understand(user: AuthUser, input: UnderstandInput): Promise<UnderstandResult> {
    const message = typeof input?.message === 'string' ? input.message.replace(/\s+/g, ' ').trim() : '';
    if (!message) throw bad('Bạn chưa nhập tin nhắn');
    if (message.length > CHAT_MAX_MESSAGE_LENGTH) throw bad(`Tin nhắn tối đa ${CHAT_MAX_MESSAGE_LENGTH} ký tự`);
    const candidates = Array.isArray(input?.candidates) ? input.candidates : [];
    if (candidates.length > ASSISTANT_PAGE_SIZE || !candidates.every((c) => typeof c === 'string' && UUID.test(c))) throw bad('Danh sách sách không hợp lệ');

    const rule = ruleIntent(message, candidates.length);
    if (rule) {
      const { remainingToday } = await this.quota(user.id);
      return { intent: rule.intent, titleId: rule.index !== null ? candidates[rule.index] : null, query: rule.query, usedAi: false, remainingToday };
    }

    const titles = await this.prisma.title.findMany({ where: { id: { in: candidates } }, select: { id: true, name: true } });
    const names = candidates.map((id) => titles.find((t) => t.id === id)?.name ?? '');
    const day = vnDay();
    const remainingToday = await this.consume(user.id, day);
    try {
      const r = await withTimeout((signal) => this.llm.classify(redactPii(message, user), names, signal));
      return { intent: r.intent, titleId: r.book !== null ? (candidates[r.book - 1] ?? null) : null, query: r.query, usedAi: true, remainingToday };
    } catch (err) {
      this.logger.warn(`AI lỗi: ${err instanceof Error ? err.message : String(err)}`);
      await this.refund(user.id, day);
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHAT_AI_UNAVAILABLE, 'Trợ lý chưa hiểu ý bạn và AI đang bận. Bạn dùng các nút gợi ý nhé, lượt này không bị tính.');
    }
  }

  /**
   * Tóm tắt: có sẵn thì trả ngay (0 token). Chưa có thì AI viết một lần từ tên sách, tác giả, tên môn,
   * lưu lại và trừ 1 lượt của SV hỏi đầu tiên. Hai SV hỏi cùng lúc: chỉ bản đầu được lưu.
   */
  async summary(user: AuthUser, titleId: string): Promise<AssistantBookDetail> {
    const detail = await this.book(user.id, titleId);
    if (detail.summary) return detail;
    const title = await this.prisma.title.findUniqueOrThrow({
      where: { id: titleId },
      select: { name: true, author: true, courseMaterials: { select: { course: { select: { name: true } } } } },
    });
    const day = vnDay();
    await this.consume(user.id, day);
    let text: string;
    try {
      text = (await withTimeout((signal) =>
        this.llm.draftSummary({ name: title.name, author: title.author, courses: title.courseMaterials.map((m) => m.course.name) }, signal),
      )).trim();
      if (!text) throw new Error('AI trả tóm tắt rỗng');
    } catch (err) {
      this.logger.warn(`AI viết tóm tắt lỗi: ${err instanceof Error ? err.message : String(err)}`);
      await this.refund(user.id, day);
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.CHAT_AI_UNAVAILABLE, 'Chưa viết được tóm tắt cuốn này, bạn thử lại sau ít phút. Lượt này không bị tính.');
    }
    await this.prisma.title.updateMany({
      where: { id: titleId, summary: null },
      data: { summary: text.slice(0, SUMMARY_MAX_LENGTH), summaryAiDrafted: true, summaryUpdatedAt: new Date() },
    });
    return this.book(user.id, titleId);
  }

  private async toBooks(userId: string, picks: Pick[]): Promise<AssistantBook[]> {
    if (picks.length === 0) return [];
    const ids = picks.map((p) => p.titleId);
    const [titles, counts, states] = await Promise.all([
      this.prisma.title.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, name: true, author: true } }),
      this.recommendations.copyCounts(ids),
      this.requests.titleStates(userId, ids),
    ]);
    return picks.flatMap((p) => {
      const t = titles.find((x) => x.id === p.titleId);
      if (!t) return [];
      const c = counts.get(t.id);
      const s = states.get(t.id);
      const mine: MyBookState | null = s?.borrowing
        ? { status: 'DangMuon', position: null }
        : s?.request ? { status: s.request.status as MyBookState['status'], position: s.request.position ?? null } : null;
      return [{
        titleId: t.id, code: t.code, name: t.name, author: t.author, course: p.course, isElective: p.isElective,
        availableCopies: Number(c?.available ?? 0), totalCopies: Number(c?.total ?? 0), waitingCount: Number(c?.waiting ?? 0), mine,
      }];
    });
  }

  private async quota(userId: string): Promise<{ dailyLimit: number; remainingToday: number }> {
    const dailyLimit = await this.config.chatDailyQuestionLimit();
    const row = await this.prisma.chatDailyUsage.findUnique({
      where: { userId_day: { userId, day: new Date(`${vnDay()}T00:00:00Z`) } },
      select: { count: true },
    });
    return { dailyLimit, remainingToday: Math.max(0, dailyLimit - (row?.count ?? 0)) };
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
