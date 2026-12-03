import { useState } from 'react';
import { m } from 'motion/react';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/auth-context';
import { FullPageSpin } from '../auth/FullPageSpin';
import { homePathFor } from '../auth/roles';
import { BrandMark } from '../components/BrandMark';
import { SUPABASE_NOT_CONFIGURED, supabase } from '../lib/supabase';
import { ForgotPasswordForm } from './ForgotPasswordForm';
import { color, motion } from '../theme/tokens';
import './login.css';

interface LoginForm {
  email: string;
  password: string;
}

/** Đăng nhập bằng tài khoản thư viện cấp (không tự đăng ký); quên mật khẩu thì nhận link qua email. */
export function LoginPage() {
  const { status, profile, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [forgot, setForgot] = useState(false);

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
      <div className="login__glow login__glow--sky" aria-hidden="true" />
      <div className="login__glow login__glow--warm" aria-hidden="true" />
      <main className="login__col">
        <BrandMark inverse />
        <div>
          <h2 className="login__tagline">Mượn sách, xếp hàng chờ dễ dàng.</h2>
          <div className="login__rule" aria-hidden="true" />
        </div>

        <m.div
          className="login__card"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: motion.base, ease: motion.ease }}
        >
          {forgot ? (
            <ForgotPasswordForm onBack={() => setForgot(false)} />
          ) : (
            <>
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
              <Button type="primary" htmlType="submit" block loading={submitting} style={{ height: 48 }}>
                {submitting ? 'Đang đăng nhập…' : 'Đăng nhập'}
              </Button>
            </Form>

            <Button type="link" block onClick={() => setForgot(true)} style={{ marginTop: 8 }}>
              Quên mật khẩu?
            </Button>
            <p className="login__help" style={{ color: color.textMuted }}>
              Tài khoản do thư viện cấp.
            </p>
            </>
          )}
        </m.div>
      </main>
    </div>
  );
}
