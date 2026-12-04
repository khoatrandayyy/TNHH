import { render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../../auth/auth-context';
import { StudentProfilePage } from './StudentProfilePage';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../../lib/api', () => ({ api: { get }, getErrorMessage: () => 'lỗi mạng' }));

const auth = {
  status: 'authenticated',
  profile: { id: 'a', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' },
  signIn: vi.fn(),
  signOut: vi.fn(),
} as unknown as AuthContextValue;

const base = { id: 'a', email: 'sv.a@dt06.test', fullName: 'Nguyễn Văn A', studentCode: 'SE180001', missedCount: 0 };
const renderPage = () =>
  render(
    <AuthContext.Provider value={auth}>
      <StudentProfilePage />
    </AuthContext.Provider>,
  );

it('shows the major and the current semester', async () => {
  get.mockResolvedValue({ data: { ...base, major: { code: 'SE', name: 'Kỹ thuật phần mềm' }, currentSemester: 2 } });
  renderPage();
  expect(await screen.findByText('SE · Kỹ thuật phần mềm')).toBeInTheDocument();
  expect(screen.getByText('Kỳ 2')).toBeInTheDocument();
  expect(get).toHaveBeenCalledWith('/students/a/profile');
});

it('says when the major or the semester has not been set', async () => {
  get.mockResolvedValue({ data: { ...base, major: null, currentSemester: null } });
  renderPage();
  expect(await screen.findByText('Chưa có ngành')).toBeInTheDocument();
  expect(screen.getByText('Chưa khai, liên hệ thư viện')).toBeInTheDocument();
});

it('calls semester 0 the preparatory semester', async () => {
  get.mockResolvedValue({ data: { ...base, major: { code: 'SS', name: 'Truyền thông đa phương tiện' }, currentSemester: 0 } });
  renderPage();
  expect(await screen.findByText('Kỳ 0 (dự bị)')).toBeInTheDocument();
});
