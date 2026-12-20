// Official UN GHS pictograms (GHS01 to GHS09): white background, red diamond border, black symbol.
// Artwork lives in public/pictograms/ghsNN.svg (see ADR-0016).
export const PICTOGRAMS: Record<string, { label: string; src: string }> = {
  GHS01: { label: "Explosive", src: "/pictograms/ghs01.svg" },
  GHS02: { label: "Flammable", src: "/pictograms/ghs02.svg" },
  GHS03: { label: "Oxidizing", src: "/pictograms/ghs03.svg" },
  GHS04: { label: "Gas under pressure", src: "/pictograms/ghs04.svg" },
  GHS05: { label: "Corrosive", src: "/pictograms/ghs05.svg" },
  GHS06: { label: "Toxic", src: "/pictograms/ghs06.svg" },
  GHS07: { label: "Irritant or harmful", src: "/pictograms/ghs07.svg" },
  GHS08: { label: "Serious health hazard", src: "/pictograms/ghs08.svg" },
  GHS09: { label: "Environmental hazard", src: "/pictograms/ghs09.svg" },
};

export function pictogramLabel(code: string): string {
  return PICTOGRAMS[code]?.label ?? code;
}

export function Pictogram({ code, showLabel = false, size = 48, decorative = false }: { code: string; showLabel?: boolean; size?: number; decorative?: boolean }) {
  const p = PICTOGRAMS[code];
  if (!p) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {/* eslint-disable-next-line @next/next/no-img-element -- static official SVG, no optimization needed */}
      <img src={p.src} alt={decorative ? "" : `${p.label} (${code})`} width={size} height={size} className="shrink-0" />
      {showLabel && <span className="text-sm font-bold">{p.label}</span>}
    </span>
  );
}
