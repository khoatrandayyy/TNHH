import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { StaffLayout } from './StaffLayout';

const get = vi.fn();
vi.mock('../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));
vi.mock('../auth/auth-context', () => ({
  useAuth: () => ({ profile: { fullName: 'Phạm Thủ Thư', role: 'NV', studentCode: null }, signOut: vi.fn() }),
}));

function renderStaff() {
  return render(
    <MemoryRouter initialEntries={['/staff']}>
      <Routes>
        <Route path="/staff" element={<StaffLayout />}>
          <Route index element={<div>Trang chủ NV</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

const mockCounts = (pending: unknown, reshelve: unknown) =>
  get.mockImplementation((url: string) => {
    if (url === '/holds/pending') return pending instanceof Error ? Promise.reject(pending) : Promise.resolve({ data: pending });
    if (url === '/history/reconciliation')
      return reshelve instanceof Error ? Promise.reject(reshelve) : Promise.resolve({ data: { reshelve } });
    return Promise.reject(new Error('unexpected ' + url));
  });

describe('StaffLayout', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('shows pending and reshelve counts as badges, and no bell', async () => {
    mockCounts([{}, {}, {}], [{}, {}]);
    renderStaff();
    const holds = screen.getByRole('menuitem', { name: /Cần giữ bản/ });
    const recon = screen.getByRole('menuitem', { name: /Đối chiếu/ });
    await waitFor(() => expect(within(holds).getByText('3')).toBeInTheDocument());
    expect(within(recon).getByText('2')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Thông báo' })).not.toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/history/reconciliation', { params: { from: expect.any(String), to: expect.any(String) } });
  });

  it('shows no badge and no alert when both requests fail', async () => {
    mockCounts(new Error('x'), new Error('y'));
    renderStaff();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(within(screen.getByRole('menuitem', { name: /Cần giữ bản/ })).queryByText(/^\d+$/)).toBeNull();
  });

  it('shows no badge for zero', async () => {
    mockCounts([], []);
    renderStaff();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
    expect(within(screen.getByRole('menuitem', { name: /Cần giữ bản/ })).queryByText('0')).toBeNull();
    expect(within(screen.getByRole('menuitem', { name: /Đối chiếu/ })).queryByText('0')).toBeNull();
  });
});
