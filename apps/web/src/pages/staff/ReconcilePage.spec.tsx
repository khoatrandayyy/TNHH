import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { StaffCountsContext } from '../../layouts/staff-counts';
import { ReconcilePage } from './ReconcilePage';

const refresh = vi.fn();

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const c = { id: 'c', fullName: 'Lê Thị C', studentCode: 'SV003' };
const b = { id: 'b', fullName: 'Phạm Văn B', studentCode: 'SV002' };
const title = (code: string, name: string) => ({ id: code, code, name });
const report = {
  from: '2026-12-01T00:00:00.000Z',
  to: '2026-12-02T00:00:00.000Z',
  reshelve: [
    {
      copyId: 'copy-1',
      barcode: 'BTGT-002',
      title: title('BTGT', 'Bài tập Giải tích'),
      lastEnded: { requestId: 'r1', status: 'QuaHanNhan', student: c, closedAt: '2026-12-02T01:00:00.000Z' },
    },
  ],
  endedHolds: [
    { requestId: 'r1', status: 'QuaHanNhan', student: c, title: title('BTGT', 'Bài tập Giải tích'), copyBarcode: 'BTGT-002', closedAt: '2026-12-02T01:00:00.000Z', outcome: { kind: 'shelf' } },
    { requestId: 'r2', status: 'DaHuy', student: b, title: title('TRR', 'Toán rời rạc'), copyBarcode: 'TRR-001', closedAt: '2026-12-01T08:20:00.000Z', outcome: { kind: 'held', student: c } },
  ],
  overdueLoans: [],
};

function renderPage() {
  return render(
    <AntApp>
      <ReconcilePage />
    </AntApp>,
  );
}

describe('ReconcilePage (NV-04)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('opens on the copies waiting to be reshelved, with the reason', async () => {
    get.mockResolvedValue({ data: report });
    renderPage();
    expect(await screen.findByText('BTGT-002')).toBeInTheDocument();
    expect(screen.getByText('Quá hạn nhận · Lê Thị C')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Chờ về kệ (1)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Giữ đã kết thúc (2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Quá hạn trả (0)' })).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/history/reconciliation', { params: { from: expect.any(String), to: expect.any(String) } });
  });

  it('shows what the system did with each ended hold', async () => {
    get.mockResolvedValue({ data: report });
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Giữ đã kết thúc (2)' }));
    expect(await screen.findByText('Đã chuyển cho Lê Thị C · SV003')).toBeInTheDocument();
    expect(screen.getByText('Chờ về kệ', { selector: 'td' })).toBeInTheDocument();
  });

  it('"Đã cất về kệ" shelves the copy and reloads', async () => {
    get.mockResolvedValueOnce({ data: report }).mockResolvedValueOnce({ data: { ...report, reshelve: [] } });
    post.mockResolvedValue({ data: { copyId: 'copy-1', barcode: 'BTGT-002', status: 'SanSang' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Đã cất về kệ' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/history/copies/copy-1/shelve'));
    expect(await screen.findByText('Đã cất BTGT-002 về kệ')).toBeInTheDocument();
    expect(await screen.findByText('Không có bản nào chờ về kệ')).toBeInTheDocument();
  });

  it('has no orange button, no undo, and refreshes the sidebar counts after shelving', async () => {
    get.mockResolvedValueOnce({ data: report }).mockResolvedValueOnce({ data: { ...report, reshelve: [] } });
    post.mockResolvedValue({ data: { copyId: 'copy-1', barcode: 'BTGT-002', status: 'SanSang' } });
    render(
      <AntApp>
        <StaffCountsContext.Provider value={{ pending: null, reshelve: null, refresh }}>
          <ReconcilePage />
        </StaffCountsContext.Provider>
      </AntApp>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Đã cất về kệ' }));
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(0);
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(await screen.findByText('Không có bản nào chờ về kệ')).toBeInTheDocument();
    expect(screen.queryByText(/Hoàn tác/)).toBeNull();
  });
});
