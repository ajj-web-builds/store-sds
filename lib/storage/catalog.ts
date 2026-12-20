import { parseRatings } from "@/lib/ratings";
import type { Catalog, Chemical } from "@/lib/types";

/** Validates untrusted JSON into a Catalog. Returns null when it is unusable. */
export function parseCatalog(input: unknown): Catalog | null {
  if (!input || typeof input !== "object") return null;
  const raw = input as Record<string, unknown>;
  if (!Array.isArray(raw.chemicals)) return null;
  const chemicals: Chemical[] = [];
  for (const item of raw.chemicals) {
    if (!item || typeof item !== "object") return null;
    const c = item as Record<string, unknown>;
    if (typeof c.id !== "string" || !/^[a-z0-9-]{1,80}$/.test(c.id)) return null;
    if (typeof c.name !== "string" || typeof c.pdfKey !== "string") return null;
    const str = (v: unknown, d = "") => (typeof v === "string" ? v : d);
    const arr = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    const signal = c.signalWord === "DANGER" || c.signalWord === "WARNING" || c.signalWord === "NONE" ? c.signalWord : null;
    chemicals.push({
      id: c.id,
      name: c.name,
      synonyms: arr(c.synonyms),
      manufacturer: str(c.manufacturer),
      revisionDate: str(c.revisionDate),
      category: str(c.category, "Other"),
      location: str(c.location),
      signalWord: signal,
      pictograms: arr(c.pictograms),
      hazardStatements: arr(c.hazardStatements),
      firstAid: str(c.firstAid),
      emergencyPhone: str(c.emergencyPhone),
      ppe: str(c.ppe),
      // Only records that have ratings get the field, so older records read back unchanged (issue #12, AC-1).
      ...(c.ratings && typeof c.ratings === "object" ? { ratings: parseRatings(c.ratings) } : {}),
      pdfKey: c.pdfKey,
      pdfSha256: str(c.pdfSha256),
      source: c.source === "upload" || c.source === "web" ? c.source : "sample",
      sourceUrl: typeof c.sourceUrl === "string" ? c.sourceUrl : null,
      status: c.status === "archived" ? "archived" : "active",
      createdAt: str(c.createdAt),
      updatedAt: str(c.updatedAt),
      updatedBy: str(c.updatedBy),
    });
  }
  const s = (raw.settings ?? {}) as Record<string, unknown>;
  const numbers = Array.isArray(s.emergencyNumbers)
    ? s.emergencyNumbers.flatMap((n) => {
        const o = n as Record<string, unknown>;
        return typeof o?.label === "string" && typeof o?.phone === "string" ? [{ label: o.label, phone: o.phone }] : [];
      })
    : [];
  return {
    version: typeof raw.version === "number" ? raw.version : 1,
    settings: { siteName: typeof s.siteName === "string" && s.siteName ? s.siteName : "Store", emergencyNumbers: numbers },
    chemicals,
    changeLog: Array.isArray(raw.changeLog) ? (raw.changeLog as Catalog["changeLog"]) : [],
  };
}
