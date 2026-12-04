import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from '../auth/auth-context';
import { ForbiddenPage } from './ForbiddenPage';

const auth = {
  status: 'authenticated',
  session: null,
  profile: { id: 'u1', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' },
  signIn: vi.fn(),
  signOut: vi.fn(),
} as unknown as AuthContextValue;

describe('ForbiddenPage (403)', () => {
  it('shows 403, the role hint and exactly one orange "Về trang của tôi"', () => {
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter>
          <ForbiddenPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText('403')).toBeInTheDocument();
    expect(screen.getByText('Bạn không có quyền truy cập trang này')).toBeInTheDocument();
    expect(screen.getByText('Trang này dành cho nhân viên thư viện. Bạn đang đăng nhập là sinh viên.')).toBeInTheDocument();
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Về trang của tôi/ })).toHaveClass('ant-btn-primary');
  });

  it('names the admin area when a student opens it', () => {
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={['/admin']}>
          <ForbiddenPage />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(screen.getByText('Trang này dành cho quản trị viên. Bạn đang đăng nhập là sinh viên.')).toBeInTheDocument();
  });
});
