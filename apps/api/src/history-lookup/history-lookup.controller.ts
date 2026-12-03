import { Controller, Get, HttpStatus, Param, Query } from '@nestjs/common';
import {
  ErrorCode,
  UserRole,
  type HistoryTimelineResult,
  type TimelineLookupMode,
  type TitleHistoryDetail,
} from '@dt06/shared';
import { Roles } from '../auth/auth.decorators';
import { AppException } from '../common/app.exception';
import { HistoryLookupService } from './history-lookup.service';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Controller('history-lookup')
@Roles(UserRole.NV)
export class HistoryLookupController {
  constructor(private readonly lookup: HistoryLookupService) {}

  /** NV-05: danh sách bản sao, người giữ/mượn và hàng chờ FIFO của một đầu sách. */
  @Get('titles/:id')
  titleDetail(@Param('id') id: string): Promise<TitleHistoryDetail> {
    if (!UUID.test(id)) {
      throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, 'Không tìm thấy đầu sách');
    }
    return this.lookup.getTitleDetail(id);
  }

  /** NV-05 (BR-12): dòng thời gian từ audit_logs theo mã bản sao hoặc mã SV. */
  @Get('timeline')
  timeline(@Query('mode') modeQ: unknown, @Query('q') qQ: unknown): Promise<HistoryTimelineResult> {
    const mode: TimelineLookupMode | null = modeQ === 'copy' || modeQ === 'student' ? modeQ : null;
    if (!mode) {
      throw new AppException(HttpStatus.BAD_REQUEST, ErrorCode.BAD_REQUEST, 'Chế độ tra cứu phải là copy hoặc student');
    }
    const q = typeof qQ === 'string' ? qQ : '';
    return this.lookup.getTimeline(mode, q);
  }
}
