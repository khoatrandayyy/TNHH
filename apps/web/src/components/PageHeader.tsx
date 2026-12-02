import { Flex, Typography } from 'antd';
import type { ReactNode } from 'react';

/** Tiêu đề trang (28px) + câu mô tả + chỗ cho một nút chính bên phải. */
export function PageHeader({ title, description, extra }: { title: string; description?: ReactNode; extra?: ReactNode }) {
  return (
    <Flex align="flex-end" justify="space-between" gap={16} wrap style={{ marginBottom: 24 }}>
      <div>
        <Typography.Title level={1} style={{ fontSize: 28, lineHeight: 1.25, margin: 0, letterSpacing: '-0.01em' }}>
          {title}
        </Typography.Title>
        {description && (
          <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0', fontSize: 15 }}>
            {description}
          </Typography.Paragraph>
        )}
      </div>
      {extra}
    </Flex>
  );
}
