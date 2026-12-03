import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { UserRole, type ChatAnswer, type ChatQuota } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { ChatService } from './chat.service';

@Controller('chat')
@Roles(UserRole.SV)
export class ChatController {
  constructor(private readonly chat: ChatService) {}

  /** TM-04: hỏi gợi ý / tóm tắt học liệu. Body: { message }. */
  @Post('ask')
  @HttpCode(HttpStatus.OK)
  ask(@CurrentUser() user: AuthUser, @Body() body: unknown): Promise<ChatAnswer> {
    return this.chat.ask(user, (body as { message?: unknown } | null)?.message);
  }

  /** Số lượt hỏi còn lại hôm nay (BR-18). */
  @Get('quota')
  quota(@CurrentUser() user: AuthUser): Promise<ChatQuota> {
    return this.chat.quota(user.id);
  }
}
