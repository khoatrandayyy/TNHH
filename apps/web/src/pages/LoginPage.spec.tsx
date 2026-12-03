import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { LoginPage } from './LoginPage';

const post = vi.fn();
vi.mock('../lib/api', () => ({
  api: { post: (...args: unknown[]) => post(...args) },
  getErrorMessage: () => 'lỗi mạng',
}));

const auth: AuthContextValue = {
  status: 'anonymous',
  profile: null,
  signIn: vi.fn(),
  signOut: vi.fn(),
};

function renderLogin() {
  return render(
    <AuthContext.Provider value={auth}>
      <MemoryRouter initialEntries={['/login']}>
        <LoginPage />
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

describe('LoginPage', () => {
  it('renders the centered login card with the new copy', () => {
    const { container } = renderLogin();
    expect(screen.getByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument();
    expect(screen.getByText('Mượn sách, xếp hàng chờ dễ dàng.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản do thư viện cấp.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Quên mật khẩu?' })).toBeInTheDocument();
    expect(screen.queryByText('Kiểm tra tình trạng hệ thống')).toBeNull();
    expect(container.querySelectorAll('button.ant-btn-primary')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toHaveClass('ant-btn-primary');
  });

  it('sends a password link from the login page and always shows the same answer', async () => {
    post.mockResolvedValue({ data: { message: 'Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.' } });
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    fireEvent.change(screen.getByLabelText('Email nhận link'), { target: { value: 'sv.a@dt06.test' } });
    fireEvent.click(screen.getByRole('button', { name: 'Gửi link' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/auth/password-link', { email: 'sv.a@dt06.test' }));
    expect(await screen.findByText('Nếu email có trong hệ thống, bạn sẽ nhận được link đặt mật khẩu.')).toBeInTheDocument();
  });

  it('goes back to the login form', () => {
    renderLogin();
    fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(screen.queryByLabelText('Mật khẩu')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Quay lại đăng nhập' }));
    expect(screen.getByLabelText('Mật khẩu')).toBeInTheDocument();
  });
});
