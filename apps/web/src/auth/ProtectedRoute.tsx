import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { UserRole } from '@dt06/shared';
import { ForbiddenPage } from '../pages/ForbiddenPage';
import { useAuth } from './auth-context';
import { FullPageSpin } from './FullPageSpin';

/** Chặn route theo vai trò: chưa đăng nhập → /login; sai vai trò → trang 403. */
export function ProtectedRoute({ role }: { role: UserRole }) {
  const { status, profile } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <FullPageSpin />;
  if (status === 'anonymous' || !profile) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (profile.role !== role) return <ForbiddenPage />;
  return <Outlet />;
}
