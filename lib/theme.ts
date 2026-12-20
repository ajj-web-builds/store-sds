/** Single source of truth for the theme: 16 SDS sections as a color wheel on navy.  Wheel colors are muted ~10% in saturation (Anthony, PR #7); text colors re-checked for AA. */
export type Wedge = { n: number; name: string; color: string; text: "#0B1B3A" | "#FFFFFF" };

export const NAVY = "#0B1B3A";
export const NAVY_SURFACE = "#142B55";
export const BINDER_YELLOW = "#FFD500";

export const WEDGES: readonly Wedge[] = [
  { n: 1, name: "Identification", color: "#2CCCE4", text: "#0B1B3A" },
  { n: 2, name: "Hazard identification", color: "#42B9EE", text: "#0B1B3A" },
  { n: 3, name: "Composition", color: "#C6B9F9", text: "#0B1B3A" },
  { n: 4, name: "First-aid measures", color: "#EE79B6", text: "#0B1B3A" },
  { n: 5, name: "Fire-fighting measures", color: "#D34EE7", text: "#0B1B3A" },
  { n: 6, name: "Accidental release", color: "#F4788A", text: "#0B1B3A" },
  { n: 7, name: "Handling and storage", color: "#F9A8B2", text: "#0B1B3A" },
  { n: 8, name: "Exposure controls / PPE", color: "#F19346", text: "#0B1B3A" },
  { n: 9, name: "Physical and chemical properties", color: "#EFC520", text: "#0B1B3A" },
  { n: 10, name: "Stability and reactivity", color: "#F4DA50", text: "#0B1B3A" },
  { n: 11, name: "Toxicological information", color: "#9EA33F", text: "#0B1B3A" },
  { n: 12, name: "Ecological information", color: "#B1995F", text: "#0B1B3A" },
  { n: 13, name: "Disposal considerations", color: "#E5D7BA", text: "#0B1B3A" },
  { n: 14, name: "Transport information", color: "#495567", text: "#FFFFFF" },
  { n: 15, name: "Regulatory information", color: "#667489", text: "#FFFFFF" },
  { n: 16, name: "Other information", color: "#14716A", text: "#FFFFFF" },
];

function hash(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h;
}

/** Vivid wedges used for categories (cyan, sky, lavender, pink, magenta, coral, orange, yellow, olive, teal). Never the gray/slate or beige wedges. */
export const CATEGORY_WEDGES: readonly number[] = [1, 2, 3, 4, 5, 6, 8, 9, 11, 16];

/** Fixed colors for the sample categories so every chip is distinct. */
const KNOWN: ReadonlyMap<string, number> = new Map([
  ["cleaning", 1],
  ["sanitizer", 5],
  ["kitchen", 9],
  ["floor care", 3],
  ["fuel and gas", 8],
  ["maintenance", 2],
  ["hygiene", 4],
]);

/** Deterministic vivid wedge for a category name. */
export function wedgeFor(category: string): Wedge {
  const key = category.trim().toLowerCase();
  const n = KNOWN.get(key) ?? CATEGORY_WEDGES[hash(key) % CATEGORY_WEDGES.length];
  return WEDGES[n - 1];
}
