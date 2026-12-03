import { AnimatePresence, m } from 'motion/react';
import { forwardRef, type ReactNode } from 'react';
import { motion } from '../theme/tokens';

/** Bọc danh sách để mục thêm/bớt có chuyển động (không chạy lần vẽ đầu). */
export function AnimatedList({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false} mode="popLayout">{children}</AnimatePresence>;
}

const tags = { div: m.div, li: m.li, tr: m.tr } as const;

/**
 * Một mục trong AnimatedList. Người gọi PHẢI truyền `key` ổn định cho <AnimatedItem>
 * (AnimatePresence theo dõi key của phần tử con trực tiếp).
 * Chuyển động chỉ dùng opacity/transform (không animate height).
 */
export const AnimatedItem = forwardRef<HTMLElement, { children: ReactNode; as?: 'div' | 'li' | 'tr' }>(function AnimatedItem(
  { children, as = 'div' },
  ref,
) {
  const Tag = tags[as];
  return (
    <Tag
      ref={ref as never}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: motion.list, ease: motion.ease }}
    >
      {children}
    </Tag>
  );
});
