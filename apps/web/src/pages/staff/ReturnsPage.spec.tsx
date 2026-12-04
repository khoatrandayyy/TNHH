import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { ReturnsPage } from './ReturnsPage';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const a = { id: 'a', fullName: 'Nguyễn Văn A', studentCode: 'SE180001' };
const b = { id: 'b', fullName: 'Phạm Văn B', studentCode: 'SS180002' };
const title = { id: 't', code: 'GT2', name: 'Giải tích 2' };
const preview = {
  loanId: 'l1',
  copyBarcode: 'GT2-001',
  title,
  student: a,
  borrowedAt: '2026-11-15T03:00:00.000Z',
  dueAt: '2026-11-29T03:00:00.000Z',
  overdue: true,
  overdueDays: 3,
};
const base = { loanId: 'l1', copyBarcode: 'GT2-001', title, student: a, returnedAt: '2026-12-02T02:45:00.000Z', isOverdue: true, overdueDays: 3 };

function renderPage() {
  return render(
    <AntApp>
      <ReturnsPage />
    </AntApp>,
  );
}

function scan(code: string) {
  const input = screen.getByRole('searchbox', { name: 'Mã bản sao' });
  fireEvent.change(input, { target: { value: code } });
  // Máy quét gõ mã + Enter (nhấn rồi nhả phím).
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', keyCode: 13 });
  fireEvent.keyUp(input, { key: 'Enter', code: 'Enter', keyCode: 13 });
}

describe('ReturnsPage (NV-03)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('previews the borrower, due date and overdue flag before recording (BR-11)', async () => {
    get.mockResolvedValue({ data: preview });
    renderPage();
    scan('GT2-001');
    expect(await screen.findByText('Nguyễn Văn A · SE180001')).toBeInTheDocument();
    expect(screen.getByText('Quá hạn 3 ngày')).toBeInTheDocument();
    expect(screen.getByText('Nhấn Enter lần nữa để ghi nhận trả')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/loans/return-lookup', { params: { barcode: 'GT2-001' } });
    expect(post).not.toHaveBeenCalled();
  });

  it('tells staff to put the copy on the hold shelf for the next student (BR-03)', async () => {
    get.mockResolvedValue({ data: preview });
    post.mockResolvedValue({ data: { ...base, next: { kind: 'held', requestId: 'r', student: b, holdExpiresAt: '2026-12-04T02:45:00.000Z' } } });
    renderPage();
    scan('GT2-001');
    fireEvent.click(await screen.findByRole('button', { name: 'Ghi nhận trả' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/loans/return', { barcode: 'GT2-001' }));
    expect(await screen.findByText('Đặt lên kệ giữ cho Phạm Văn B · SS180002')).toBeInTheDocument();
    expect(screen.getByText(/Sinh viên đã được báo/)).toBeInTheDocument();
  });

  it('a second Enter on the same code records the return', async () => {
    get.mockResolvedValue({ data: preview });
    post.mockResolvedValue({ data: { ...base, next: { kind: 'shelf' } } });
    renderPage();
    scan('GT2-001');
    await screen.findByText('Nguyễn Văn A · SE180001');
    scan('gt2-001');
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(await screen.findByText('Đưa về kệ sách')).toBeInTheDocument();
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('shows loading below the search box, not on the Xem button, and ignores a repeated Enter', async () => {
    let finish: (value: unknown) => void = () => undefined;
    get.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderPage();
    scan('GT2-001');
    scan('GT2-001');

    expect(screen.getByRole('status', { name: 'Đang tìm lượt mượn' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xem' })).not.toHaveClass('ant-btn-loading');
    expect(get).toHaveBeenCalledTimes(1);
    expect(post).not.toHaveBeenCalled();

    finish({ data: preview });
    expect(await screen.findByText('Nguyễn Văn A · SE180001')).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: 'Đang tìm lượt mượn' })).not.toBeInTheDocument();
  });

  it('explains why a copy cannot be returned', async () => {
    get.mockRejectedValue(new Error('Bản DS-001 không ở trạng thái Đang mượn (hiện: Sẵn sàng), không ghi nhận trả được'));
    renderPage();
    scan('DS-001');
    expect(await screen.findByText(/không ở trạng thái Đang mượn/)).toBeInTheDocument();
  });

  it('shows the result as a big instruction panel and never two orange buttons', async () => {
    get.mockResolvedValue({ data: preview });
    post.mockResolvedValue({ data: { ...base, next: { kind: 'held', requestId: 'r', student: b, holdExpiresAt: '2026-12-04T02:45:00.000Z' } } });
    renderPage();
    scan('GT2-001');
    await screen.findByText('Nguyễn Văn A · SE180001');
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận trả' }));
    const instruction = await screen.findByText('Đặt lên kệ giữ cho Phạm Văn B · SS180002');
    expect(instruction.closest('.return-result')).not.toBeNull();
    expect(instruction).toHaveClass('return-result__title');
  });
});
