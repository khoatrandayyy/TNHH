import { smtpOptions } from './mail.service';

describe('smtpOptions', () => {
  it('sends to Mailpit without login by default', () => {
    expect(smtpOptions({})).toEqual({ host: 'localhost', port: 1025, secure: false });
  });

  it('logs in and uses TLS on port 465 when a user is set', () => {
    expect(smtpOptions({ SMTP_HOST: 'smtp.gmail.com', SMTP_PORT: '465', SMTP_USER: ' a@gmail.com ', SMTP_PASS: 'app-pass' })).toEqual({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: { user: 'a@gmail.com', pass: 'app-pass' },
    });
  });

  it('lets SMTP_SECURE override the port default', () => {
    expect(smtpOptions({ SMTP_PORT: '587', SMTP_SECURE: 'false', SMTP_USER: 'u' }).secure).toBe(false);
    expect(smtpOptions({ SMTP_PORT: '2525', SMTP_SECURE: 'true' }).secure).toBe(true);
  });
});
