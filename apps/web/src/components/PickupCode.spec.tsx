import { render, screen } from '@testing-library/react';
import { PickupCode } from './PickupCode';

describe('PickupCode', () => {
  it('shows the 4-digit code with a barcode for the counter', () => {
    const { container } = render(<PickupCode code="4827" />);
    expect(screen.getByLabelText('Mã nhận sách 4827')).toBeInTheDocument();
    expect(screen.getByText('4827')).toBeInTheDocument();
    expect(screen.getByText('Đưa mã này cho thủ thư quét')).toBeInTheDocument();
    expect(container.querySelector('svg')).not.toBeNull();
  });

  it('hides the barcode of a code that is no longer valid', () => {
    const { container } = render(<PickupCode code="4827" expired />);
    expect(screen.getByText('Mã 4827 đã hết hiệu lực')).toBeInTheDocument();
    expect(container.querySelector('svg')).toBeNull();
  });
});
