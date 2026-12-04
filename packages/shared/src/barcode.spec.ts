import { copyBarcodeSeq, formatCopyBarcode, isValidTitleCode } from './barcode';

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

describe('isValidTitleCode / copyBarcodeSeq', () => {
  it('accepts 2–10 letters or digits, any case', () => {
    expect(isValidTitleCode('gt1')).toBe(true);
    expect(isValidTitleCode('G')).toBe(false);
    expect(isValidTitleCode('GT-1')).toBe(false);
  });

  it('reads the sequence of a code of the same title only', () => {
    expect(copyBarcodeSeq('GT1', 'GT1-012')).toBe(12);
    expect(copyBarcodeSeq('gt1', 'GT1-001')).toBe(1);
    expect(copyBarcodeSeq('GT1', 'GT10-001')).toBeNull();
    expect(copyBarcodeSeq('GT1', 'GT1-12')).toBeNull();
  });
});
