import { BellOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Skeleton, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import type { NotificationItem } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { formatDateTime } from '../../lib/time';
import { useNotifications } from '../../notifications/notifications-context';
import { color, radius } from '../../theme/tokens';

const DOT_COLOR: Record<string, string> = {
  HOLD_READY: color.info,
  HOLD_REMINDER: color.warning,
  LOAN_DUE_REMINDER: color.warning,
  HOLD_EXPIRED: color.error,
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
          <Button onClick={() => void markAllRead()}>Đánh dấu đã đọc tất cả</Button>
        ) : undefined
      }
    />
  );

  if (error && items.length === 0) {
    return (
      <>
        {header}
        <EmptyState
          icon={<BellOutlined />}
          title="Không tải được thông báo"
          hint={error}
          action={<Button onClick={reload}>Thử lại</Button>}
        />
      </>
    );
  }

  if (loading && items.length === 0) {
    return (
      <>
        {header}
        <Skeleton active paragraph={{ rows: 5 }} />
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
      <Flex vertical gap={8} style={{ maxWidth: 860 }}>
        {items.map((item) => {
          const unread = !item.readAt;
          return (
            <Card
              key={item.id}
              size="small"
              style={{
                borderRadius: radius.card,
                borderColor: color.line,
                background: unread ? color.bgAlt : color.bg,
              }}
              styles={{ body: { padding: 16 } }}
            >
              <Flex align="flex-start" justify="space-between" gap={12}>
                <Flex align="flex-start" gap={10} style={{ flex: 1, minWidth: 0 }}>
                  {unread && (
                    <span
                      aria-label="Chưa đọc"
                      style={{
                        width: 8,
                        height: 8,
                        marginTop: 7,
                        borderRadius: '50%',
                        flex: 'none',
                        background: DOT_COLOR[item.type] ?? color.navy,
                      }}
                    />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <Typography.Text strong={unread} style={{ fontSize: 15, display: 'block' }}>
                      {item.title}
                    </Typography.Text>
                    <Typography.Paragraph type="secondary" style={{ margin: '4px 0 8px' }}>
                      {item.body}
                    </Typography.Paragraph>
                    <Button size="small" onClick={() => void openTarget(item)}>
                      Xem yêu cầu
                    </Button>
                  </div>
                </Flex>
                <Typography.Text type="secondary" className="num" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
                  {formatDateTime(item.createdAt)}
                </Typography.Text>
              </Flex>
            </Card>
          );
        })}
      </Flex>
    </>
  );
}
