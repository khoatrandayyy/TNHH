/**
 * Token thiết kế ĐT06 – nguồn duy nhất cho màu, bo góc, khoảng cách.
 * Bảng màu và tỉ lệ tương phản: docs/design/wireframes.html (mục 1).
 */
export const color = {
  bg: '#FFFFFF',
  bgAlt: '#F5F7FA',
  navy: '#112A46', // chữ chính, thanh đầu NV, mục đang chọn – 14,55:1 trên trắng
  navyHover: '#1B3A5E',
  muted: '#5B6B7F', // nhãn, ngày giờ – 5,45:1
  line: '#DDE3EA',
  lineStrong: '#C5CDD8',
  accent: '#F5A524', // nút chính – chữ navy 7,13:1
  accentHover: '#E0901A',
  accentActive: '#C98A12',
  accentEdge: '#B7791F', // viền nút chính – 3,64:1 trên trắng
  success: '#15803D',
  info: '#175CD3',
  warning: '#B54708',
  error: '#B42318',
} as const;

/** Bo góc kiểu Apple, góc đồng tâm: góc trong = góc ngoài − lề. */
export const radius = {
  control: 12, // ô nhập, mục menu
  card: 16,
  window: 20,
  dialog: 24,
  pill: 999, // nút, nhãn trạng thái
} as const;

/** Lưới 8pt. */
export const space = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const;

export const font =
  "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
