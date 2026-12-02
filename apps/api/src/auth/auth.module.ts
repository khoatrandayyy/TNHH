import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { UsersModule } from '../users/users.module';
import { AuthController } from './auth.controller';
import { RolesGuard } from './roles.guard';
import { SupabaseJwtGuard } from './supabase-jwt.guard';
import { SupabaseJwtVerifier } from './supabase-jwt.verifier';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [
    { provide: SupabaseJwtVerifier, useFactory: () => SupabaseJwtVerifier.fromEnv() },
    // Thứ tự đăng ký = thứ tự chạy: xác thực trước, phân quyền sau.
    { provide: APP_GUARD, useClass: SupabaseJwtGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AuthModule {}
