/** Mã nhận sách: đúng 4 chữ số (NV-02). */
export const PICKUP_CODE_PATTERN = /^\d{4}$/;

export function isPickupCode(value: string): boolean {
  return PICKUP_CODE_PATTERN.test(value.trim());
}
