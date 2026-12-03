import { Module } from '@nestjs/common';
import { AdminUsersController } from './admin-users.controller';
import { AdminUsersService } from './admin-users.service';
import { AUTH_ADMIN, SupabaseAuthAdminGateway } from './auth-admin.gateway';
import { PasswordLinkController } from './password-link.controller';
import { PasswordLinkService } from './password-link.service';

@Module({
  controllers: [PasswordLinkController, AdminUsersController],
  providers: [{ provide: AUTH_ADMIN, useClass: SupabaseAuthAdminGateway }, PasswordLinkService, AdminUsersService],
})
export class AdminModule {}
