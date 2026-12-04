import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { HistoryLookupPage } from './HistoryLookupPage';

const get = vi.fn();
vi.mock('../../lib/api', () => ({
  api: { get: (...args: unknown[]) => get(...args) },
  getErrorMessage: (err: { message?: string }) => err.message ?? 'lỗi',
}));

const titleDetail = {
  title: { id: 't-1', code: 'GT2', name: 'Giải tích 2', author: 'Nguyễn Đình Trí' },
  copies: [
    {
      id: 'c-1',
      barcode: 'GT2-001',
      status: 'DangGiu',
      holder: {
        kind: 'HOLD',
        until: '2026-12-04T02:30:00.000Z',
        user: { id: 'u-1', fullName: 'Nguyễn Văn A', studentCode: 'SE180001', email: 'sv.a@dt06.test' },
      },
    },
  ],
  waitlist: [
    {
      position: 1,
      requestId: 'r-2',
      requestedAt: '2026-12-03T02:00:00.000Z',
      user: { id: 'u-2', fullName: 'Trần Thị B', studentCode: 'SS180002', email: 'sv.b@dt06.test' },
    },
  ],
};

const copyTimeline = {
  mode: 'copy',
  subjectLabel: 'GT2-001',
  subjectSub: 'Giải tích 2 · Đang giữ',
  events: [
    {
      id: 'e-1',
      entityType: 'BorrowRequest',
      entityId: 'r-1',
      action: 'HOLD_ASSIGNED',
      fromStatus: 'Đang chờ',
      toStatus: 'Được giữ',
      actorType: 'SYSTEM',
      actorName: 'Hệ thống',
      actorRole: null,
      summary: 'Giữ bản cho sinh viên · “Giải tích 2” · bản GT2-001 · SV SE180001 (Nguyễn Văn A)',
      createdAt: '2026-12-03T02:10:00.000Z',
    },
  ],
};

describe('HistoryLookupPage (NV-05)', () => {
  beforeEach(() => {
    get.mockReset();
  });

  it('looks up title copies, waitlist and copy timeline', async () => {
    get
      .mockResolvedValueOnce({ data: { query: 'Giải tích 2', total: 1, items: [{ id: 't-1', code: 'GT2', name: 'Giải tích 2', author: null, availableCopies: 0, totalCopies: 1, waitingCount: 1 }] } })
      .mockResolvedValueOnce({ data: titleDetail })
      .mockResolvedValueOnce({ data: copyTimeline });

    render(
      <MemoryRouter>
        <HistoryLookupPage />
      </MemoryRouter>,
    );

    const input = screen.getByLabelText('Tên đầu sách (VD: Giải tích 1)');
    fireEvent.change(input, { target: { value: 'Giải tích 2' } });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu/ }));

    expect(await screen.findByText('GT2-001')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn Văn A (SE180001)')).toBeInTheDocument();
    expect(screen.getByText('Trần Thị B · SS180002')).toBeInTheDocument();
    expect(await screen.findByText('Dòng thời gian · GT2-001')).toBeInTheDocument();
    expect(screen.getByText('Đang chờ → Được giữ')).toBeInTheDocument();
  });

  it('switches to Sinh viên mode and queries student timeline', async () => {
    get.mockResolvedValueOnce({
      data: {
        mode: 'student',
        subjectLabel: 'Nguyễn Văn A (SE180001)',
        subjectSub: 'sv.a@dt06.test · Bỏ lỡ: 1 lần',
        events: copyTimeline.events,
      },
    });

    render(
      <MemoryRouter>
        <HistoryLookupPage />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByText('Sinh viên'));
    const input = screen.getByLabelText('Mã SV hoặc email (VD: SE180001)');
    fireEvent.change(input, { target: { value: 'SE180001' } });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu/ }));

    await waitFor(() =>
      expect(get).toHaveBeenCalledWith('/history-lookup/timeline', { params: { mode: 'student', q: 'SE180001' } }),
    );
    expect(await screen.findByText('Dòng thời gian · Nguyễn Văn A (SE180001)')).toBeInTheDocument();
  });

  it('marks the selected copy and never uses the orange CTA colour for status or search', async () => {
    get
      .mockResolvedValueOnce({ data: { query: 'Giải tích 2', total: 1, items: [{ id: 't-1', code: 'GT2', name: 'Giải tích 2', author: null, availableCopies: 0, totalCopies: 1, waitingCount: 1 }] } })
      .mockResolvedValueOnce({ data: titleDetail })
      .mockResolvedValueOnce({ data: copyTimeline });
    render(
      <MemoryRouter>
        <HistoryLookupPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Tên đầu sách (VD: Giải tích 1)'), { target: { value: 'Giải tích 2' } });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu/ }));
    await screen.findByText('Dòng thời gian · GT2-001');
    expect(screen.getByText('GT2-001').closest('tr')).toHaveAttribute('aria-selected', 'true');
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(0);
    expect(document.querySelector('[style*="rgb(242, 165, 65)"]')).toBeNull();
  });

  it('shows the reference tag for waiters studying a related course (TM-05, BR-19)', async () => {
    get
      .mockResolvedValueOnce({ data: { query: 'Giải tích 2', total: 1, items: [{ id: 't-1', code: 'GT2', name: 'Giải tích 2', author: null, availableCopies: 0, totalCopies: 1, waitingCount: 1 }] } })
      .mockResolvedValueOnce({
        data: {
          ...titleDetail,
          waitlist: [{ ...titleDetail.waitlist[0], isStudyingRelatedCourse: true }],
        },
      })
      .mockResolvedValueOnce({ data: copyTimeline });

    render(
      <MemoryRouter>
        <HistoryLookupPage />
      </MemoryRouter>,
    );
    fireEvent.change(screen.getByLabelText('Tên đầu sách (VD: Giải tích 1)'), { target: { value: 'Giải tích 2' } });
    fireEvent.click(screen.getByRole('button', { name: /Tra cứu/ }));
    expect(await screen.findByText('Đang học môn liên quan kỳ này')).toBeInTheDocument();
  });
});
