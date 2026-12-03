import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { vi } from 'vitest';
import { SetPasswordPage } from './SetPasswordPage';

const { updateUser, auth } = vi.hoisted(() => ({ updateUser: vi.fn(), auth: { recovering: true, status: 'authenticated', profile: { role: 'SV' } } }));
vi.mock('../lib/supabase', () => ({ supabase: { auth: { updateUser } }, SUPABASE_NOT_CONFIGURED: 'x' }));
vi.mock('../auth/auth-context', () => ({ useAuth: () => auth }));

const renderAt = (url = '/set-password') =>
  render(
    <AntApp>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/set-password" element={<SetPasswordPage />} />
          <Route path="/student" element={<p>Trang SV</p>} />
          <Route path="/login" element={<p>Trang đăng nhập</p>} />
        </Routes>
      </MemoryRouter>
    </AntApp>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  auth.recovering = true;
});

it('sets a new password and goes home', async () => {
  updateUser.mockResolvedValue({ error: null });
  renderAt();
  fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'matkhau123' } });
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'matkhau123' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
  await waitFor(() => expect(updateUser).toHaveBeenCalledWith({ password: 'matkhau123' }));
  expect(await screen.findByText('Trang SV')).toBeInTheDocument();
});

it('checks length and that both passwords match', async () => {
  renderAt();
  fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'ngan' } });
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu'), { target: { value: 'khac' } });
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
  expect(await screen.findByText('Mật khẩu tối thiểu 8 ký tự')).toBeInTheDocument();
  expect(await screen.findByText('Hai mật khẩu chưa khớp')).toBeInTheDocument();
  expect(updateUser).not.toHaveBeenCalled();
});

it('explains an expired link and points to "Quên mật khẩu?"', async () => {
  auth.recovering = false;
  renderAt('/set-password#error=access_denied&error_code=otp_expired');
  expect(await screen.findByText('Link đã hết hạn hoặc đã được dùng')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Về trang đăng nhập để nhận link mới' })).toHaveAttribute('href', '/login');
});
