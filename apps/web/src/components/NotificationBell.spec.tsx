import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { NotificationItem } from '@dt06/shared';
import { NotificationsContext, type NotificationsContextValue } from '../notifications/notifications-context';
import { NotificationBell } from './NotificationBell';

const makeItem = (i: number, readAt: string | null = null): NotificationItem => ({
  id: `n-${i}`,
  type: 'HOLD_READY',
  title: `Thông báo số ${i}`,
  body: `Nội dung ${i}`,
  payload: null,
  readAt,
  emailStatus: 'SENT',
  createdAt: `2026-12-03T0${i}:00:00.000Z`,
});

describe('NotificationBell', () => {
  it('shows unread badge, caps popover at 5 latest, and marks item read on click', async () => {
    const items = [1, 2, 3, 4, 5, 6].map((i) => makeItem(i, i > 2 ? '2026-12-03T01:00:00.000Z' : null));
    const ctx: NotificationsContextValue = {
      items,
      unreadCount: 2,
      loading: false,
      error: null,
      reload: vi.fn(),
      markRead: vi.fn().mockResolvedValue(undefined),
      markAllRead: vi.fn().mockResolvedValue(undefined),
    };

    render(
      <NotificationsContext.Provider value={ctx}>
        <MemoryRouter initialEntries={['/student']}>
          <Routes>
            <Route path="/student" element={<NotificationBell />} />
            <Route path="/student/requests" element={<div>Trang yêu cầu</div>} />
            <Route path="/student/notifications" element={<div>Tất cả thông báo</div>} />
          </Routes>
        </MemoryRouter>
      </NotificationsContext.Provider>,
    );

    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thông báo, 2 chưa đọc' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thông báo, 2 chưa đọc' }));

    expect(await screen.findByText('Thông báo số 1')).toBeInTheDocument();
    expect(screen.getByText('Thông báo số 5')).toBeInTheDocument();
    expect(screen.queryByText('Thông báo số 6')).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Thông báo số 1'));
    await waitFor(() => expect(ctx.markRead).toHaveBeenCalledWith('n-1'));
    expect(await screen.findByText('Trang yêu cầu')).toBeInTheDocument();
  });
});
