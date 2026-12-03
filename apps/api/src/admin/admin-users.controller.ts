import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { UserRole, type AdminUserQuery, type CreateUserInput, type UpdateUserInput } from '@dt06/shared';
import { CurrentUser, Roles } from '../auth/auth.decorators';
import type { AuthUser } from '../auth/auth.types';
import { AdminUsersService } from './admin-users.service';

const ROLES = new Set<string>(['SV', 'NV', 'AD']);

@Controller('admin')
@Roles(UserRole.AD)
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get('users')
  list(@Query() q: Record<string, string | undefined>) {
    const query: AdminUserQuery = {
      q: q.q?.slice(0, 100),
      role: q.role && ROLES.has(q.role) ? (q.role as UserRole) : undefined,
      major: q.major || undefined,
      status: q.status === 'active' || q.status === 'disabled' ? q.status : undefined,
      page: Number(q.page) > 0 ? Math.floor(Number(q.page)) : 1,
    };
    return this.users.list(query);
  }

  @Get('majors')
  majors() {
    return this.users.majors();
  }

  @Post('users')
  create(@Body() body: CreateUserInput, @CurrentUser() me: AuthUser) {
    return this.users.create(body ?? ({} as CreateUserInput), me.id);
  }

  @Post('users/import/preview')
  @HttpCode(HttpStatus.OK)
  preview(@Body() body: { csv?: string }) {
    return this.users.previewImport(body?.csv ?? '');
  }

  @Post('users/import')
  @HttpCode(HttpStatus.OK)
  import(@Body() body: { csv?: string }, @CurrentUser() me: AuthUser) {
    return this.users.importUsers(body?.csv ?? '', me.id);
  }

  @Patch('users/:id')
  update(@Param('id', new ParseUUIDPipe()) id: string, @Body() body: UpdateUserInput, @CurrentUser() me: AuthUser) {
    return this.users.update(id, body ?? {}, me.id);
  }

  @Post('users/:id/disable')
  @HttpCode(HttpStatus.OK)
  disable(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() me: AuthUser) {
    return this.users.setDisabled(id, true, me.id);
  }

  @Post('users/:id/enable')
  @HttpCode(HttpStatus.OK)
  enable(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() me: AuthUser) {
    return this.users.setDisabled(id, false, me.id);
  }

  @Post('users/:id/password-link')
  @HttpCode(HttpStatus.OK)
  async resend(@Param('id', new ParseUUIDPipe()) id: string, @CurrentUser() me: AuthUser) {
    await this.users.resendLink(id, me.id);
    return { sent: true };
  }
}
