import axios from 'axios';
import type { ApiErrorBody } from '@dt06/shared';
import { supabase } from './supabase';

/** Client REST tới NestJS. Frontend không ghi thẳng vào Supabase. */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  timeout: 15000,
});

// Gắn access token của Supabase vào mọi request.
api.interceptors.request.use(async (config) => {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } };
  const token = data.session?.access_token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// 401 (token hết hạn / không hợp lệ) → đăng xuất và quay về /login.
api.interceptors.response.use(undefined, async (error) => {
  if (axios.isAxiosError(error) && error.response?.status === 401 && error.config?.headers?.Authorization) {
    await supabase?.auth.signOut();
    if (window.location.pathname !== '/login') window.location.assign('/login');
  }
  return Promise.reject(error);
});

/** Lấy thông điệp lỗi tiếng Việt từ định dạng lỗi chung của API. */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    if (error.response?.data?.message) return error.response.data.message;
    if (!error.response) return 'Không kết nối được máy chủ API';
  }
  if (error instanceof Error && error.message) return error.message;
  return 'Đã có lỗi xảy ra, vui lòng thử lại';
}
