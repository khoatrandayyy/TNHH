import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ErrorCode,
  isValidTitleCode,
  UserRole,
  type AddCopiesResult,
  type CreatedTitle,
  type TitleSearchResult,
  type UpdateSoftCopyResult,
} from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { UUID } from '../holds/holds.controller';
import { RequestsService } from '../requests/requests.service';
import { CatalogService, MAX_COPIES_PER_ADD, type AddCopiesInput } from './catalog.service';

const MAX_TEXT = 200;
const BARCODE = /^[A-Z0-9][A-Z0-9-]{1,29}$/;
const bad = (message: string) => new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, message);
const notFound = () => new AppException(HttpStatus.NOT_FOUND, ErrorCode.TITLE_NOT_FOUND, 'Không tìm thấy đầu sách');

function parseCount(value: unknown): number {
  const n = value === undefined || value === '' ? 1 : Number(value);
  if (!Number.isInteger(n) || n < 1 || n > MAX_COPIES_PER_ADD) throw bad(`Số bản thêm phải từ 1 đến ${MAX_COPIES_PER_ADD}`);
  return n;
}

@Controller('catalog')
export class CatalogController {
  constructor(
    private readonly catalog: CatalogService,
    private readonly requests: RequestsService,
  ) {}

  /**
   * SV-01: GET /catalog/titles?q=giai tich – mọi người dùng đã đăng nhập.
   * Với SV, mỗi đầu sách kèm `mine` (yêu cầu đang hoạt động / đang mượn) để giao diện đổi nút theo BR-09.
   */
  @Get('titles')
  async search(@Query('q') q: unknown, @CurrentUser() user: AuthUser): Promise<TitleSearchResult> {
    const result = await this.catalog.search(q);
    if (user.role !== UserRole.SV) return result;
    const states = await this.requests.titleStates(
      user.id,
      result.items.map((i) => i.id),
    );
    return { ...result, items: result.items.map((item) => ({ ...item, mine: states.get(item.id) })) };
  }

  /** NV-06: thêm đầu sách. Body: { code, name, author? }. */
  @Post('titles')
  @Roles(UserRole.NV)
  createTitle(@Body() body: unknown): Promise<CreatedTitle> {
    const { code, name, author } = (body ?? {}) as { code?: unknown; name?: unknown; author?: unknown };
    if (typeof code !== 'string' || !isValidTitleCode(code)) throw bad('Mã đầu sách gồm 2–10 chữ cái hoặc số, VD GT1');
    if (typeof name !== 'string' || name.trim() === '' || name.trim().length > MAX_TEXT) throw bad('Nhập tên đầu sách (tối đa 200 ký tự)');
    if (author !== undefined && author !== null && (typeof author !== 'string' || author.trim().length > MAX_TEXT)) {
      throw bad('Tên tác giả tối đa 200 ký tự');
    }
    return this.catalog.createTitle({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      author: typeof author === 'string' && author.trim() ? author.trim() : null,
    });
  }

  /** NV-06: xem trước mã sẽ tạo. GET /catalog/titles/:id/next-barcodes?count=1. */
  @Get('titles/:id/next-barcodes')
  @Roles(UserRole.NV)
  nextBarcodes(@Param('id') id: string, @Query('count') count: unknown): Promise<string[]> {
    if (!UUID.test(id)) throw notFound();
    return this.catalog.nextBarcodes(id, parseCount(count));
  }

  /** NV-06: thêm bản sao (Sẵn sàng). Body: { count } để tự sinh mã, hoặc { barcode } để nhập một mã. */
  @Post('titles/:id/copies')
  @Roles(UserRole.NV)
  addCopies(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: unknown): Promise<AddCopiesResult> {
    if (!UUID.test(id)) throw notFound();
    const { count, barcode } = (body ?? {}) as { count?: unknown; barcode?: unknown };
    let input: AddCopiesInput;
    if (barcode !== undefined) {
      const code = typeof barcode === 'string' ? barcode.trim().toUpperCase() : '';
      if (!BARCODE.test(code)) throw bad('Mã bản sao gồm 2–30 chữ cái, số hoặc dấu gạch ngang');
      input = { barcode: code };
    } else {
      input = { count: parseCount(count) };
    }
    return this.catalog.addCopies(user, id, input);
  }

  /** TM-01: gắn hoặc gỡ link bản mềm cho đầu sách. Body: { softCopyUrl: string | null }. */
  @Patch('titles/:id/soft-copy')
  @Roles(UserRole.NV)
  updateSoftCopy(@Param('id') id: string, @Body() body: unknown): Promise<UpdateSoftCopyResult> {
    if (!UUID.test(id)) throw notFound();
    const { softCopyUrl } = (body ?? {}) as { softCopyUrl?: unknown };
    if (softCopyUrl === null || softCopyUrl === undefined || (typeof softCopyUrl === 'string' && softCopyUrl.trim() === '')) {
      return this.catalog.updateSoftCopy(id, null);
    }
    if (typeof softCopyUrl !== 'string' || softCopyUrl.trim().length > 500) {
      throw bad('Link bản mềm không hợp lệ (tối đa 500 ký tự)');
    }
    const trimmed = softCopyUrl.trim();
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw bad('Link bản mềm phải là URL hợp lệ bắt đầu bằng http:// hoặc https://');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw bad('Link bản mềm chỉ chấp nhận giao thức http:// hoặc https://');
    }
    return this.catalog.updateSoftCopy(id, trimmed);
  }
}
