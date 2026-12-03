import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AnimatedItem, AnimatedList } from './MotionList';

describe('AnimatedList', () => {
  it('removes an item that leaves', async () => {
    const ui = (show: boolean) => (
      <AnimatedList>{show ? <AnimatedItem id="a">Mục A</AnimatedItem> : null}</AnimatedList>
    );
    const { rerender } = render(ui(true));
    expect(screen.getByText('Mục A')).toBeInTheDocument();
    rerender(ui(false));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Mục A')).toBeNull();
  });
});
