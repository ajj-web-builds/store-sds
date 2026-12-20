/** Single source of truth for the theme: 16 SDS sections as a color wheel on navy. */
export type Wedge = { n: number; name: string; color: string; text: "#0B1B3A" | "#FFFFFF" };

export const NAVY = "#0B1B3A";
export const NAVY_SURFACE = "#142B55";
export const BINDER_YELLOW = "#FFD500";

export const WEDGES: readonly Wedge[] = [
  { n: 1, name: "Identification", color: "#22D3EE", text: "#0B1B3A" },
  { n: 2, name: "Hazard identification", color: "#38BDF8", text: "#0B1B3A" },
  { n: 3, name: "Composition", color: "#C4B5FD", text: "#0B1B3A" },
  { n: 4, name: "First-aid measures", color: "#F472B6", text: "#0B1B3A" },
  { n: 5, name: "Fire-fighting measures", color: "#D946EF", text: "#0B1B3A" },
  { n: 6, name: "Accidental release", color: "#FB7185", text: "#0B1B3A" },
  { n: 7, name: "Handling and storage", color: "#FDA4AF", text: "#0B1B3A" },
  { n: 8, name: "Exposure controls / PPE", color: "#FB923C", text: "#0B1B3A" },
  { n: 9, name: "Physical and chemical properties", color: "#FACC15", text: "#0B1B3A" },
  { n: 10, name: "Stability and reactivity", color: "#FDE047", text: "#0B1B3A" },
  { n: 11, name: "Toxicological information", color: "#A3A83A", text: "#0B1B3A" },
  { n: 12, name: "Ecological information", color: "#B59B5B", text: "#0B1B3A" },
  { n: 13, name: "Disposal considerations", color: "#E7D8B8", text: "#0B1B3A" },
  { n: 14, name: "Transport information", color: "#475569", text: "#FFFFFF" },
  { n: 15, name: "Regulatory information", color: "#64748B", text: "#FFFFFF" },
  { n: 16, name: "Other information", color: "#0F766E", text: "#FFFFFF" },
];

function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Deterministic wedge for a category name. */
export function wedgeFor(category: string): Wedge {
  return WEDGES[hash(category.trim().toLowerCase()) % WEDGES.length];
}
