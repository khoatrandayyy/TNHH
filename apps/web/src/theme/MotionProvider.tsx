import { useEffect, type ReactNode } from 'react';
import { MotionGlobalConfig } from 'motion';
import { LazyMotion, MotionConfig, domMax } from 'motion/react';

const REDUCE_QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Cấu hình chuyển động toàn app: nạp tính năng lười (`strict` => chỉ dùng `m.*`).
 * Giảm chuyển động: `reducedMotion="user"` chỉ bỏ transform, nên còn bật `skipAnimations`
 * theo cài đặt hệ điều hành để opacity cũng tắt và mục bị gỡ biến mất ngay (ràng buộc §6).
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(REDUCE_QUERY);
    const apply = () => {
      MotionGlobalConfig.skipAnimations = mq.matches;
    };
    apply();
    mq.addEventListener?.('change', apply);
    return () => mq.removeEventListener?.('change', apply);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <LazyMotion features={domMax} strict>
        {children}
      </LazyMotion>
    </MotionConfig>
  );
}
