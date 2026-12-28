/** The app icon. Keep in step with extension/icons/icon.svg. */
export function BrandMark() {
  return (
    <svg width="40" height="40" viewBox="0 0 128 128" aria-hidden="true">
      <defs>
        <linearGradient id="brand-ink" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#24365e" /><stop offset="1" stopColor="#0e1729" />
        </linearGradient>
        <linearGradient id="brand-brass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f0cf8a" /><stop offset="1" stopColor="#c08a35" />
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="30" fill="url(#brand-ink)" />
      <path d="M40 24h32l22 22v50a8 8 0 0 1-8 8H40a8 8 0 0 1-8-8V32a8 8 0 0 1 8-8z" fill="#faf7f0" />
      <path d="M72 24l22 22H78a6 6 0 0 1-6-6z" fill="url(#brand-brass)" />
      <path d="M46 48h14M46 62h34" stroke="#1b2a4a" strokeWidth="7" strokeLinecap="round" />
      <path d="M46 83l10 9 23-20" fill="none" stroke="url(#brand-brass)" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
