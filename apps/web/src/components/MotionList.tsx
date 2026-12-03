import { AnimatePresence, m } from 'motion/react';
import type { ReactNode } from 'react';
import { motion } from '../theme/tokens';

/** Bọc danh sách để mục thêm/bớt có chuyển động (không chạy lần vẽ đầu). */
export function AnimatedList({ children }: { children: ReactNode }) {
  return <AnimatePresence initial={false}>{children}</AnimatePresence>;
}

const tags = { div: m.div, li: m.li, tr: m.tr } as const;

export function AnimatedItem({ id, children, as = 'div' }: { id: string; children: ReactNode; as?: 'div' | 'li' | 'tr' }) {
  const Tag = tags[as];
  return (
    <Tag
      key={id}
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: motion.list, ease: motion.ease }}
    >
      {children}
    </Tag>
  );
}
