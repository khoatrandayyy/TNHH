import { Skeleton } from 'antd';
import { color, radius } from '../theme/tokens';

/** Khung chờ cho danh sách: `card` (thẻ) hoặc `row` (hàng bảng). */
export function ListSkeleton({ rows = 3, variant }: { rows?: number; variant: 'card' | 'row' }) {
  return (
    <div aria-busy="true" aria-live="polite" style={{ display: 'grid', gap: variant === 'card' ? 16 : 8 }}>
      {Array.from({ length: rows }, (_, i) => (
        <div
          key={i}
          style={
            variant === 'card'
              ? { padding: 16, background: color.surface, border: `1px solid ${color.border}`, borderRadius: radius.cardLg }
              : { padding: '12px 16px', background: color.surface, borderBottom: `1px solid ${color.border}` }
          }
        >
          <Skeleton active title={{ width: '40%' }} paragraph={{ rows: variant === 'card' ? 2 : 0 }} />
        </div>
      ))}
    </div>
  );
}
