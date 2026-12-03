import { Injectable } from '@nestjs/common';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const AUTH_ADMIN = Symbol('AUTH_ADMIN');

export class EmailTakenError extends Error {}

export interface AuthAdminGateway {
  /** Tạo người dùng Supabase Auth đã xác nhận email, chưa có mật khẩu; trả id. */
  createUser(email: string, fullName: string): Promise<string>;
  /** Link khôi phục dùng một lần, dẫn về `${WEB_URL}/set-password`. */
  recoveryLink(email: string): Promise<string>;
  setBanned(id: string, banned: boolean): Promise<void>;
}

/** Nơi duy nhất trong API dùng khoá service role. Tạo client khi cần để môi trường thiếu khoá vẫn khởi động được. */
@Injectable()
export class SupabaseAuthAdminGateway implements AuthAdminGateway {
  private client: SupabaseClient | null = null;

  private admin() {
    if (!this.client) {
      const url = process.env.SUPABASE_URL;
      const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
      if (!url || !key) throw new Error('Thiếu SUPABASE_URL hoặc SUPABASE_SERVICE_ROLE_KEY');
      this.client = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
    }
    return this.client.auth.admin;
  }

  async createUser(email: string, fullName: string): Promise<string> {
    const { data, error } = await this.admin().createUser({ email, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error) throw error.code === 'email_exists' ? new EmailTakenError(email) : error;
    return data.user.id;
  }

  async recoveryLink(email: string): Promise<string> {
    const redirectTo = `${process.env.WEB_URL || 'http://localhost:5173'}/set-password`;
    const { data, error } = await this.admin().generateLink({ type: 'recovery', email, options: { redirectTo } });
    if (error) throw error;
    return data.properties.action_link;
  }

  async setBanned(id: string, banned: boolean): Promise<void> {
    const { error } = await this.admin().updateUserById(id, { ban_duration: banned ? '876000h' : 'none' });
    if (error) throw error;
  }
}
