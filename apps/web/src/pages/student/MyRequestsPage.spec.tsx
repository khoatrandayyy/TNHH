import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { formatRemaining, MyRequestsPage } from './MyRequestsPage';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const title = (code: string, name: string) => ({ id: code, code, name, author: null });
const base = { requestedAt: '2026-12-02T02:41:00.000Z', awaitingHold: false, copyBarcode: null, holdExpiresAt: null, closedAt: null, position: null, pickupCode: null };
const overview = {
  requests: [
    { ...base, id: 'w', status: 'DangCho', title: title('GT2', 'Giải tích 2'), position: 5 },
    { ...base, id: 'h', status: 'DuocGiu', title: title('GT1', 'Giải tích 1'), copyBarcode: 'GT1-003', pickupCode: '4827', holdExpiresAt: new Date(Date.now() + 47 * 3600e3 + 120e3).toISOString() },
    { ...base, id: 'x', status: 'DaHuy', title: title('DS', 'Đại số'), closedAt: '2026-12-02T03:00:00.000Z' },
  ],
  loans: [{ id: 'l', status: 'DangMuon', title: title('VL', 'Vật lý'), copyBarcode: 'VL-001', borrowedAt: base.requestedAt, dueAt: '2020-01-01T00:00:00.000Z', returnedAt: null, isOverdue: false }],
  quota: { activeHoldsAndLoans: 2, maxActiveHoldsAndLoans: 3, waiting: 1, maxWaitingRequests: 5 },
  pickupLocation: 'Quầy mượn trả, tầng 1',
};

function renderPage() {
  get.mockResolvedValue({ data: overview });
  return render(
    <AntApp>
      <MemoryRouter>
        <MyRequestsPage />
      </MemoryRouter>
    </AntApp>,
  );
}

describe('MyRequestsPage (SV-03/SV-05)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('puts the held copy first with where, until when and time left', async () => {
    renderPage();
    const titles = await screen.findAllByText(/^Giải tích \d$/);
    expect(titles.map((t) => t.textContent)).toEqual(['Giải tích 1', 'Giải tích 2']);
    expect(screen.getByText('Quầy mượn trả, tầng 1')).toBeInTheDocument();
    expect(screen.getByText('Còn 1 ngày 23 giờ')).toBeInTheDocument();
    expect(screen.getByText('#5')).toBeInTheDocument();
    expect(screen.getByText(/4 người đứng trước bạn/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Đang hoạt động (2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Đang mượn (1)' })).toBeInTheDocument();
  });

  it('shows the pickup code and barcode on the held card', async () => {
    renderPage();
    expect(await screen.findByLabelText('Mã nhận sách 4827')).toBeInTheDocument();
  });

  it('flags an overdue loan', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Đang mượn (1)' }));
    expect(await screen.findByText('Quá hạn trả')).toBeInTheDocument();
    expect(screen.getByText(/Bản VL-001/)).toBeInTheDocument();
  });

  it('cancels a hold after a confirm that names the consequence', async () => {
    post.mockResolvedValue({ data: {} });
    renderPage();
    const cancelButtons = await screen.findAllByRole('button', { name: 'Hủy yêu cầu' });
    fireEvent.click(cancelButtons[0]);
    expect(await screen.findByText(/Bản GT1-003 sẽ được chuyển ngay cho người kế tiếp/)).toBeInTheDocument();
    const all = screen.getAllByRole('button', { name: 'Hủy yêu cầu' });
    fireEvent.click(all[all.length - 1]);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/requests/h/cancel'));
    expect(await screen.findByText('Đã hủy yêu cầu')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('formats the time left', () => {
    expect(formatRemaining(0)).toBe('Đã hết hạn');
    expect(formatRemaining(45 * 60e3)).toBe('Còn 45 phút');
    expect(formatRemaining(3 * 3600e3 + 5 * 60e3)).toBe('Còn 3 giờ 5 phút');
  });

  it('cancel opens a danger confirm with the safe button focused', async () => {
    renderPage();
    const cancelButtons = await screen.findAllByRole('button', { name: 'Hủy yêu cầu' });
    fireEvent.click(cancelButtons[0]);
    const dialog = await screen.findByRole('dialog');
    const ok = within(dialog).getByRole('button', { name: 'Hủy yêu cầu' });
    expect(ok).toHaveClass('btn-danger');
    await waitFor(() => expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Giữ yêu cầu' })));
  });

  it('marks the held card for emphasis', async () => {
    renderPage();
    const held = await screen.findByText('Giải tích 1');
    expect(held.closest('.request-card')).toHaveClass('request-card--held');
  });
});
