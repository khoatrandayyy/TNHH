import { CheckCircleOutlined, ClockCircleOutlined, ExclamationCircleOutlined, WarningOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';
import { radius, status } from '../theme/tokens';

export type StatusKind = 'success' | 'warning' | 'info' | 'error' | 'neutral';

const defaultIcon: Record<StatusKind, ReactNode> = {
  success: <CheckCircleOutlined />,
  warning: <WarningOutlined />,
  info: <ClockCircleOutlined />,
  error: <ExclamationCircleOutlined />,
  neutral: null,
};

/** Nhãn trạng thái: icon + chữ (không chỉ dựa vào màu), nền nhạt, bo tròn. */
export function StatusTag({ kind, children, icon }: { kind: StatusKind; children: ReactNode; icon?: ReactNode }) {
  const { fg, bg } = status[kind];
  const ic = icon ?? defaultIcon[kind];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '2px 10px',
        borderRadius: radius.pill,
        background: bg,
        color: fg,
        fontSize: 13,
        fontWeight: 600,
        lineHeight: '20px',
        whiteSpace: 'nowrap',
      }}
    >
      {ic}
      <span>{children}</span>
    </span>
  );
}
