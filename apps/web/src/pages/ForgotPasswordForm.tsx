import { useState } from 'react';
import { Alert, Button, Form, Input, Typography } from 'antd';
import { EMAIL_PATTERN, PASSWORD_LINK_SENT_MESSAGE } from '@dt06/shared';
import { api, getErrorMessage } from '../lib/api';

/** TK-01: xin link đặt lại mật khẩu. Câu trả lời giống nhau dù email có tài khoản hay không. */
export function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async ({ email }: { email: string }) => {
    setSending(true);
    setError(null);
    try {
      await api.post('/auth/password-link', { email: email.trim() });
      setSent(true);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Typography.Title level={1} style={{ fontSize: 28, margin: 0 }}>
        Quên mật khẩu
      </Typography.Title>
      <Typography.Paragraph type="secondary" style={{ margin: '4px 0 24px' }}>
        Nhập email tài khoản, chúng tôi gửi link đặt mật khẩu mới.
      </Typography.Paragraph>
      {sent ? (
        <Alert type="success" showIcon message={PASSWORD_LINK_SENT_MESSAGE} style={{ marginBottom: 16 }} role="status" />
      ) : (
        <Form<{ email: string }> layout="vertical" requiredMark={false} onFinish={(v) => void submit(v)} disabled={sending}>
          <Form.Item label="Email nhận link" name="email" rules={[{ required: true, pattern: EMAIL_PATTERN, message: 'Email cần có dạng ten@truong' }]}>
            <Input placeholder="sv.a@dt06.test" autoComplete="username" inputMode="email" autoFocus />
          </Form.Item>
          {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 16 }} role="alert" />}
          <Button type="primary" htmlType="submit" block loading={sending} style={{ height: 48 }}>
            Gửi link
          </Button>
        </Form>
      )}
      <Button type="link" block onClick={onBack} style={{ marginTop: 8 }}>
        Quay lại đăng nhập
      </Button>
    </>
  );
}
