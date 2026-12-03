import { createContext, useContext } from 'react';
import type { UserRole } from '@dt06/shared';

/** Hồ sơ từ GET /auth/me – vai trò lấy từ bảng users. */
export interface AuthProfile {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  studentCode: string | null;
}

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated';

export interface AuthContextValue {
  status: AuthStatus;
  profile: AuthProfile | null;
  signIn: (email: string, password: string) => Promise<AuthProfile>;
  signOut: () => Promise<void>;
  /** TK-02: đang vào bằng link đặt mật khẩu. */
  recovering?: boolean;
  /** Đã đặt xong mật khẩu. */
  finishRecovery?: () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải dùng bên trong <AuthProvider>');
  return ctx;
}
