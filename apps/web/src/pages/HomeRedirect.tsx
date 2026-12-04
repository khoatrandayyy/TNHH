import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { FullPageSpin } from '../auth/FullPageSpin';
import { homePathFor } from '../auth/roles';

export function HomeRedirect() {
  const { status, profile, recovering } = useAuth();
  if (status === 'loading') return <FullPageSpin />;
  // Link đặt mật khẩu bị đưa về trang chủ (chưa khai Redirect URL) vẫn phải tới đúng trang.
  if (recovering) return <Navigate to="/set-password" replace />;
  return <Navigate to={profile ? homePathFor(profile.role) : '/login'} replace />;
}
