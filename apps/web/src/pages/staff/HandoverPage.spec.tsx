import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { HandoverPage } from './HandoverPage';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const student = { id: 'a', fullName: 'Nguyễn Văn A', studentCode: 'SV001', email: 'sv.a@dt06.test' };
const lookup = {
  student,
  holds: [
    { requestId: 'r1', title: { id: 't1', code: 'GT1', name: 'Giải tích 1' }, copyBarcode: 'GT1-003', holdExpiresAt: '2026-12-04T02:30:00.000Z', expired: false },
    { requestId: 'r2', title: { id: 't2', code: 'VL', name: 'Vật lý đại cương' }, copyBarcode: 'VLDC-001', holdExpiresAt: '2026-12-01T02:30:00.000Z', expired: true },
  ],
  dueAtIfNow: '2026-12-16T02:30:00.000Z',
};

function renderPage() {
  return render(
    <AntApp>
      <HandoverPage />
    </AntApp>,
  );
}

async function scan(code: string) {
  const input = screen.getByRole('searchbox', { name: 'Mã sinh viên hoặc mã bản sao' });
  fireEvent.change(input, { target: { value: code } });
  fireEvent.keyDown(input, { key: 'Enter', code: 'Enter', keyCode: 13 });
}

describe('HandoverPage (NV-02)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('shows the student holds, locks the expired one and preselects the rest', async () => {
    get.mockResolvedValue({ data: lookup });
    renderPage();
    await scan('SV001');
    expect(await screen.findByText('Nguyễn Văn A · SV001')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/loans/holds-lookup', { params: { q: 'SV001' } });
    expect(screen.getByText('Không bàn giao được (BR-10)')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Chọn VLDC-001' })).toBeDisabled();
    expect(screen.getByRole('checkbox', { name: 'Chọn GT1-003' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Bàn giao 1 cuốn' })).toBeEnabled();
  });

  it('hands over the selected copy and clears the form', async () => {
    get.mockResolvedValue({ data: lookup });
    post.mockResolvedValue({
      data: { loanId: 'l1', requestId: 'r1', copyBarcode: 'GT1-003', dueAt: '2026-12-16T02:30:00.000Z', student, title: lookup.holds[0].title },
    });
    renderPage();
    await scan('SV001');
    fireEvent.click(await screen.findByRole('button', { name: 'Bàn giao 1 cuốn' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/loans/handover', { requestId: 'r1', studentId: 'a', barcode: 'GT1-003' }));
    expect(await screen.findByText('Đã bàn giao GT1-003 cho Nguyễn Văn A')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Nguyễn Văn A · SV001')).not.toBeInTheDocument());
  });

  it('shows why nothing was found', async () => {
    get.mockRejectedValue(new Error('Không tìm thấy sinh viên hoặc bản sao đang giữ “X”'));
    renderPage();
    await scan('X');
    expect(await screen.findByText(/Không tìm thấy sinh viên hoặc bản sao đang giữ/)).toBeInTheDocument();
  });

  it('has exactly one orange button and marks the locked row with an error tag', async () => {
    get.mockResolvedValue({ data: lookup });
    renderPage();
    await scan('SV001');
    await screen.findByText('Nguyễn Văn A · SV001');
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(1);
    expect(screen.getByText('Quá hạn giữ').parentElement).toHaveStyle({ color: 'rgb(180, 35, 24)' });
  });
});
