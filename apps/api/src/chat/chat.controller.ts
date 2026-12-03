import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import {
  UserRole,
  type AssistantBook,
  type AssistantBookDetail,
  type AssistantContext,
  type NextTermPicks,
  type UnderstandInput,
  type UnderstandResult,
} from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ChatService } from './chat.service';

/** TM-04: dữ liệu cho trợ lý học liệu (bong bóng chat). */
@Controller('chat')
@Roles(UserRole.SV)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  @Get('context')
  context(@CurrentUser() user: AuthUser): Promise<AssistantContext> {
    return this.chat.context(user.id);
  }

  @Get('next-term')
  nextTerm(@CurrentUser() user: AuthUser, @Query('offset') offset?: string): Promise<NextTermPicks> {
    return this.chat.nextTermPicks(user.id, Number(offset ?? 0));
  }

  @Get('books/:id')
  book(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string): Promise<AssistantBookDetail> {
    return this.chat.book(user.id, id);
  }

  /** Tóm tắt: có sẵn trả ngay; chưa có thì AI viết một lần, lưu, trừ 1 lượt. */
  @Post('books/:id/summary')
  @HttpCode(HttpStatus.OK)
  summary(@CurrentUser() user: AuthUser, @Param('id', new ParseUUIDPipe()) id: string): Promise<AssistantBookDetail> {
    return this.chat.summary(user, id);
  }

  @Get('search')
  search(@CurrentUser() user: AuthUser, @Query('q') q: unknown): Promise<AssistantBook[]> {
    return this.chat.search(user.id, q);
  }

  /** Nhận ý định: luật trước (0 token), không chắc mới hỏi AI (trừ 1 lượt). */
  @Post('understand')
  @HttpCode(HttpStatus.OK)
  understand(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<UnderstandResult> {
    return this.chat.understand(user, (body ?? {}) as UnderstandInput);
  }
}
