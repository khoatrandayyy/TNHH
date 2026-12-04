import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { SearchPage } from './SearchPage';

const get = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  getErrorMessage: () => 'lỗi',
}));

function renderAt(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <SearchPage />
    </MemoryRouter>,
  );
}

describe('SearchPage (SV-01)', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('shows titles with available / total copies and waiting count', async () => {
    get.mockResolvedValue({
      data: {
        query: 'giai tich',
        total: 1,
        items: [{ id: 't1', code: 'GT1', name: 'Giải tích 1', author: 'Nguyễn Đình Trí', availableCopies: 2, totalCopies: 5, waitingCount: 3 }],
      },
    });
    renderAt('/student?q=giai%20tich');
    expect(await screen.findByText('Giải tích 1')).toBeInTheDocument();
    expect(screen.getByText('2 / 5')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/catalog/titles', { params: { q: 'giai tich' } });
  });

  it('says "Không tìm thấy" when nothing matches', async () => {
    get.mockResolvedValue({ data: { query: 'khong ton tai', total: 0, items: [] } });
    renderAt('/student?q=khong%20ton%20tai');
    expect(await screen.findByText('Không tìm thấy “khong ton tai”')).toBeInTheDocument();
  });

  it('wraps very long titles inside the card instead of overflowing', async () => {
    const long = 'GiaiTichNangCaoChoSinhVienNamNhatKhoaCongNgheThongTinVaKyThuatPhanMem2026';
    get.mockResolvedValue({ data: { query: 'x', total: 1, items: [{ id: 't1', code: 'GT1', name: long, author: null, availableCopies: 0, totalCopies: 1, waitingCount: 0 }] } });
    renderAt('/student?q=x');
    expect(await screen.findByText(long)).toHaveClass('title-card__name');
  });

  it('shows an error banner with "Thử lại" when the search fails', async () => {
    get.mockImplementation(() => Promise.reject(new Error('down')));
    renderAt('/student?q=x');
    expect(await screen.findByRole('alert')).toHaveTextContent('lỗi');
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });
});
