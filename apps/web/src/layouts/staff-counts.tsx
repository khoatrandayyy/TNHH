import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import type { PendingHoldItem, ReconciliationReport } from '@dt06/shared';
import { api } from '../lib/api';

export interface StaffCounts {
  /** Số lượt cần giữ bản (NV-01); null khi chưa có số hoặc tải lỗi. */
  pending: number | null;
  /** Số bản chờ về kệ (NV-04); null khi chưa có số hoặc tải lỗi. */
  reshelve: number | null;
  refresh: () => void;
}

export const StaffCountsContext = createContext<StaffCounts>({ pending: null, reshelve: null, refresh: () => undefined });

/** Đếm việc tồn cho thanh bên NV: nạp khi mount, khi đổi trang và khi gọi refresh(). Lỗi → null, không báo. */
export function StaffCountsProvider({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const [pending, setPending] = useState<number | null>(null);
  const [reshelve, setReshelve] = useState<number | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    const to = new Date();
    const from = new Date(to.getTime() - 24 * 60 * 60 * 1000);
    api
      .get<PendingHoldItem[]>('/holds/pending')
      .then((res) => alive && setPending(res.data.length))
      .catch(() => alive && setPending(null));
    api
      .get<ReconciliationReport>('/history/reconciliation', { params: { from: from.toISOString(), to: to.toISOString() } })
      .then((res) => alive && setReshelve(res.data.reshelve.length))
      .catch(() => alive && setReshelve(null));
    return () => {
      alive = false;
    };
  }, [pathname, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const value = useMemo(() => ({ pending, reshelve, refresh }), [pending, reshelve, refresh]);
  return <StaffCountsContext.Provider value={value}>{children}</StaffCountsContext.Provider>;
}

export function useStaffCounts(): StaffCounts {
  return useContext(StaffCountsContext);
}
