import { WEDGES } from "@/lib/theme";

/** Decorative hero art drawn by us: big yellow binder, with a 16-wedge ring on desktop only. */
export function HeroArt() {
  const cx = 100, cy = 100, r1 = 98, r0 = 70;
  const pt = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  const wedges = WEDGES.map((w, i) => {
    const a0 = (i / 16) * Math.PI * 2 - Math.PI / 2 + 0.02;
    const a1 = ((i + 1) / 16) * Math.PI * 2 - Math.PI / 2 - 0.02;
    return <path key={w.n} fill={w.color} d={`M${pt(r1, a0)} A${r1} ${r1} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${r0} ${r0} 0 0 0 ${pt(r0, a0)} Z`} />;
  });
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" focusable="false" data-testid="hero-art" className="h-20 w-20 shrink-0 sm:h-36 sm:w-36 lg:h-48 lg:w-48">
      <g className="hidden lg:block">{wedges}</g>
      <g transform="translate(58 30) scale(2.6)">
        <rect x="6" y="2" width="21" height="28" rx="2" fill="#FFD500" stroke="#0B1B3A" strokeWidth="1.2" />
        <rect x="6" y="2" width="5" height="28" rx="2" fill="#E5B800" stroke="#0B1B3A" strokeWidth="1.2" />
        <rect x="14" y="8" width="10" height="7" fill="#0B1B3A" />
        <path d="M14 19h10M14 23h10" stroke="#0B1B3A" strokeWidth="1.6" />
      </g>
    </svg>
  );
}
