import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { StudentSearchPage } from './StudentSearchPage';

const get = vi.fn();
const post = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args), post: (...args: unknown[]) => post(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const quota = { activeHoldsAndLoans: 1, maxActiveHoldsAndLoans: 3, waiting: 2, maxWaitingRequests: 5 };
const base = { author: null, totalCopies: 2 };
const items = [
  { ...base, id: 't1', code: 'GT1', name: 'Giải tích 1', availableCopies: 1, waitingCount: 0 },
  { ...base, id: 't2', code: 'GT2', name: 'Giải tích 2', availableCopies: 0, waitingCount: 4 },
  { ...base, id: 't3', code: 'DS', name: 'Đại số', availableCopies: 0, waitingCount: 2, mine: { request: { id: 'r', status: 'DangCho', position: 2 }, borrowing: false } },
  { ...base, id: 't4', code: 'VL', name: 'Vật lý', availableCopies: 0, waitingCount: 0, mine: { request: { id: 'r2', status: 'DuocGiu', position: null }, borrowing: false } },
  { ...base, id: 't5', code: 'HH', name: 'Hoá học', availableCopies: 1, waitingCount: 0, mine: { request: null, borrowing: true } },
];

function renderPage() {
  get.mockImplementation(async (url: string) => {
    if (url === '/requests/quota') return { data: quota };
    if (url === '/recommendations/next-term') return { data: { hasUpcoming: false, reviewThreshold: 6.5, groups: [] } };
    return { data: { query: '', total: items.length, items } };
  });
  return render(
    <AntApp>
      <MemoryRouter initialEntries={['/student']}>
        <StudentSearchPage />
      </MemoryRouter>
    </AntApp>,
  );
}

describe('StudentSearchPage (SV-02)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('shows the next-term block on the home page before any search', async () => {
    renderPage();
    expect(await screen.findByText('Chưa có lộ trình kỳ tới')).toBeInTheDocument();
  });

  it('shows the right action for each title and the quota line', async () => {
    renderPage();
    expect(await screen.findByRole('button', { name: 'Gửi yêu cầu' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xếp hàng chờ' })).toBeInTheDocument();
    expect(screen.getByText('Bạn đang chờ · vị trí 2')).toBeInTheDocument();
    expect(screen.getByText('Đã có bản giữ cho bạn')).toBeInTheDocument();
    expect(screen.getByText('Bạn đang mượn')).toBeInTheDocument();
    expect(await screen.findByText('1/3')).toBeInTheDocument();
  });

  it('confirms, sends the request and reports the queue position', async () => {
    post.mockResolvedValue({ data: { request: { position: 5, awaitingHold: false }, quota } });
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Xếp hàng chờ' }));
    expect(await screen.findByText(/Bạn sẽ đứng ở vị trí 5/)).toBeInTheDocument();
    const dialogButtons = screen.getAllByRole('button', { name: 'Xếp hàng chờ' });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);
    await waitFor(() => expect(post).toHaveBeenCalledWith('/requests', { titleId: 't2' }));
    expect(await screen.findByText('Đã vào hàng chờ · vị trí 5')).toBeInTheDocument();
  });

  it('shows the server reason when the request is refused', async () => {
    post.mockRejectedValue(new Error('Bạn đã có 5 yêu cầu đang chờ'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Gửi yêu cầu' }));
    const dialogButtons = await screen.findAllByRole('button', { name: 'Gửi yêu cầu' });
    fireEvent.click(dialogButtons[dialogButtons.length - 1]);
    expect(await screen.findByText('Không gửi được yêu cầu')).toBeInTheDocument();
    expect(screen.getByText('Bạn đã có 5 yêu cầu đang chờ')).toBeInTheDocument();
  });

  it('has no orange button on the results and uses navy for "Gửi yêu cầu"', async () => {
    renderPage();
    const send = await screen.findByRole('button', { name: 'Gửi yêu cầu' });
    expect(send).toHaveClass('btn-navy');
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(0);
  });

  it('confirm sheet shows the big queue position and one orange "Xếp hàng chờ"', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: 'Xếp hàng chờ' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Xếp hàng chờ “Giải tích 2”?')).toBeInTheDocument();
    expect(within(dialog).getByText('#5')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Để sau' })).toBeInTheDocument();
    const ok = within(dialog).getByRole('button', { name: 'Xếp hàng chờ' });
    expect(ok).toHaveClass('ant-btn-primary');
  });

  it('shows "Đọc bản mềm" beside waitlist button only when no copy is available and softCopyUrl exists (TM-01, BR-14)', async () => {
    get.mockImplementation(async (url: string) => {
      if (url === '/requests/quota') return { data: quota };
      if (url === '/recommendations/next-term') return { data: { hasUpcoming: false, reviewThreshold: 6.5, groups: [] } };
      return {
        data: {
          query: '',
          total: 2,
          items: [
            { ...base, id: 't-soft-avail', code: 'S1', name: 'Còn bản cứng', availableCopies: 1, waitingCount: 0, softCopyUrl: 'https://dt06.test/s1.pdf' },
            { ...base, id: 't-soft-out', code: 'S2', name: 'Hết bản cứng', availableCopies: 0, waitingCount: 1, softCopyUrl: 'https://dt06.test/s2.pdf' },
          ],
        },
      };
    });
    render(
      <AntApp>
        <MemoryRouter initialEntries={['/student']}>
          <StudentSearchPage />
        </MemoryRouter>
      </AntApp>,
    );
    const links = await screen.findAllByRole('link', { name: /Đọc bản mềm/ });
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute('href', 'https://dt06.test/s2.pdf');
    expect(links[0]).toHaveAttribute('target', '_blank');
    expect(links[0]).toHaveAttribute('rel', 'noopener noreferrer');
  });
});
