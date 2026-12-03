import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { CatalogPage } from './CatalogPage';

const get = vi.fn();
const post = vi.fn();
const patch = vi.fn();
vi.mock('../../lib/api', () => ({
  api: {
    get: (...args: unknown[]) => get(...args),
    post: (...args: unknown[]) => post(...args),
    patch: (...args: unknown[]) => patch(...args),
  },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const gt1 = { id: 't1', code: 'GT1', name: 'Giải tích 1', author: 'Nguyễn Đình Trí', availableCopies: 0, totalCopies: 5, waitingCount: 2 };
const list = { query: '', total: 1, items: [gt1] };

function renderPage() {
  return render(
    <AntApp>
      <CatalogPage />
    </AntApp>,
  );
}

describe('CatalogPage (NV-06)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
    patch.mockReset();
    get.mockImplementation(async (url: string) => (url.endsWith('/next-barcodes') ? { data: ['GT1-006'] } : { data: list }));
  });

  it('lists titles with their number of copies', async () => {
    renderPage();
    expect(await screen.findByText('Giải tích 1')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Đình Trí')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Sửa|Xóa/ })).not.toBeInTheDocument();
  });

  it('previews the code to be created and adds the copy, mentioning the new hold work (BR-04)', async () => {
    post.mockResolvedValue({ data: { title: { id: 't1', code: 'GT1', name: 'Giải tích 1' }, barcodes: ['GT1-006'], pendingHolds: 1 } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm bản sao' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Mã sẽ tạo: GT1-006')).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm 1 bản' }));
    await waitFor(() => expect(post).toHaveBeenCalledWith('/catalog/titles/t1/copies', { count: 1 }));
    expect(await screen.findByText('Đã thêm 1 bản Giải tích 1')).toBeInTheDocument();
    expect(screen.getByText(/Có 1 yêu cầu mới ở “Cần giữ bản”/)).toBeInTheDocument();
  });

  it('adds a title and shows the duplicate-code error from the API', async () => {
    post.mockRejectedValueOnce(new Error('Mã đầu sách GT1 đã có'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Thêm đầu sách/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Mã đầu sách'), { target: { value: 'GT1' } });
    fireEvent.change(within(dialog).getByLabelText('Tên đầu sách'), { target: { value: 'Giải tích 1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thêm đầu sách' }));
    expect(await within(dialog).findByText('Mã đầu sách GT1 đã có')).toBeInTheDocument();
    expect(post).toHaveBeenCalledWith('/catalog/titles', { code: 'GT1', name: 'Giải tích 1', author: undefined });
  });

  it('keeps one orange button on the page and a navy confirm in the add-copies dialog', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Thêm bản sao' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByRole('button', { name: 'Thêm 1 bản' })).not.toHaveClass('ant-btn-primary');
    expect(within(dialog).getByRole('button', { name: 'Thêm 1 bản' })).toHaveClass('btn-navy');
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(1);
  });

  it('opens the soft-copy dialog and saves a valid URL via PATCH (TM-01)', async () => {
    patch.mockResolvedValue({ data: { id: 't1', code: 'GT1', name: 'Giải tích 1', softCopyUrl: 'https://dt06.test/gt1.pdf' } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: /Bản mềm/ }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('URL bản mềm'), { target: { value: 'https://dt06.test/gt1.pdf' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Lưu link bản mềm' }));
    await waitFor(() => expect(patch).toHaveBeenCalledWith('/catalog/titles/t1/soft-copy', { softCopyUrl: 'https://dt06.test/gt1.pdf' }));
  });
});
