import { BellOutlined, BookOutlined, ExclamationCircleOutlined, WarningOutlined } from '@ant-design/icons';
import { Button, Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import type { NotificationItem } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { ErrorBanner } from '../../components/ErrorBanner';
import { ListSkeleton } from '../../components/ListSkeleton';
import { AnimatedItem, AnimatedList } from '../../components/MotionList';
import { PageHeader } from '../../components/PageHeader';
import { formatDateTime } from '../../lib/time';
import { useNotifications } from '../../notifications/notifications-context';
import { status } from '../../theme/tokens';
import './notifications.css';

/** Icon theo loại thông báo (màu trạng thái, luôn kèm chữ ở tiêu đề). */
const TYPE_ICON: Record<string, ReactNode> = {
  HOLD_READY: <BookOutlined style={{ color: status.info.fg }} />,
  HOLD_REMINDER: <WarningOutlined style={{ color: status.warning.fg }} />,
  LOAN_DUE_REMINDER: <WarningOutlined style={{ color: status.warning.fg }} />,
  HOLD_EXPIRED: <ExclamationCircleOutlined style={{ color: status.error.fg }} />,
};

/** SV-04 & SV-06: trang danh sách thông báo (chưa đọc có chấm + nền nhạt + chữ đậm). */
export function NotificationsPage() {
  const navigate = useNavigate();
  const { items, unreadCount, loading, error, reload, markRead, markAllRead } = useNotifications();

  const header = (
    <PageHeader
      title="Thông báo"
      description="Báo đến lượt nhận bản giữ, quá hạn nhận và nhắc hạn trả."
      extra={
        unreadCount > 0 ? (
          <Button type="link" onClick={() => void markAllRead()}>
            Đánh dấu đã đọc tất cả
          </Button>
        ) : undefined
      }
    />
  );

  if (error && items.length === 0) {
    return (
      <>
        {header}
        <ErrorBanner message={`Không tải được thông báo. ${error}`} onRetry={reload} />
      </>
    );
  }

  if (loading && items.length === 0) {
    return (
      <>
        {header}
        <ListSkeleton variant="row" rows={4} />
      </>
    );
  }

  if (items.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<BellOutlined />}
          title="Bạn chưa có thông báo nào"
          hint="Khi có bản giữ đến lượt hoặc sắp đến hạn, hệ thống sẽ báo tại đây và qua email."
        />
      </>
    );
  }

  const openTarget = async (item: NotificationItem) => {
    if (!item.readAt) await markRead(item.id).catch(() => undefined);
    navigate('/student/requests');
  };

  return (
    <>
      {header}
      <ul className="notice-list">
        <AnimatedList>
          {items.map((item) => {
            const unread = !item.readAt;
            return (
              <AnimatedItem key={item.id} as="li">
                <div className="notice-item" data-unread={unread ? 'true' : 'false'}>
                  <span className="notice-item__dot" aria-label={unread ? 'Chưa đọc' : undefined} aria-hidden={unread ? undefined : true} />
                  <span className="notice-item__icon" aria-hidden="true">
                    {TYPE_ICON[item.type] ?? <BellOutlined />}
                  </span>
                  <div className="notice-item__body">
                    <Flex justify="space-between" gap={12} align="baseline">
                      <Typography.Text strong={unread} className="notice-item__title">
                        {item.title}
                      </Typography.Text>
                      <span className="notice-item__time num">{formatDateTime(item.createdAt)}</span>
                    </Flex>
                    <p className="notice-item__text">{item.body}</p>
                    <Button className="btn-navy" shape="round" size="small" onClick={() => void openTarget(item)}>
                      Xem yêu cầu
                    </Button>
                  </div>
                </div>
              </AnimatedItem>
            );
          })}
        </AnimatedList>
      </ul>
    </>
  );
}
