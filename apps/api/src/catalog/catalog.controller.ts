import { Controller, Get, Query } from '@nestjs/common';
import type { TitleSearchResult } from '@dt06/shared';
import { CatalogService } from './catalog.service';

@Controller('catalog')
export class CatalogController {
  constructor(private readonly catalog: CatalogService) {}

  /** SV-01: GET /catalog/titles?q=giai tich – mọi người dùng đã đăng nhập. */
  @Get('titles')
  search(@Query('q') q: unknown): Promise<TitleSearchResult> {
    return this.catalog.search(q);
  }
}
