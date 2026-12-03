import './recovery-link'; // phải nạp trước khi tạo client
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Supabase ở frontend CHỈ dùng cho đăng nhập (và Realtime của notifications ở #4).
 * Mọi dữ liệu nghiệp vụ đọc/ghi qua REST API của NestJS.
 * Phiên đăng nhập được lưu ở localStorage nên tải lại trang vẫn giữ.
 */
export const supabase: SupabaseClient | null =
  url && key ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true } }) : null;

export const SUPABASE_NOT_CONFIGURED =
  'Chưa cấu hình Supabase: điền VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY trong file .env ở thư mục gốc.';
