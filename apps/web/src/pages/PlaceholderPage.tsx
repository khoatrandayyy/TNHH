import { EmptyState } from '../components/EmptyState';
import { PageHeader } from '../components/PageHeader';
import { StatusTag } from '../components/StatusTag';
import { color, radius } from '../theme/tokens';
import type { NavItem } from '../layouts/nav';

/**
 * Khung trang cho chức năng chưa làm: đúng tiêu đề, mô tả và vị trí trong điều hướng.
 * Người làm user story tương ứng thay component này bằng trang thật (xem docs/design/wireframes.html).
 */
export function PlaceholderPage({ item }: { item: NavItem }) {
  return (
    <>
      <PageHeader title={item.label} description={item.description} />
      <div style={{ border: `1px solid ${color.border}`, borderRadius: radius.card, background: color.surface }}>
        <EmptyState
          icon={item.icon}
          title="Chức năng đang được xây dựng"
          hint={
            <>
              Màn hình này thuộc <StatusTag kind="neutral">{item.story}</StatusTag> và sẽ có trong bản tới.
            </>
          }
        />
      </div>
    </>
  );
}
