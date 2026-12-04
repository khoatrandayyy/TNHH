import { HttpStatus, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import {
  copyBarcodeSeq,
  ErrorCode,
  formatCopyBarcode,
  type AddCopiesResult,
  type CreatedTitle,
  type TitleSearchItem,
  type TitleSearchResult,
  type UpdateSoftCopyResult,
} from '@dt06/shared';
import type { AuthUser } from '../auth/auth.types';
import { writeAudit } from '../audit/audit';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { TX_OPTIONS } from '../requests/requests.service';
import { escapeLike, normalizeQuery } from './search-query';

const PAGE_SIZE = 20;
/** Số bản tối đa thêm một lần (NV-06). */
export const MAX_COPIES_PER_ADD = 50;

export interface NewTitleInput {
  code: string;
  name: string;
  author: string | null;
}

/** Thêm bản sao: tự sinh `count` mã kế tiếp, hoặc đúng một mã `barcode` do NV nhập. */
export type AddCopiesInput = { count: number } | { barcode: string };

interface SearchRow {
  id: string;
  code: string;
  name: string;
  author: string | null;
  soft_copy_url: string | null;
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
        SELECT t.id, t.code, t.name, t.author, t.soft_copy_url, ${rank} AS score, count(*) OVER () AS match_count
        FROM titles t
        ${filter}
        ORDER BY score DESC, t.name ASC
        LIMIT ${PAGE_SIZE}
      )
      SELECT m.id, m.code, m.name, m.author, m.soft_copy_url, m.match_count,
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
      softCopyUrl: r.soft_copy_url,
    }));
    return { query, total: rows.length ? Number(rows[0].match_count) : 0, items };
  }

  /** NV-06: thêm đầu sách (mã duy nhất, tên, tác giả). Không có sửa / xóa trong MVP. */
  async createTitle(input: NewTitleInput): Promise<CreatedTitle> {
    try {
      return await this.prisma.title.create({
        data: { code: input.code, name: input.name, author: input.author },
        select: { id: true, code: true, name: true, author: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new AppException(HttpStatus.CONFLICT, ErrorCode.TITLE_CODE_DUPLICATE, `Mã đầu sách ${input.code} đã có`);
      }
      throw err;
    }
  }

  /** TM-01 (BR-14): NV gắn hoặc xóa link bản mềm cho đầu sách. */
  async updateSoftCopy(titleId: string, softCopyUrl: string | null): Promise<UpdateSoftCopyResult> {
    try {
      return await this.prisma.title.update({
        where: { id: titleId },
        data: { softCopyUrl },
        select: { id: true, code: true, name: true, softCopyUrl: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2025') {
        throw titleNotFound();
      }
      throw err;
    }
  }

  /** NV-06: các mã sẽ tạo nếu thêm `count` bản (xem trước trên giao diện). */
  async nextBarcodes(titleId: string, count: number): Promise<string[]> {
    const title = await this.prisma.title.findUnique({ where: { id: titleId }, select: { code: true } });
    if (!title) throw titleNotFound();
    return this.generateBarcodes(this.prisma, title.code, titleId, count);
  }

  /**
   * NV-06: thêm bản sao, đều vào Sẵn sàng (ghi audit COPY_CREATED). Bản mới làm yêu cầu Đang chờ
   * đầu hàng của đầu sách hiện ở "Cần giữ bản" (BR-04) – trả về số yêu cầu đó để báo cho NV.
   * Khóa dòng đầu sách để hai NV thêm cùng lúc không sinh trùng mã.
   */
  async addCopies(staff: AuthUser, titleId: string, input: AddCopiesInput): Promise<AddCopiesResult> {
    return this.prisma.$transaction(async (tx) => {
      const [title] = await tx.$queryRaw<{ id: string; code: string; name: string }[]>`
        SELECT id, code, name FROM titles WHERE id = ${titleId}::uuid FOR UPDATE`;
      if (!title) throw titleNotFound();

      const barcodes = 'barcode' in input ? [input.barcode] : await this.generateBarcodes(tx, title.code, title.id, input.count);
      const duplicate = await tx.copy.findFirst({ where: { barcode: { in: barcodes } }, select: { barcode: true } });
      if (duplicate) throw barcodeTaken(duplicate.barcode);

      try {
        await tx.copy.createMany({ data: barcodes.map((barcode) => ({ barcode, titleId: title.id, status: 'SanSang' as const })) });
      } catch (err) {
        if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') throw barcodeTaken(barcodes.join(', '));
        throw err;
      }
      const created = await tx.copy.findMany({ where: { barcode: { in: barcodes } }, select: { id: true, barcode: true } });
      await writeAudit(
        tx,
        ...created.map((c) => ({
          entityType: 'Copy' as const,
          entityId: c.id,
          action: 'COPY_CREATED',
          fromStatus: null,
          toStatus: 'SanSang',
          actorId: staff.id,
          metadata: { titleId: title.id },
        })),
      );

      const [counts] = await tx.$queryRaw<{ waiting: bigint; free: bigint }[]>`
        SELECT
          (SELECT count(*) FROM borrow_requests WHERE title_id = ${title.id}::uuid AND status = 'DangCho') AS waiting,
          (SELECT count(*) FROM copies WHERE title_id = ${title.id}::uuid AND status IN ('SanSang', 'ChoVeKe')) AS free`;
      return {
        title: { id: title.id, code: title.code, name: title.name },
        barcodes,
        pendingHolds: Math.min(Number(counts.waiting), Number(counts.free)),
      };
    }, TX_OPTIONS);
  }

  /** Mã kế tiếp theo định dạng tạm <MÃ>-<số 3 chữ số> (Q4): sau số lớn nhất đang có của đầu sách. */
  private async generateBarcodes(db: PrismaService | Prisma.TransactionClient, code: string, titleId: string, count: number): Promise<string[]> {
    const existing = await db.copy.findMany({ where: { titleId }, select: { barcode: true } });
    const maxSeq = existing.reduce((max, c) => Math.max(max, copyBarcodeSeq(code, c.barcode) ?? 0), 0);
    try {
      return Array.from({ length: count }, (_, i) => formatCopyBarcode(code, maxSeq + i + 1));
    } catch {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, `Đầu sách ${code} không còn đủ số thứ tự để sinh ${count} mã bản sao mới`);
    }
  }
}

function titleNotFound(): AppException {
  return new AppException(HttpStatus.NOT_FOUND, ErrorCode.TITLE_NOT_FOUND, 'Không tìm thấy đầu sách');
}

function barcodeTaken(barcode: string): AppException {
  return new AppException(HttpStatus.CONFLICT, ErrorCode.COPY_BARCODE_DUPLICATE, `Mã bản sao ${barcode} đã có`);
}
