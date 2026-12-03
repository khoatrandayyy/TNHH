import { useEffect, useState } from 'react';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { PASSWORD_MIN_LENGTH } from '@dt06/shared';
import { useAuth } from '../auth/auth-context';
import { FullPageSpin } from '../auth/FullPageSpin';
import { homePathFor } from '../auth/roles';
import { BrandMark } from '../components/BrandMark';
import { useNotify } from '../lib/notify';
import { supabase } from '../lib/supabase';
import './login.css';

/** Chờ supabase-js đọc link tối đa chừng này, quá thì coi như link không dùng được. */
const LINK_WAIT_MS = 5_000;

interface PasswordForm {
  password: string;
  confirm: string;
}

/** TK-02: đặt mật khẩu mới từ link gửi qua email (tạo tài khoản hoặc quên mật khẩu). */
export function SetPasswordPage() {
  const { recovering, profile, finishRecovery } = useAuth();
  const { hash } = useLocation();
  const navigate = useNavigate();
  const notify = useNotify();
  const [waited, setWaited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const linkError = /[#&]error(_code)?=/.test(hash);

  useEffect(() => {
    const timer = setTimeout(() => setWaited(true), LINK_WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const expired = linkError || (!recovering && waited);
  if (!expired && !recovering) return <FullPageSpin tip="Đang kiểm tra link…" />;

  const submit = async ({ password }: PasswordForm) => {
    if (!supabase) return;
    setSaving(true);
    setError(null);
    const { error: failure } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (failure) {
      setError(failure.code === 'same_password' ? 'Mật khẩu mới phải khác mật khẩu cũ' : 'Không lưu được mật khẩu, vui lòng thử lại');
      return;
    }
    notify.success({ title: 'Đã lưu mật khẩu mới' });
    finishRecovery?.();
    navigate(profile ? homePathFor(profile.role) : '/login', { replace: true });
  };

  return (
    <div className="login">
      <div className="login__glow login__glow--sky" aria-hidden="true" />
      <div className="login__glow login__glow--warm" aria-hidden="true" />
      <main className="login__col">
        <BrandMark inverse />
        <div className="login__card">
          {expired ? (
            <>
              <Typography.Title level={1} style={{ fontSize: 24, margin: '0 0 8px' }}>
                Link đã hết hạn hoặc đã được dùng
              </Typography.Title>
              <Typography.Paragraph>Mỗi link chỉ dùng một lần. Chọn “Quên mật khẩu?” ở trang đăng nhập để nhận link mới.</Typography.Paragraph>
              <Link to="/login">Về trang đăng nhập để nhận link mới</Link>
            </>
          ) : (
            <>
              <Typography.Title level={1} style={{ fontSize: 28, margin: 0 }}>
                Đặt mật khẩu
              </Typography.Title>
              <Typography.Paragraph type="secondary" style={{ margin: '4px 0 24px' }}>
                Tối thiểu {PASSWORD_MIN_LENGTH} ký tự.
              </Typography.Paragraph>
              <Form<PasswordForm> layout="vertical" requiredMark={false} onFinish={(v) => void submit(v)} disabled={saving}>
                <Form.Item
                  label="Mật khẩu mới"
                  name="password"
                  rules={[{ required: true, min: PASSWORD_MIN_LENGTH, message: `Mật khẩu tối thiểu ${PASSWORD_MIN_LENGTH} ký tự` }]}
                >
                  <Input.Password autoComplete="new-password" autoFocus />
                </Form.Item>
                <Form.Item
                  label="Nhập lại mật khẩu"
                  name="confirm"
                  dependencies={['password']}
                  rules={[
                    ({ getFieldValue }) => ({
                      validator: (_, value) =>
                        value && value === getFieldValue('password') ? Promise.resolve() : Promise.reject(new Error('Hai mật khẩu chưa khớp')),
                    }),
                  ]}
                >
                  <Input.Password autoComplete="new-password" />
                </Form.Item>
                {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} role="alert" />}
                <Button type="primary" htmlType="submit" block loading={saving} style={{ height: 48 }}>
                  Lưu mật khẩu
                </Button>
              </Form>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
