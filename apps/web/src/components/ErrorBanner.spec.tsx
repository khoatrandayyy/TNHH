import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBanner } from './ErrorBanner';

describe('ErrorBanner', () => {
  it('shows message and retries', () => {
    const onRetry = vi.fn();
    render(<ErrorBanner message="Không tải được" onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được');
    fireEvent.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(onRetry).toHaveBeenCalled();
  });
  it('has no button without onRetry', () => {
    render(<ErrorBanner message="Lỗi" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
