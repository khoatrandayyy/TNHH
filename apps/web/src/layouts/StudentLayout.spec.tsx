import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { NotificationsContext, type NotificationsContextValue } from '../notifications/notifications-context';
import { StudentLayout } from './StudentLayout';

vi.mock('../notifications/NotificationsProvider', async () => {
  const ctx = await import('../notifications/notifications-context');
  const value = {
    items: [],
    unreadCount: 0,
    loading: false,
    error: null,
    reload: () => undefined,
    markRead: async () => undefined,
    markAllRead: async () => undefined,
  } satisfies NotificationsContextValue;
  return {
    NotificationsProvider: ({ children }: { children: React.ReactNode }) => (
      <ctx.NotificationsContext.Provider value={value}>{children}</ctx.NotificationsContext.Provider>
    ),
  };
});
vi.mock('../auth/auth-context', () => ({
  useAuth: () => ({ profile: { fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' }, signOut: vi.fn() }),
}));

void NotificationsContext;

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/student" element={<StudentLayout />}>
          <Route index element={<div>Trang tìm</div>} />
          <Route path="requests" element={<div>Trang yêu cầu</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe('StudentLayout', () => {
  it('has the student nav links; notifications is the bell button, not a link', () => {
    renderAt('/student');
    expect(screen.queryAllByRole('link', { name: 'Thông báo' })).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Thông báo' })).toBeInTheDocument();
    const nav = screen.getAllByRole('navigation', { name: 'Điều hướng chính' })[0]!;
    expect(within(nav).getByRole('link', { name: /Tìm học liệu/ })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Yêu cầu của tôi/ })).toBeInTheDocument();
    expect(within(nav).getByRole('link', { name: /Bản đồ kiến thức/ })).toHaveAttribute('href', '/student/map');
    expect(within(nav).getAllByRole('link')).toHaveLength(3);
    // TM-04 là bong bóng chat, có ở mọi trang SV.
    expect(screen.getByRole('button', { name: 'Mở trợ lý học liệu' })).toBeInTheDocument();
  });

  it('marks the current link with aria-current=page', () => {
    renderAt('/student/requests');
    const nav = screen.getAllByRole('navigation', { name: 'Điều hướng chính' })[0]!;
    expect(within(nav).getByRole('link', { name: /Yêu cầu của tôi/ })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: /Tìm học liệu/ })).not.toHaveAttribute('aria-current');
  });
});
