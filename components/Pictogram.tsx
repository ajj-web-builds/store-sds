import type { ReactNode } from "react";

export const PICTOGRAMS: Record<string, { label: string; glyph: ReactNode }> = {
  GHS01: { label: "Explosive", glyph: <g><circle cx="50" cy="55" r="12" /><path d="M50 30v10M30 40l8 8M70 40l-8 8M28 60h10M62 60h10" strokeWidth="4" stroke="#000" /></g> },
  GHS02: { label: "Flammable", glyph: <path d="M50 28c4 12 16 16 16 32a16 16 0 0 1-32 0c0-8 5-12 8-18 2 6 4 8 8 8-2-8-2-14 0-22z" /> },
  GHS03: { label: "Oxidizing", glyph: <g><circle cx="50" cy="60" r="12" /><path d="M50 28c4 8 12 10 12 20H38c0-10 8-12 12-20z" /></g> },
  GHS04: { label: "Gas under pressure", glyph: <path d="M42 30h16v8c10 4 14 12 14 24v8H28v-8c0-12 4-20 14-24z" /> },
  GHS05: { label: "Corrosive", glyph: <g><path d="M30 32h16v8H30zM54 32h16v8H54z" /><path d="M32 70h36v-6H32z" /><path d="M38 44l-6 12h12zM62 44l-6 12h12z" /></g> },
  GHS06: { label: "Toxic", glyph: <g><circle cx="50" cy="42" r="14" /><path d="M32 66l36 12M68 66L32 78" strokeWidth="6" stroke="#000" /></g> },
  GHS07: { label: "Irritant or harmful", glyph: <g><path d="M46 30h8l-2 28h-4z" /><circle cx="50" cy="68" r="5" /></g> },
  GHS08: { label: "Serious health hazard", glyph: <g><circle cx="50" cy="38" r="7" /><path d="M36 76c0-16 6-24 14-24s14 8 14 24z" /></g> },
  GHS09: { label: "Environmental hazard", glyph: <g><path d="M30 70h40M36 62l10-18 8 12 8-10 8 16z" /><path d="M24 76h52" strokeWidth="4" stroke="#000" /></g> },
};

export function pictogramLabel(code: string): string {
  return PICTOGRAMS[code]?.label ?? code;
}

export function Pictogram({ code, showLabel = false, size = 48 }: { code: string; showLabel?: boolean; size?: number }) {
  const p = PICTOGRAMS[code];
  if (!p) return null;
  return (
    <span className="inline-flex items-center gap-2">
      <svg role="img" aria-label={`${p.label} (${code})`} width={size} height={size} viewBox="0 0 100 100" focusable="false">
        <title>{p.label}</title>
        <path d="M50 4 96 50 50 96 4 50z" fill="#fff" stroke="#d00000" strokeWidth="8" strokeLinejoin="round" />
        <g fill="#000">{p.glyph}</g>
      </svg>
      {showLabel && <span className="text-sm font-bold">{p.label}</span>}
    </span>
  );
}
