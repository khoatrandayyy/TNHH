import { Controller, Get, HttpStatus, Param, Patch } from '@nestjs/common';
import { ErrorCode, type NotificationItem, type NotificationsOverview } from '@dt06/shared';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { NotificationsService } from './notifications.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  /** SV-04: danh sách thông báo của người dùng hiện tại + số lượng chưa đọc. */
  @Get()
  list(@CurrentUser() user: AuthUser): Promise<NotificationsOverview> {
    return this.notifications.listForUser(user.id);
  }

  @Patch('read-all')
  markAllRead(@CurrentUser() user: AuthUser): Promise<{ updated: number }> {
    return this.notifications.markAllRead(user.id);
  }

  @Patch(':id/read')
  markRead(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<NotificationItem> {
    if (!UUID.test(id)) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOTIFICATION_NOT_FOUND, 'Không tìm thấy thông báo');
    }
    return this.notifications.markRead(user.id, id);
  }
}
