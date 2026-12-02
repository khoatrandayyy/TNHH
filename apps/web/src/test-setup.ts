import '@testing-library/jest-dom/vitest';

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
