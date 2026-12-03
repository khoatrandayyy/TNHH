import '@testing-library/jest-dom/vitest';
import { MotionGlobalConfig } from 'motion';

// Hoạt ảnh thoát hoàn tất ngay trong jsdom.
MotionGlobalConfig.skipAnimations = true;

// jsdom không có matchMedia; Ant Design (Grid, Table) cần nó. Mặc định: màn hình rộng.
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: /min-width/.test(query),
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
