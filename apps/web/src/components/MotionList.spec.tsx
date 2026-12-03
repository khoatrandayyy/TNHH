import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AnimatedItem, AnimatedList } from './MotionList';

const list = (ids: string[]) => (
  <AnimatedList>
    {ids.map((id) => (
      <AnimatedItem key={id}>Mục {id}</AnimatedItem>
    ))}
  </AnimatedList>
);

describe('AnimatedList', () => {
  it('removes only the keyed item that leaves, without key warnings', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { rerender } = render(list(['a', 'b', 'c']));
    rerender(list(['a', 'c']));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText('Mục b')).toBeNull();
    expect(screen.getByText('Mục a')).toBeInTheDocument();
    expect(screen.getByText('Mục c')).toBeInTheDocument();
    expect(err.mock.calls.filter((c) => String(c[0]).includes('key'))).toHaveLength(0);
    err.mockRestore();
  });
});
