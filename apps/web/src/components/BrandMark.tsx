import { color } from '../theme/tokens';

/** Logo: ô vuông bo góc với gáy sách + tên. `inverse` dùng trên nền navy. */
export function BrandMark({ inverse = false, suffix }: { inverse?: boolean; suffix?: string }) {
  const ink = inverse ? '#FFFFFF' : color.navy;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: ink, fontWeight: 700, fontSize: 16 }}>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill={inverse ? color.accent : color.navy} />
        <rect x="8" y="7" width="3" height="14" rx="1.5" fill={inverse ? color.navy : '#FFFFFF'} />
        <rect x="12.5" y="7" width="3" height="14" rx="1.5" fill={inverse ? color.navy : '#FFFFFF'} />
        <rect x="17" y="8" width="3" height="13" rx="1.5" transform="rotate(-12 18.5 14.5)" fill={inverse ? color.navy : color.accent} />
      </svg>
      <span>
        Thư viện ĐT06
        {suffix && <span style={{ fontWeight: 500, opacity: 0.75 }}> · {suffix}</span>}
      </span>
    </span>
  );
}
