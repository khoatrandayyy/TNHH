import type { ReactNode } from 'react';
import { LazyMotion, MotionConfig, domMax } from 'motion/react';

/**
 * Cấu hình chuyển động toàn app: tôn trọng prefers-reduced-motion, nạp tính năng lười.
 * `strict` => chỉ dùng `m.*` (không dùng `motion.*`).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
