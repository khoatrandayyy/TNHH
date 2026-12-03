/**
 * Token thiết kế ĐT06 – nguồn duy nhất cho màu, bo góc, khoảng cách, chuyển động.
 * Bảng màu "Arctic + Amber": docs/design/ui-ux-constraints.md (mục 2).
 */
export const color = {
  bg: '#F4FCFB', // nền trang
  surface: '#FFFFFF', // thẻ, ô nhập, hộp thoại
  surfaceSky: '#DCEBF5', // dải nhấn, header bảng, mục đang chọn
  surfaceWarm: '#FFF4E6', // hàng việc đang làm, khu sự kiện
  surfaceDark: '#243C4C', // header, nền đăng nhập, hero
  text: '#243C4C', // tiêu đề, thân bài
  textMuted: '#2E6F96', // tác giả, giờ, mô tả phụ
  textInverse: '#F4FCFB', // chữ trên navy
  link: '#2E6F96',
  linkHover: '#1F5A80',
  focus: '#2E6F96',
  cta: '#F2A541', // nút chính – chữ navy, không bao giờ chữ trắng
  ctaHover: '#F4B860',
  accentBlue: '#5289AD', // icon, viền nút ghost
  accentSky: '#7FB8D9', // chip mục chọn, logo, quầng trang trí
  accentWarm: '#E8833A', // chỉ trang trí
  neutral: '#698696', // viền ô nhập, icon phụ
  border: '#ACBCBF', // viền thẻ, đường kẻ – không dùng cho chữ

  // Tên cũ – alias tạm cho trang chưa làm, xoá ở Task 10.
  navy: '#243C4C',
  navyHover: '#1F5A80',
  muted: '#2E6F96',
  line: '#ACBCBF',
  lineStrong: '#698696',
  bgAlt: '#DCEBF5',
  accent: '#F2A541',
  accentHover: '#F4B860',
  accentActive: '#E0901A',
  accentEdge: '#E0901A',
  success: '#1E7A4F',
  info: '#2E6F96',
  warning: '#A15C07',
  error: '#B42318',
} as const;

/** Nhãn trạng thái: chữ/icon (fg) trên nền nhạt (bg). */
export const status = {
  success: { fg: '#1E7A4F', bg: '#E8F5EE' },
  warning: { fg: '#A15C07', bg: '#FEF3E2' },
  info: { fg: '#2E6F96', bg: '#DCEBF5' },
  error: { fg: '#B42318', bg: '#FDECEA' },
  neutral: { fg: '#243C4C', bg: '#EEF3F6' },
} as const satisfies Record<'success' | 'warning' | 'info' | 'error' | 'neutral', { fg: string; bg: string }>;

export const radius = {
  control: 12, // ô nhập, mục menu
  card: 12,
  cardLg: 16,
  dialog: 24,
  pill: 999, // nút, nhãn trạng thái
} as const;

/** Lưới 8pt. */
export const space = [0, 4, 8, 12, 16, 24, 32, 48, 64] as const;

/** Chuyển động (giây): ≤ 0,3 s, chỉ transform/opacity. */
export const motion = {
  fast: 0.15,
  base: 0.2,
  list: 0.25,
  ease: [0.16, 1, 0.3, 1] as const,
} as const;

export const font =
  "'Be Vietnam Pro', system-ui, -apple-system, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
