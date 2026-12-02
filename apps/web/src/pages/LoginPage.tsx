import { useState } from 'react';
import { LockOutlined, MailOutlined } from '@ant-design/icons';
import { Alert, Button, Card, Flex, Form, Input, Typography } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { FullPageSpin } from '../auth/FullPageSpin';
import { homePathFor } from '../auth/roles';
import { SUPABASE_NOT_CONFIGURED, supabase } from '../lib/supabase';

interface LoginForm {
  email: string;
  password: string;
}

/** Đăng nhập bằng tài khoản được thư viện cấp sẵn (không có đăng ký). */
export function LoginPage() {
  const { status, profile, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'loading') return <FullPageSpin />;
  if (status === 'authenticated' && profile) return <Navigate to={homePathFor(profile.role)} replace />;

  const onFinish = async ({ email, password }: LoginForm) => {
    setError(null);
    setSubmitting(true);
    try {
      const me = await signIn(email, password);
      const home = homePathFor(me.role);
      const from = (location.state as { from?: string } | null)?.from;
      navigate(from && from.startsWith(home) ? from : home, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không đăng nhập được, vui lòng thử lại sau');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Flex align="center" justify="center" style={{ minHeight: '100vh', background: '#f3f5f8' }}>
      <Card style={{ width: 400 }}>
        <Typography.Title level={3} style={{ marginBottom: 4 }}>
          Đăng nhập
        </Typography.Title>
        <Typography.Paragraph type="secondary">Hệ thống mượn &amp; xếp hàng chờ học liệu</Typography.Paragraph>

        {!supabase && <Alert type="warning" showIcon message={SUPABASE_NOT_CONFIGURED} style={{ marginBottom: 16 }} />}
        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} role="alert" />}

        <Form<LoginForm> layout="vertical" requiredMark={false} onFinish={onFinish} disabled={submitting}>
          <Form.Item
            label="Email"
            name="email"
            rules={[
              { required: true, message: 'Vui lòng nhập email' },
              { type: 'email', message: 'Email không hợp lệ' },
            ]}
          >
            <Input prefix={<MailOutlined />} placeholder="vd: sv.a@dt06.test" autoComplete="username" autoFocus />
          </Form.Item>
          <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Vui lòng nhập mật khẩu' }]}>
            <Input.Password prefix={<LockOutlined />} placeholder="Mật khẩu" autoComplete="current-password" />
          </Form.Item>
          <Button type="primary" htmlType="submit" block loading={submitting}>
            Đăng nhập
          </Button>
        </Form>
        <Typography.Paragraph type="secondary" style={{ marginTop: 16, marginBottom: 0, fontSize: 13 }}>
          Tài khoản do thư viện cấp. Quên mật khẩu? Liên hệ quầy thư viện.
        </Typography.Paragraph>
      </Card>
    </Flex>
  );
}
