import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext, type AuthContextValue } from './auth-context';
import { ProtectedRoute } from './ProtectedRoute';

const baseAuth: AuthContextValue = {
  status: 'anonymous',
  profile: null,
  signIn: vi.fn(),
  signOut: vi.fn(),
};

function renderAt(path: string, auth: Partial<AuthContextValue>) {
  return render(
    <AuthContext.Provider value={{ ...baseAuth, ...auth }}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<div>Trang đăng nhập</div>} />
          <Route element={<ProtectedRoute role="NV" />}>
            <Route path="/staff" element={<div>Cổng nhân viên</div>} />
          </Route>
          <Route element={<ProtectedRoute role="SV" />}>
            <Route path="/student" element={<div>Cổng sinh viên</div>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  );
}

const sv = { id: 'a', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV' as const, studentCode: 'SE180001' };
const nv = { id: 'n', email: 'nv.1@dt06.test', fullName: 'Phạm Thủ Thư', role: 'NV' as const, studentCode: null };

describe('ProtectedRoute', () => {
  it('redirects to /login when not signed in', () => {
    renderAt('/staff', { status: 'anonymous' });
    expect(screen.getByText('Trang đăng nhập')).toBeInTheDocument();
  });

  it('shows a loading state while the session is restored', () => {
    renderAt('/staff', { status: 'loading' });
    expect(screen.getByText('Đang tải phiên đăng nhập…')).toBeInTheDocument();
  });

  it('shows the Vietnamese 403 page when a student opens a staff route', () => {
    renderAt('/staff', { status: 'authenticated', profile: sv });
    expect(screen.getByText('Bạn không có quyền truy cập trang này')).toBeInTheDocument();
    expect(screen.queryByText('Cổng nhân viên')).not.toBeInTheDocument();
  });

  it('lets staff into staff routes', () => {
    renderAt('/staff', { status: 'authenticated', profile: nv });
    expect(screen.getByText('Cổng nhân viên')).toBeInTheDocument();
  });

  it('lets students into student routes', () => {
    renderAt('/student', { status: 'authenticated', profile: sv });
    expect(screen.getByText('Cổng sinh viên')).toBeInTheDocument();
  });
});
