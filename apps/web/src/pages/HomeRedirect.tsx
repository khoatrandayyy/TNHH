import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { FullPageSpin } from '../auth/FullPageSpin';
import { homePathFor } from '../auth/roles';

export function HomeRedirect() {
  const { status, profile } = useAuth();
  if (status === 'loading') return <FullPageSpin />;
  return <Navigate to={profile ? homePathFor(profile.role) : '/login'} replace />;
}
