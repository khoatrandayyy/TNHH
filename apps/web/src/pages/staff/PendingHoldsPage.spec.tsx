import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { PendingHoldsPage } from './PendingHoldsPage';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const items = [
  {
    requestId: 'r1',
    requestedAt: '2026-12-02T02:41:00.000Z',
    position: 1,
    student: { id: 'a', fullName: 'Nguyễn Văn A', studentCode: 'SV001' },
    title: { id: 't1', code: 'GT1', name: 'Giải tích 1' },
    copies: [
      { id: 'c1', barcode: 'GT1-001', status: 'SanSang' },
      { id: 'c2', barcode: 'GT1-002', status: 'ChoVeKe' },
    ],
  },
  {
    requestId: 'r2',
    requestedAt: '2026-12-02T03:00:00.000Z',
    position: 1,
    student: { id: 'b', fullName: 'Phạm Văn B', studentCode: 'SV002' },
    title: { id: 't2', code: 'TRR', name: 'Toán rời rạc' },
    copies: [{ id: 'c3', barcode: 'TRR-002', status: 'SanSang' }],
  },
];

function renderPage() {
  return render(
    <AntApp>
      <PendingHoldsPage />
    </AntApp>,
  );
}

describe('PendingHoldsPage (NV-01)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('lists the queue heads in order with their free copies', async () => {
    get.mockResolvedValue({ data: items });
    renderPage();
    expect(await screen.findByText('Giải tích 1')).toBeInTheDocument();
    expect(screen.getByText('Sẵn sàng: GT1-001 · Chờ về kệ: GT1-002')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn A')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Giữ bản' })).toHaveLength(2);
    expect(get).toHaveBeenCalledWith('/holds/pending');
  });

  it('holds the suggested copy and reloads the list', async () => {
    get.mockResolvedValueOnce({ data: items }).mockResolvedValueOnce({ data: [items[1]] });
    post.mockResolvedValue({
      data: { requestId: 'r1', copyBarcode: 'GT1-001', holdExpiresAt: '2026-12-04T02:41:00.000Z', student: items[0].student, title: items[0].title },
    });
    renderPage();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Giữ bản' }))[0]);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/holds/assign', { requestId: 'r1', barcode: 'GT1-001' }));
    expect(await screen.findByText('Đã giữ GT1-001 cho Nguyễn Văn A')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Giải tích 1')).not.toBeInTheDocument());
  });

  it('shows the conflict message when someone else took the copy (BR-01)', async () => {
    get.mockResolvedValue({ data: items });
    post.mockRejectedValue(new Error('Bản GT1-001 vừa được người khác giữ hoặc đang mượn. Chọn bản khác.'));
    renderPage();
    fireEvent.click((await screen.findAllByRole('button', { name: 'Giữ bản' }))[0]);
    expect(await screen.findByText('Không giữ được bản')).toBeInTheDocument();
    expect(screen.getByText(/vừa được người khác giữ/)).toBeInTheDocument();
    await waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  });

  it('says so when there is nothing to hold', async () => {
    get.mockResolvedValue({ data: [] });
    renderPage();
    expect(await screen.findByText('Chưa có việc cần giữ bản')).toBeInTheDocument();
  });
});
