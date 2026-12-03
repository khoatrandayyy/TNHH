import { Module } from '@nestjs/common';
import { AUTH_ADMIN, SupabaseAuthAdminGateway } from './auth-admin.gateway';
import { PasswordLinkController } from './password-link.controller';
import { PasswordLinkService } from './password-link.service';

@Module({
  controllers: [PasswordLinkController],
  providers: [{ provide: AUTH_ADMIN, useClass: SupabaseAuthAdminGateway }, PasswordLinkService],
})
export class AdminModule {}
