import { LogoutOutlined } from '@ant-design/icons';
import { Button, Layout, Space, Tag, Typography } from 'antd';
import { Outlet, useNavigate } from 'react-router-dom';
import { USER_ROLE_LABEL } from '@dt06/shared';
import { useAuth } from '../auth/auth-context';

export function PortalLayout({ title }: { title: string }) {
  const { profile, signOut } = useAuth();
  const navigate = useNavigate();

  const onSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true });
  };

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Layout.Header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#1f4e79' }}>
        <Typography.Text strong style={{ color: '#fff', fontSize: 16 }}>
          Thư viện DT-06 · {title}
        </Typography.Text>
        {profile && (
          <Space>
            <Typography.Text style={{ color: '#fff' }}>{profile.fullName}</Typography.Text>
            <Tag color={profile.role === 'NV' ? 'gold' : 'blue'}>{USER_ROLE_LABEL[profile.role]}</Tag>
            <Button icon={<LogoutOutlined />} onClick={onSignOut}>
              Đăng xuất
            </Button>
          </Space>
        )}
      </Layout.Header>
      <Layout.Content style={{ padding: 24, maxWidth: 1100, width: '100%', margin: '0 auto' }}>
        <Outlet />
      </Layout.Content>
    </Layout>
  );
}
