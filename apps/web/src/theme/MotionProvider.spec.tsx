import { render } from '@testing-library/react';
import { MotionGlobalConfig } from 'motion';
import { MotionProvider } from './MotionProvider';

describe('MotionProvider', () => {
  it('turns every animation off (incl. opacity) when the OS asks for reduced motion', () => {
    const original = window.matchMedia;
    window.matchMedia = ((q: string) => ({
      matches: q.includes('prefers-reduced-motion'),
      media: q,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    MotionGlobalConfig.skipAnimations = false;
    render(<MotionProvider>x</MotionProvider>);
    expect(MotionGlobalConfig.skipAnimations).toBe(true);
    window.matchMedia = original;
  });
});
