import { Button, Result } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { homePathFor } from '../auth/roles';

export function ForbiddenPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  return (
    <Result
      status="403"
      title="403"
      subTitle="Bạn không có quyền truy cập trang này"
      extra={
        <Button type="primary" onClick={() => navigate(profile ? homePathFor(profile.role) : '/login', { replace: true })}>
          Về trang của tôi
        </Button>
      }
    />
  );
}
