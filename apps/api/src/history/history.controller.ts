import { Controller, Get, HttpCode, HttpStatus, Param, Post, Query } from '@nestjs/common';
import { ErrorCode, UserRole, type ReconciliationReport, type RemindOverdueResult, type ShelveResult } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AppException } from '../common/app.exception';
import { UUID } from '../holds/holds.controller';
import { ReminderService } from '../notifications/reminder.service';
import { HistoryService } from './history.service';

const DAY_MS = 864e5;

/** Đọc mốc thời gian ISO từ query; thiếu thì dùng mặc định, sai định dạng thì 400. */
function parseDate(value: unknown, fallback: Date, label: string): Date {
  if (value === undefined || value === '') return fallback;
  const d = typeof value === 'string' ? new Date(value) : new Date(NaN);
  if (Number.isNaN(d.getTime())) throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, `Thời điểm ${label} không hợp lệ`);
  return d;
}

@Controller('history')
@Roles(UserRole.NV)
export class HistoryController {
  constructor(
    private readonly history: HistoryService,
    private readonly reminders: ReminderService,
  ) {}

  /** NV-04: đối chiếu. Mặc định 24 giờ gần nhất. */
  @Get('reconciliation')
  reconciliation(@Query('from') fromQ: unknown, @Query('to') toQ: unknown): Promise<ReconciliationReport> {
    const to = parseDate(toQ, new Date(), 'kết thúc');
    const from = parseDate(fromQ, new Date(to.getTime() - DAY_MS), 'bắt đầu');
    if (from.getTime() > to.getTime()) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Thời điểm bắt đầu phải trước thời điểm kết thúc');
    }
    return this.history.reconciliation(from, to);
  }

  /** NV-04: "Đã cất về kệ" – Chờ về kệ → Sẵn sàng. */
  @Post('copies/:id/shelve')
  @HttpCode(HttpStatus.OK)
  shelve(@CurrentUser() user: AuthUser, @Param('id') id: string): Promise<ShelveResult> {
    if (!UUID.test(id)) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.COPY_NOT_FOUND, 'Không tìm thấy bản sao');
    return this.history.shelve(user, id);
  }

  /** BR-20: NV nhắc SV trả một lượt mượn đang quá hạn (tối đa một lần mỗi ngày). */
  @Post('loans/:id/remind')
  @HttpCode(HttpStatus.OK)
  remind(@Param('id') id: string): Promise<RemindOverdueResult> {
    if (!UUID.test(id)) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.LOAN_NOT_FOUND, 'Không tìm thấy lượt mượn');
    return this.reminders.remindOverdueManually(id);
  }
}
