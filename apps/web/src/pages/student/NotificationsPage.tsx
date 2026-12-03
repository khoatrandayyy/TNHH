import { useEffect, useState } from 'react';
import { BellOutlined } from '@ant-design/icons';
import { Button, Card, Flex, Skeleton, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import type { MyRequestsOverview, NotificationItem } from '@dt06/shared';
import { EmptyState } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { PickupCode } from '../../components/PickupCode';
import { api } from '../../lib/api';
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
  // Mã nhận còn hiệu lực = mã của các lượt đang Được giữ (requestId → mã).
  const [activeCodes, setActiveCodes] = useState<Map<string, string> | null>(null);
  useEffect(() => {
    let active = true;
    api
      .get<MyRequestsOverview>('/requests/me')
      .then((res) => {
        if (!active) return;
        setActiveCodes(new Map(res.data.requests.filter((r) => r.status === 'DuocGiu' && r.pickupCode).map((r) => [r.id, r.pickupCode!])));
      })
      .catch(() => active && setActiveCodes(new Map()));
    return () => {
      active = false;
    };
  }, [items]);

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
          const pickup = pickupOf(item);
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
                    {pickup && activeCodes && (
                      <div style={{ margin: '0 0 8px' }}>
                        <PickupCode code={pickup.code} expired={activeCodes.get(pickup.requestId) !== pickup.code} />
                      </div>
                    )}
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

/** Mã nhận trong thông báo đến lượt, nếu có. */
function pickupOf(item: NotificationItem): { code: string; requestId: string } | null {
  const p = item.payload;
  return item.type === 'HOLD_READY' && typeof p?.pickupCode === 'string' && typeof p?.requestId === 'string'
    ? { code: p.pickupCode, requestId: p.requestId }
    : null;
}
