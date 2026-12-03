import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { LoginPage } from './LoginPage';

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
    expect(screen.getByText(/Tài khoản do thư viện cấp\. Quên mật khẩu\? Liên hệ quầy thư viện\./)).toBeInTheDocument();
    expect(screen.queryByText('Kiểm tra tình trạng hệ thống')).toBeNull();
    expect(container.querySelectorAll('button.ant-btn-primary')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Đăng nhập' })).toHaveClass('ant-btn-primary');
  });
});
