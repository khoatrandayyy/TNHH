import { Flex, Typography } from 'antd';
import type { ReactNode } from 'react';
import { color } from '../theme/tokens';

/** Trạng thái rỗng: biểu tượng tròn, một câu nói điều gì xảy ra, một câu gợi ý, tối đa một nút. */
export function EmptyState({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: ReactNode; action?: ReactNode }) {
  return (
    <Flex vertical align="center" gap={8} style={{ padding: '64px 24px', textAlign: 'center' }}>
      <Flex
        align="center"
        justify="center"
        style={{ width: 64, height: 64, borderRadius: 999, background: color.surfaceSky, color: color.accentBlue, fontSize: 26, marginBottom: 8 }}
        aria-hidden="true"
      >
        {icon}
      </Flex>
      <Typography.Text strong style={{ fontSize: 20, fontWeight: 600 }}>
        {title}
      </Typography.Text>
      {hint && (
        <Typography.Text style={{ maxWidth: 420, color: color.textMuted }}>
          {hint}
        </Typography.Text>
      )}
      {action && <div style={{ marginTop: 16 }}>{action}</div>}
    </Flex>
  );
}
