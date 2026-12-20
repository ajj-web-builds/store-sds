import type { Chemical } from "@/lib/types";

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");

function haystack(c: Chemical): string {
  return norm([c.name, ...c.synonyms, c.manufacturer, c.category, c.location].join(" "));
}

/** Case-insensitive; every typed word must appear as a partial match (AC-2). */
export function searchChemicals(list: Chemical[], query: string, category: string | null): Chemical[] {
  const words = norm(query).split(/\s+/).filter(Boolean);
  return list.filter((c) => {
    if (category && c.category !== category) return false;
    if (words.length === 0) return true;
    const h = haystack(c);
    return words.every((w) => h.includes(w));
  });
}

export function categoriesOf(list: Chemical[]): string[] {
  return [...new Set(list.map((c) => c.category))].sort((a, b) => a.localeCompare(b));
}
