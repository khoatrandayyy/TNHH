import { Controller, Get, HttpStatus, Param, ParseUUIDPipe } from '@nestjs/common';
import { ErrorCode } from '@dt06/shared';
import { CurrentUser } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { assertSelfOrStaff } from '../auth/ownership';
import { AppException } from '../common/app.exception';
import { UsersService } from './users.service';

@Controller('students')
export class StudentsController {
  constructor(private readonly users: UsersService) {}

  /** Hồ sơ SV: chính chủ hoặc NV. */
  @Get(':id/profile')
  async profile(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() user: AuthUser) {
    assertSelfOrStaff(user, id);
    const profile = await this.users.findStudentProfile(id);
    if (!profile) throw new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, 'Không tìm thấy sinh viên');
    return profile;
  }
}
