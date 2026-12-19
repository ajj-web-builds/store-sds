import { slugify } from "@/lib/upload";
import type { Catalog, Chemical, SignalWord } from "@/lib/types";

/** Editable fields of a chemical (everything an editor can type or confirm). */
export type ChemicalInput = Pick<
  Chemical,
  | "name"
  | "synonyms"
  | "manufacturer"
  | "revisionDate"
  | "category"
  | "location"
  | "signalWord"
  | "pictograms"
  | "hazardStatements"
  | "firstAid"
  | "emergencyPhone"
  | "ppe"
>;

export class CatalogError extends Error {
  constructor(
    readonly status: 400 | 404,
    message: string,
  ) {
    super(message);
  }
}

const text = (v: unknown, max: number): string => (typeof v === "string" ? v.replace(/\u0000/g, "").trim().slice(0, max) : "");
const list = (v: unknown, max: number, each: number): string[] =>
  Array.isArray(v) ? v.map((x) => text(x, each)).filter(Boolean).slice(0, max) : [];

/** Server-side validation and cleanup of editor input. Never trust the client (AGENTS rule 11). */
export function parseChemicalInput(raw: unknown): ChemicalInput {
  if (!raw || typeof raw !== "object") throw new CatalogError(400, "The form data was missing.");
  const r = raw as Record<string, unknown>;
  const name = text(r.name, 120);
  if (!name) throw new CatalogError(400, "Enter the product name.");
  const revisionDate = text(r.revisionDate, 10);
  if (revisionDate && !/^\d{4}-\d{2}-\d{2}$/.test(revisionDate)) {
    throw new CatalogError(400, "Revision date must look like 2025-03-14.");
  }
  const signal = r.signalWord === "DANGER" || r.signalWord === "WARNING" || r.signalWord === "NONE" ? (r.signalWord as SignalWord) : null;
  const pictograms = [...new Set(list(r.pictograms, 9, 10))].filter((p) => /^GHS0[1-9]$/.test(p)).sort();
  return {
    name,
    synonyms: list(r.synonyms, 20, 60),
    manufacturer: text(r.manufacturer, 120),
    revisionDate,
    category: text(r.category, 40) || "Other",
    location: text(r.location, 120),
    signalWord: signal,
    pictograms,
    hazardStatements: list(r.hazardStatements, 20, 200),
    firstAid: text(r.firstAid, 1000),
    emergencyPhone: text(r.emergencyPhone, 40),
    ppe: text(r.ppe, 500),
  };
}

function uniqueId(catalog: Catalog, name: string): string {
  const base = slugify(name).slice(0, 60);
  const taken = new Set(catalog.chemicals.map((c) => c.id));
  if (!taken.has(base)) return base;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

const logged = (catalog: Catalog, chemicalId: string, action: string, by: string, now: Date): Catalog["changeLog"] => [
  ...catalog.changeLog,
  { at: now.toISOString(), by, chemicalId, action },
];

/** AC-20: every change returns a new catalog with a change log entry (editor email + ISO time). */
export function createChemical(
  catalog: Catalog,
  input: ChemicalInput,
  pdf: { pdfKey: string; pdfSha256: string },
  by: string,
  now: Date = new Date(),
): { catalog: Catalog; chemical: Chemical } {
  const at = now.toISOString();
  const chemical: Chemical = {
    ...input,
    id: uniqueId(catalog, input.name),
    ...pdf,
    source: "upload",
    sourceUrl: null,
    status: "active",
    createdAt: at,
    updatedAt: at,
    updatedBy: by,
  };
  return { catalog: { ...catalog, chemicals: [...catalog.chemicals, chemical], changeLog: logged(catalog, chemical.id, "create", by, now) }, chemical };
}

function change(catalog: Catalog, id: string, action: string, by: string, now: Date, patch: (c: Chemical) => Chemical): Catalog {
  if (!catalog.chemicals.some((c) => c.id === id)) throw new CatalogError(404, "That chemical was not found.");
  return {
    ...catalog,
    chemicals: catalog.chemicals.map((c) => (c.id === id ? { ...patch(c), updatedAt: now.toISOString(), updatedBy: by } : c)),
    changeLog: logged(catalog, id, action, by, now),
  };
}

export const editChemical = (catalog: Catalog, id: string, input: ChemicalInput, by: string, now = new Date()) =>
  change(catalog, id, "edit", by, now, (c) => ({ ...c, ...input }));

/** Archive hides the chemical everywhere but keeps its PDF. */
export const archiveChemical = (catalog: Catalog, id: string, by: string, now = new Date()) =>
  change(catalog, id, "archive", by, now, (c) => ({ ...c, status: "archived" }));

export const restoreChemical = (catalog: Catalog, id: string, by: string, now = new Date()) =>
  change(catalog, id, "restore", by, now, (c) => ({ ...c, status: "active" }));
