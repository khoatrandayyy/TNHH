import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App as AntApp } from 'antd';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { NotificationItem } from '@dt06/shared';
import { NotificationsContext, type NotificationsContextValue } from '../../notifications/notifications-context';
import { NotificationsPage } from './NotificationsPage';

const get = vi.fn();
vi.mock('../../lib/api', () => ({ api: { get: (...args: unknown[]) => get(...args) } }));
const overview = (requests: unknown[]) => ({ data: { requests, loans: [], quota: { activeHoldsAndLoans: 0, maxActiveHoldsAndLoans: 3, waiting: 0, maxWaitingRequests: 5 }, pickupLocation: 'Quầy' } });

const sampleItems: NotificationItem[] = [
  {
    id: 'n-1',
    type: 'HOLD_READY',
    title: 'Đã có bản giữ cho “Giải tích 1”',
    body: 'Mã bản GT1-001 · nhận tại Quầy 1 trước 04/12/2026 09:30.',
    payload: { copyBarcode: 'GT1-001' },
    readAt: null,
    emailStatus: 'SENT',
    createdAt: '2026-12-03T02:30:00.000Z',
  },
  {
    id: 'n-2',
    type: 'HOLD_EXPIRED',
    title: 'Đã quá hạn nhận “Vật lý đại cương”',
    body: 'Lượt giữ bản của bạn đã hết hạn.',
    payload: null,
    readAt: '2026-12-02T08:00:00.000Z',
    emailStatus: 'SENT',
    createdAt: '2026-12-02T07:00:00.000Z',
  },
];

function renderWithCtx(overrides: Partial<NotificationsContextValue> = {}) {
  const ctx: NotificationsContextValue = {
    items: sampleItems,
    unreadCount: 1,
    loading: false,
    error: null,
    reload: vi.fn(),
    markRead: vi.fn().mockResolvedValue(undefined),
    markAllRead: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
  return {
    ctx,
    ...render(
      <AntApp>
        <NotificationsContext.Provider value={ctx}>
          <MemoryRouter initialEntries={['/student/notifications']}>
            <Routes>
              <Route path="/student/notifications" element={<NotificationsPage />} />
              <Route path="/student/requests" element={<div>Trang yêu cầu của tôi</div>} />
            </Routes>
          </MemoryRouter>
        </NotificationsContext.Provider>
      </AntApp>,
    ),
  };
}

describe('NotificationsPage (SV-04)', () => {
  beforeEach(() => get.mockReset().mockResolvedValue(overview([])));

  it('shows the barcode only for a pickup code that is still valid', async () => {
    get.mockResolvedValue(overview([{ id: 'r-live', status: 'DuocGiu', pickupCode: '4827' }]));
    const hold = (id: string, requestId: string, code: string): NotificationItem => ({
      id,
      type: 'HOLD_READY',
      title: `Đã có bản giữ (${code})`,
      body: `Mã nhận sách: ${code}.`,
      payload: { requestId, pickupCode: code },
      readAt: null,
      emailStatus: 'SENT',
      createdAt: '2026-12-03T02:30:00.000Z',
    });
    renderWithCtx({ items: [hold('n-live', 'r-live', '4827'), hold('n-old', 'r-old', '1111')] });
    expect(await screen.findByLabelText('Mã nhận sách 4827')).toBeInTheDocument();
    expect(screen.getByText('Mã 1111 đã hết hiệu lực')).toBeInTheDocument();
  });

  it('renders unread and read notifications and marks all read on click', async () => {
    const { ctx } = renderWithCtx();
    expect(screen.getByText('Đã có bản giữ cho “Giải tích 1”')).toBeInTheDocument();
    expect(screen.getByText('Đã quá hạn nhận “Vật lý đại cương”')).toBeInTheDocument();
    expect(screen.getByLabelText('Chưa đọc')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã đọc tất cả' }));
    await waitFor(() => expect(ctx.markAllRead).toHaveBeenCalledTimes(1));
  });

  it('marks unread notification as read and navigates to /student/requests', async () => {
    const { ctx } = renderWithCtx();
    const viewButtons = screen.getAllByRole('button', { name: 'Xem yêu cầu' });
    fireEvent.click(viewButtons[0]);

    await waitFor(() => expect(ctx.markRead).toHaveBeenCalledWith('n-1'));
    expect(await screen.findByText('Trang yêu cầu của tôi')).toBeInTheDocument();
  });

  it('shows empty state when there are no notifications', () => {
    renderWithCtx({ items: [], unreadCount: 0 });
    expect(screen.getByText('Bạn chưa có thông báo nào')).toBeInTheDocument();
  });

  it('flags unread items and has no orange button', () => {
    renderWithCtx();
    const unread = screen.getByText('Đã có bản giữ cho “Giải tích 1”').closest('[data-unread]');
    expect(unread).toHaveAttribute('data-unread', 'true');
    expect(document.querySelectorAll('.ant-btn-primary')).toHaveLength(0);
  });
});
