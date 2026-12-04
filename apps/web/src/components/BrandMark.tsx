import { color } from '../theme/tokens';

/** Logo: ô xanh trời với gáy sách + tên. `inverse` dùng trên nền navy; `compact` chỉ hiện "ĐT06" (thanh trên mobile). */
export function BrandMark({ inverse = false, suffix, compact = false }: { inverse?: boolean; suffix?: string; compact?: boolean }) {
  const ink = inverse ? color.surface : color.text;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10, color: ink, fontWeight: 700, fontSize: 16 }}>
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill={color.accentSky} />
        <rect x="8" y="7" width="3" height="14" rx="1.5" fill={color.text} />
        <rect x="12.5" y="7" width="3" height="14" rx="1.5" fill={color.text} />
        <rect x="17" y="8" width="3" height="13" rx="1.5" transform="rotate(-12 18.5 14.5)" fill={color.text} />
      </svg>
      <span>{compact ? 'ĐT06' : 'Thư viện ĐT06'}</span>
      {suffix && (
        <span
          style={{
            background: color.accentSky,
            color: color.text,
            borderRadius: 999,
            padding: '1px 10px',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {suffix}
        </span>
      )}
    </span>
  );
}
