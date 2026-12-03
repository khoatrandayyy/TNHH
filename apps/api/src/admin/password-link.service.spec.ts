import { PasswordLinkService } from './password-link.service';

const gateway = { createUser: jest.fn(), recoveryLink: jest.fn(), setBanned: jest.fn() };
const mail = { send: jest.fn() };
const prisma = { user: { findUnique: jest.fn() } };
const make = (now: () => number = () => 0) => new PasswordLinkService(gateway as never, mail as never, prisma as never, now);

describe('TK-01 – link đặt mật khẩu', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    gateway.recoveryLink.mockResolvedValue('https://sb.test/verify?token=abc');
    mail.send.mockResolvedValue({ messageId: 'm1' });
  });

  it('mails the recovery link with the name of the user', async () => {
    await make().send({ email: 'sv.x@dt06.test', fullName: 'Nguyễn X' });
    expect(gateway.recoveryLink).toHaveBeenCalledWith('sv.x@dt06.test');
    const message = mail.send.mock.calls[0][0];
    expect(message).toMatchObject({ to: 'sv.x@dt06.test', subject: 'Đặt mật khẩu tài khoản thư viện' });
    expect(message.text).toContain('Nguyễn X');
    expect(message.text).toContain('https://sb.test/verify?token=abc');
  });

  it('sends a reset only to an active account, at most once a minute per email', async () => {
    let time = 0;
    const service = make(() => time);
    prisma.user.findUnique.mockResolvedValue({ email: 'sv.x@dt06.test', fullName: 'X', disabledAt: null });
    await service.requestReset(' SV.X@dt06.test ');
    expect(prisma.user.findUnique.mock.calls[0][0].where).toEqual({ email: 'sv.x@dt06.test' });
    time = 30_000;
    await service.requestReset('sv.x@dt06.test');
    expect(mail.send).toHaveBeenCalledTimes(1);
    time = 61_000;
    await service.requestReset('sv.x@dt06.test');
    expect(mail.send).toHaveBeenCalledTimes(2);
  });

  it('stays silent for unknown or disabled emails and when sending fails', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({ email: 'a@dt06.test', fullName: 'A', disabledAt: new Date() });
    await make().requestReset('none@dt06.test');
    await make().requestReset('a@dt06.test');
    expect(mail.send).not.toHaveBeenCalled();
    prisma.user.findUnique.mockResolvedValue({ email: 'b@dt06.test', fullName: 'B', disabledAt: null });
    gateway.recoveryLink.mockRejectedValueOnce(new Error('down'));
    await expect(make().requestReset('b@dt06.test')).resolves.toBeUndefined();
  });
});
