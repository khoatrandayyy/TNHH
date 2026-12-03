import { ExclamationCircleOutlined } from '@ant-design/icons';
import { Button, Flex } from 'antd';
import type { ReactNode } from 'react';
import { radius, status } from '../theme/tokens';

/** Báo lỗi tải dữ liệu: giữ nội dung cũ, hiện dải lỗi + nút Thử lại. */
export function ErrorBanner({ message, onRetry }: { message: ReactNode; onRetry?: () => void }) {
  return (
    <Flex
      role="alert"
      align="center"
      justify="space-between"
      gap={12}
      wrap
      style={{ padding: '12px 16px', borderRadius: radius.card, background: status.error.bg, color: status.error.fg, marginBottom: 16 }}
    >
      <Flex align="center" gap={8}>
        <ExclamationCircleOutlined aria-hidden="true" />
        <span style={{ fontWeight: 500 }}>{message}</span>
      </Flex>
      {onRetry && (
        <Button className="btn-danger-soft" shape="round" onClick={onRetry}>
          Thử lại
        </Button>
      )}
    </Flex>
  );
}
