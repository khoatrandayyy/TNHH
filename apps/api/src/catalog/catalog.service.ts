import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { TitleSearchItem, TitleSearchResult } from '@dt06/shared';
import { PrismaService } from '../prisma/prisma.service';
import { escapeLike, normalizeQuery } from './search-query';

const PAGE_SIZE = 20;

interface SearchRow {
  id: string;
  code: string;
  name: string;
  author: string | null;
  available: bigint;
  total: bigint;
  waiting: bigint;
  match_count: bigint;
}

@Injectable()
export class CatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * SV-01: tìm đầu sách theo một phần tên, không phân biệt hoa thường và dấu tiếng Việt.
   * `name_search` = lower(unaccent(name)) do trigger điền; LIKE '%…%' dùng index GIN pg_trgm (NFR-04).
   * Từ khóa rỗng → liệt kê theo tên.
   */
  async search(rawQuery: unknown): Promise<TitleSearchResult> {
    const query = normalizeQuery(rawQuery);
    const filter = query
      ? Prisma.sql`WHERE t.name_search LIKE '%' || lower(public.immutable_unaccent(${escapeLike(query)})) || '%' ESCAPE '\\'`
      : Prisma.empty;
    const rank = query
      ? Prisma.sql`similarity(t.name_search, lower(public.immutable_unaccent(${query})))`
      : Prisma.sql`0`;

    const rows = await this.prisma.$queryRaw<SearchRow[]>`
      WITH matched AS (
        SELECT t.id, t.code, t.name, t.author, ${rank} AS score, count(*) OVER () AS match_count
        FROM titles t
        ${filter}
        ORDER BY score DESC, t.name ASC
        LIMIT ${PAGE_SIZE}
      )
      SELECT m.id, m.code, m.name, m.author, m.match_count,
        (SELECT count(*) FROM copies c WHERE c.title_id = m.id AND c.status IN ('SanSang', 'ChoVeKe')) AS available,
        (SELECT count(*) FROM copies c WHERE c.title_id = m.id) AS total,
        (SELECT count(*) FROM borrow_requests r WHERE r.title_id = m.id AND r.status = 'DangCho') AS waiting
      FROM matched m
      ORDER BY m.score DESC, m.name ASC
    `;
    const items: TitleSearchItem[] = rows.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      author: r.author,
      availableCopies: Number(r.available),
      totalCopies: Number(r.total),
      waitingCount: Number(r.waiting),
    }));
    return { query, total: rows.length ? Number(rows[0].match_count) : 0, items };
  }
}
