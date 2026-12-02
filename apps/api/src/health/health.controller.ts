import { Controller, Get, HttpStatus } from '@nestjs/common';
import { APP_TIMEZONE, ErrorCode } from '@dt06/shared';
import { Public } from '../auth/auth.decorators';
import { AppException } from '../common/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const localTimeFormat = new Intl.DateTimeFormat('vi-VN', {
  timeZone: APP_TIMEZONE,
  dateStyle: 'short',
  timeStyle: 'medium',
});

@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async check() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
    } catch {
      throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.HEALTH_DB_DOWN, 'Không kết nối được cơ sở dữ liệu');
    }
    const now = new Date();
    return {
      status: 'ok',
      db: 'up',
      time: now.toISOString(),
      localTime: localTimeFormat.format(now),
      timezone: APP_TIMEZONE,
    };
  }
}
