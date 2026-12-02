import { LockOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { homePathFor } from '../auth/roles';
import { EmptyState } from '../components/EmptyState';

export function ForbiddenPage() {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const roleHint =
    profile?.role === 'SV'
      ? 'Trang này dành cho nhân viên thư viện. Bạn đang đăng nhập là sinh viên.'
      : profile?.role === 'NV'
        ? 'Trang này dành cho sinh viên. Bạn đang đăng nhập là nhân viên thư viện.'
        : undefined;
  return (
    <Flex align="center" justify="center" style={{ minHeight: '80vh' }}>
      <EmptyState
        icon={<LockOutlined />}
        title="Bạn không có quyền truy cập trang này"
        hint={roleHint}
        action={
          <Button type="primary" onClick={() => navigate(profile ? homePathFor(profile.role) : '/login', { replace: true })}>
            Về trang của tôi
          </Button>
        }
      />
    </Flex>
  );
}
