import axios from 'axios';
import type { ApiErrorBody } from '@dt06/shared';

/** Client REST tới NestJS. Frontend không ghi thẳng vào Supabase. */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
  timeout: 15000,
});

/** Lấy thông điệp lỗi tiếng Việt từ định dạng lỗi chung của API. */
export function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    if (error.response?.data?.message) return error.response.data.message;
    if (!error.response) return 'Không kết nối được máy chủ API';
  }
  return 'Đã có lỗi xảy ra, vui lòng thử lại';
}
