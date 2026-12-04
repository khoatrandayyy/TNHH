import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import type { EmailDeliveryStatus, NotificationItem, NotificationsOverview } from '@dt06/shared';
import { useAuth } from '../auth/auth-context';
import { api, getErrorMessage } from '../lib/api';
import { useNotify } from '../lib/notify';
import { supabase } from '../lib/supabase';
import { NotificationsContext } from './notifications-context';

interface RealtimeNotificationRow {
  id: string;
  user_id: string;
  type: string;
  title: string;
  body: string;
  payload: Record<string, unknown> | null;
  read_at: string | null;
  email_status: EmailDeliveryStatus;
  created_at: string;
}

function fromRealtimeRow(row: RealtimeNotificationRow): NotificationItem {
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    payload: row.payload && typeof row.payload === 'object' ? row.payload : null,
    readAt: row.read_at,
    emailStatus: row.email_status,
    createdAt: row.created_at,
  };
}

/**
 * Nạp danh sách thông báo qua REST API và lắng nghe Supabase Realtime (RLS: SV chỉ nhận tin của mình).
 */
export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { profile } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(() => {
    if (!profile) return;
    api
      .get<NotificationsOverview>('/notifications')
      .then((res) => {
        setItems(res.data.items);
        setUnreadCount(res.data.unreadCount);
        setError(null);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [profile]);

  const reload = useCallback(() => {
    setLoading(true);
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  useEffect(() => {
    if (!supabase || !profile) return;
    const channel = supabase
      .channel(`notifications:${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${profile.id}` },
        (payload) => {
          const incoming = fromRealtimeRow(payload.new as RealtimeNotificationRow);
          setItems((prev) => (prev.some((x) => x.id === incoming.id) ? prev : [incoming, ...prev]));
          if (!incoming.readAt) setUnreadCount((c) => c + 1);
          notify.info({
            title: incoming.title,
            description: incoming.body,
            action: (
              <Button size="small" type="primary" onClick={() => navigate('/student/requests')}>
                Xem yêu cầu
              </Button>
            ),
          });
        },
      )
      .subscribe();

    return () => {
      void supabase?.removeChannel(channel);
    };
  }, [profile, notify, navigate]);

  const markRead = useCallback(async (id: string) => {
    const res = await api.patch<NotificationItem>(`/notifications/${id}/read`);
    setItems((prev) => prev.map((x) => (x.id === id ? res.data : x)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
  }, []);

  const markAllRead = useCallback(async () => {
    await api.patch<{ updated: number }>('/notifications/read-all');
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((x) => (x.readAt ? x : { ...x, readAt: nowIso })));
    setUnreadCount(0);
  }, []);

  return (
    <NotificationsContext.Provider value={{ items, unreadCount, loading, error, reload, markRead, markAllRead }}>
      {children}
    </NotificationsContext.Provider>
  );
}
