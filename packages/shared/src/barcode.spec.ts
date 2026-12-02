import { formatCopyBarcode } from './barcode';

describe('formatCopyBarcode', () => {
  it('pads the sequence to 3 digits', () => {
    expect(formatCopyBarcode('GT1', 1)).toBe('GT1-001');
  });

  it('uppercases and trims the title code', () => {
    expect(formatCopyBarcode(' gt1 ', 12)).toBe('GT1-012');
  });

  it('rejects an out-of-range sequence', () => {
    expect(() => formatCopyBarcode('GT1', 0)).toThrow();
    expect(() => formatCopyBarcode('GT1', 1000)).toThrow();
    expect(() => formatCopyBarcode('GT1', 1.5)).toThrow();
  });

  it('rejects an invalid title code', () => {
    expect(() => formatCopyBarcode('G T', 1)).toThrow();
    expect(() => formatCopyBarcode('', 1)).toThrow();
  });
});
