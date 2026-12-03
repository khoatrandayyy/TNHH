// TODO(Q4): định dạng mã bản sao TẠM THỜI, chờ nhóm chốt câu hỏi Q4 trong issue #18.
// Hiện tại: <MÃ_ĐẦU_SÁCH>-<số thứ tự 3 chữ số>, ví dụ GT1-001.
export const BARCODE_SEQ_LENGTH = 3;

const TITLE_CODE_PATTERN = /^[A-Z0-9]{2,10}$/;

/** Mã đầu sách hợp lệ: 2–10 chữ in hoa hoặc số (sau khi viết hoa), VD "GT1". */
export function isValidTitleCode(code: string): boolean {
  return TITLE_CODE_PATTERN.test(code.trim().toUpperCase());
}

/** Số thứ tự của mã bản sao theo định dạng <MÃ>-<số>, VD ("GT1", "GT1-012") → 12; không khớp → null. */
export function copyBarcodeSeq(titleCode: string, barcode: string): number | null {
  const code = titleCode.trim().toUpperCase();
  const match = new RegExp(`^${code}-(\\d{${BARCODE_SEQ_LENGTH}})$`).exec(barcode);
  return match ? Number(match[1]) : null;
}

export function formatCopyBarcode(titleCode: string, seq: number): string {
  const code = titleCode.trim().toUpperCase();
  if (!TITLE_CODE_PATTERN.test(code)) {
    throw new Error(`Mã đầu sách không hợp lệ: "${titleCode}"`);
  }
  const max = 10 ** BARCODE_SEQ_LENGTH - 1;
  if (!Number.isInteger(seq) || seq < 1 || seq > max) {
    throw new Error(`Số thứ tự bản sao phải là số nguyên từ 1 đến ${max}`);
  }
  return `${code}-${String(seq).padStart(BARCODE_SEQ_LENGTH, '0')}`;
}
