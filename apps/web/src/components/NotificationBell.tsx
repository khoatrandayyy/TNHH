import { useState } from 'react';
import { BellOutlined } from '@ant-design/icons';
import { Button, Divider, Flex, Popover, Tooltip, Typography } from 'antd';
import { m } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { formatDateTime } from '../lib/time';
import { useNotifications } from '../notifications/notifications-context';
import { color, motion, radius, status } from '../theme/tokens';

const DOT_COLOR: Record<string, string> = {
  HOLD_READY: status.info.fg,
  HOLD_REMINDER: status.warning.fg,
  LOAN_DUE_REMINDER: status.warning.fg,
  HOLD_EXPIRED: status.error.fg,
};

/** Chuông thông báo ở thanh đầu cổng SV: badge số chưa đọc + popover 5 tin mới nhất (wireframe 6b). */
export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { items, unreadCount, markRead, markAllRead } = useNotifications();
  const latest = items.slice(0, 5);

  const openItem = async (id: string, readAt: string | null) => {
    setOpen(false);
    if (!readAt) await markRead(id).catch(() => undefined);
    navigate('/student/requests');
  };

  const content = (
    <div style={{ width: 340 }}>
      <Flex align="center" justify="space-between" style={{ marginBottom: 8 }}>
        <Typography.Text strong style={{ fontSize: 15 }}>
          Thông báo
        </Typography.Text>
        {unreadCount > 0 && (
          <Button type="link" size="small" onClick={() => void markAllRead()}>
            Đánh dấu đã đọc
          </Button>
        )}
      </Flex>
      {latest.length === 0 ? (
        <Typography.Text type="secondary" style={{ display: 'block', padding: '16px 0', textAlign: 'center' }}>
          Chưa có thông báo nào
        </Typography.Text>
      ) : (
        <Flex vertical gap={4}>
          {latest.map((n) => {
            const unread = !n.readAt;
            return (
              <button
                key={n.id}
                type="button"
                onClick={() => void openItem(n.id, n.readAt)}
                style={{
                  textAlign: 'left',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '10px 12px',
                  borderRadius: radius.control,
                  background: unread ? color.surfaceSky : 'transparent',
                }}
              >
                <Flex align="flex-start" gap={8}>
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      marginTop: 6,
                      borderRadius: '50%',
                      flex: 'none',
                      background: unread ? DOT_COLOR[n.type] ?? color.text : 'transparent',
                    }}
                  />
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <Typography.Text strong={unread} style={{ display: 'block' }}>
                      {n.title}
                    </Typography.Text>
                    <Typography.Text type="secondary" style={{ fontSize: 12 }}>
                      {formatDateTime(n.createdAt)}
                    </Typography.Text>
                  </div>
                </Flex>
              </button>
            );
          })}
        </Flex>
      )}
      <Divider style={{ margin: '8px 0' }} />
      <div style={{ textAlign: 'center' }}>
        <Button
          type="link"
          size="small"
          onClick={() => {
            setOpen(false);
            navigate('/student/notifications');
          }}
        >
          Xem tất cả thông báo
        </Button>
      </div>
    </div>
  );

  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      trigger="click"
      placement="bottomRight"
      content={content}
    >
      <Tooltip title="Thông báo">
        <span className="on-navy" style={{ position: 'relative', display: 'inline-flex' }}>
          <Button
            type="text"
            shape="circle"
            size="large"
            aria-label="Thông báo"
            icon={<BellOutlined style={{ fontSize: 20, color: color.textInverse }} />}
          />
          {unreadCount > 0 && (
            <m.span
              key={unreadCount}
              className="num"
              aria-hidden="true"
              initial={{ scale: 1 }}
              animate={{ scale: [1, 1.2, 1] }}
              transition={{ duration: motion.fast }}
              style={{
                position: 'absolute',
                top: 2,
                right: 0,
                minWidth: 18,
                height: 18,
                padding: '0 5px',
                borderRadius: 999,
                background: color.cta,
                color: color.text,
                fontSize: 11,
                fontWeight: 700,
                lineHeight: '18px',
                textAlign: 'center',
                pointerEvents: 'none',
              }}
            >
              {unreadCount}
            </m.span>
          )}
        </span>
      </Tooltip>
    </Popover>
  );
}
