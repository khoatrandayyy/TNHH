import { Controller, Get, Query } from '@nestjs/common';
import { UserRole, type TitleSearchResult } from '@dt06/shared';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { RequestsService } from '../requests/requests.service';
import { CatalogService } from './catalog.service';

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
}
