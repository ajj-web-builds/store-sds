/** Our own yellow SDS-binder motif (decorative inline SVG). */
export function BinderIcon({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="6" y="2" width="21" height="28" rx="2" fill="#FFD500" stroke="#0B1B3A" strokeWidth="1.5" />
      <rect x="6" y="2" width="5" height="28" rx="2" fill="#E5B800" stroke="#0B1B3A" strokeWidth="1.5" />
      <rect x="14" y="8" width="10" height="7" fill="#0B1B3A" />
      <path d="M14 19h10M14 23h10" stroke="#0B1B3A" strokeWidth="1.8" />
    </svg>
  );
}
