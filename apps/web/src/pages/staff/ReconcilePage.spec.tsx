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

const c = { id: 'c', fullName: 'Lê Thị C', studentCode: 'SS180003' };
const b = { id: 'b', fullName: 'Phạm Văn B', studentCode: 'SS180002' };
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
    expect(await screen.findByText('Đã chuyển cho Lê Thị C · SS180003')).toBeInTheDocument();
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

  const overdue = {
    loanId: 'loan-1',
    copyBarcode: 'GT1-001',
    title: title('GT1', 'Giải tích 1'),
    student: b,
    dueAt: '2026-11-30T08:00:00.000Z',
    overdueDays: 2,
    lastRemindedAt: null,
  };

  it('"Nhắc trả" reminds the borrower of an overdue loan and shows when (BR-20)', async () => {
    get
      .mockResolvedValueOnce({ data: { ...report, overdueLoans: [overdue] } })
      .mockResolvedValueOnce({ data: { ...report, overdueLoans: [{ ...overdue, lastRemindedAt: '2026-12-02T03:00:00.000Z' }] } });
    post.mockResolvedValue({ data: { loanId: 'loan-1', remindedAt: '2026-12-02T03:00:00.000Z' } });
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Quá hạn trả (1)' }));
    expect(await screen.findByText('Chưa nhắc')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Nhắc trả GT1-001' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/history/loans/loan-1/remind'));
    expect(await screen.findByText('Đã nhắc Phạm Văn B trả GT1-001')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Chưa nhắc')).toBeNull());
  });

  it('says why a reminder was refused (already reminded today)', async () => {
    get.mockResolvedValue({ data: { ...report, overdueLoans: [overdue] } });
    post.mockRejectedValue({ message: 'Hôm nay đã nhắc trả bản GT1-001 rồi. Mai nhắc lại được.' });
    renderPage();
    fireEvent.click(await screen.findByRole('tab', { name: 'Quá hạn trả (1)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Nhắc trả GT1-001' }));
    expect(await screen.findByText('Không nhắc được GT1-001')).toBeInTheDocument();
    expect(screen.getByText('Hôm nay đã nhắc trả bản GT1-001 rồi. Mai nhắc lại được.')).toBeInTheDocument();
  });
});
