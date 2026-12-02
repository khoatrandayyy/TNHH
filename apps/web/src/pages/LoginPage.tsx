import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { FullPageSpin } from '../auth/FullPageSpin';
import { homePathFor } from '../auth/roles';
import { BrandMark } from '../components/BrandMark';
import { SUPABASE_NOT_CONFIGURED, supabase } from '../lib/supabase';
import { formatDateTime } from '../lib/time';
import './login.css';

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
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(timer);
  }, []);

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
    <div className="login">
      <aside className="login__brand on-navy">
        <BrandMark inverse />
        <div>
          <h2 className="login__tagline">Mượn học liệu, xếp hàng chờ, nhận báo khi đến lượt.</h2>
          <p className="login__lede">Sinh viên và nhân viên thư viện dùng chung một cổng.</p>
        </div>
        <span className="login__clock num">Giờ Việt Nam · {formatDateTime(now)}</span>
      </aside>

      <main className="login__panel">
        <div className="login__form">
          <Typography.Title level={1} style={{ fontSize: 28, margin: 0 }}>
            Đăng nhập
          </Typography.Title>
          <Typography.Paragraph type="secondary" style={{ margin: '4px 0 24px' }}>
            Dùng email trường cấp cho bạn.
          </Typography.Paragraph>

          {!supabase && <Alert type="warning" showIcon message={SUPABASE_NOT_CONFIGURED} style={{ marginBottom: 16 }} />}

          <Form<LoginForm> layout="vertical" requiredMark={false} onFinish={onFinish} disabled={submitting}>
            <Form.Item
              label="Email"
              name="email"
              rules={[
                { required: true, message: 'Nhập email trường cấp, ví dụ sv.a@dt06.test' },
                { type: 'email', message: 'Email cần có dạng ten@truong' },
              ]}
            >
              <Input placeholder="sv.a@dt06.test" autoComplete="username" inputMode="email" autoFocus />
            </Form.Item>
            <Form.Item label="Mật khẩu" name="password" rules={[{ required: true, message: 'Nhập mật khẩu' }]}>
              <Input.Password autoComplete="current-password" />
            </Form.Item>
            {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} role="alert" />}
            <Button type="primary" htmlType="submit" block loading={submitting}>
              {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
            </Button>
          </Form>

          <Typography.Paragraph type="secondary" style={{ marginTop: 24, marginBottom: 0, fontSize: 14 }}>
            Tài khoản do thư viện cấp. Quên mật khẩu? Liên hệ quầy thư viện.
            <br />
            <Link to="/status">Kiểm tra tình trạng hệ thống</Link>
          </Typography.Paragraph>
        </div>
      </main>
    </div>
  );
}
