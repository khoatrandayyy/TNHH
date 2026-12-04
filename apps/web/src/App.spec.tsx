import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { App } from './App';
import { AuthContext } from './auth/auth-context';

vi.mock('./lib/api', () => ({
  api: { get: () => Promise.resolve({ data: { items: [], unreadCount: 0 } }), post: vi.fn(), patch: vi.fn() },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));
vi.mock('./lib/supabase', () => ({
  supabase: { channel: () => ({ on() { return this; }, subscribe() { return this; } }), removeChannel: vi.fn() },
}));

describe('App student routes', () => {
  it('renders NotificationsPage at /student/notifications', async () => {
    render(
      <AuthContext.Provider
        value={{
          status: 'authenticated',
          profile: { id: 'a', email: 'a@x', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' },
          signIn: vi.fn(),
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/student/notifications']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(await screen.findByRole('heading', { name: 'Thông báo' })).toBeInTheDocument();
  });

  it('sends the old /student/chat link to the student home with the assistant open', async () => {
    render(
      <AuthContext.Provider
        value={{
          status: 'authenticated',
          profile: { id: 'a', email: 'a@x', fullName: 'Nguyễn Văn A', role: 'SV', studentCode: 'SE180001' },
          signIn: vi.fn(),
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/student/chat']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    expect(await screen.findByRole('dialog', { name: 'Trợ lý học liệu' })).toBeInTheDocument();
  });
});
