import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusTag } from './StatusTag';

describe('StatusTag', () => {
  it('shows text, status color and default icon', () => {
    render(<StatusTag kind="warning">Đang chờ</StatusTag>);
    const el = screen.getByText('Đang chờ').closest('span[style*="color"]') as HTMLElement;
    expect(el.style.color).toBe('rgb(161, 92, 7)');
    expect(el.querySelector('[aria-label="warning"]')).not.toBeNull();
  });
  it('neutral has no icon', () => {
    const { container } = render(<StatusTag kind="neutral">Đã trả</StatusTag>);
    expect(container.querySelector('.anticon')).toBeNull();
  });

  it('can wrap long content instead of forcing one line', () => {
    render(<StatusTag kind="success" wrap>Sẵn sàng: GT1-001, GT1-002, GT1-003</StatusTag>);
    expect(screen.getByText('Sẵn sàng: GT1-001, GT1-002, GT1-003').parentElement).toHaveStyle({ whiteSpace: 'normal' });
  });
});
