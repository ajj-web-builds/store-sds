import { createChemical, parseChemicalInput } from "@/lib/catalog-ops";
import { extractSuggestions } from "@/lib/extract";
import { StorageError, getCatalog, type StorageAdapter } from "@/lib/storage";
import type { Chemical } from "@/lib/types";
import { checkPdf, newPdfKey, sha256 } from "@/lib/upload";

/** Change log name for anything a store user adds without signing in. */
export const PUBLIC_ACTOR = "public";

export class PublicAddError extends Error {
  constructor(
    readonly status: 400 | 413,
    message: string,
  ) {
    super(message);
  }
}

export type PublicAddResult =
  | { status: "added"; id: string; name: string }
  | { status: "exists"; id: string; name: string; archived: boolean };

const MAX_TRIES = 3;

/**
 * Adds one PDF to the catalog for a store user. Add-only: it never edits, replaces, archives,
 * restores or deletes an existing chemical and never touches settings. A PDF whose SHA-256 is
 * already stored (active or archived) is not added again. Auto-filled fields, including NFPA and
 * HMIS ratings, are kept; the category stays "Other" and an editor can fix details later.
 */
export async function addPublicPdf(
  adapter: StorageAdapter,
  bytes: Uint8Array,
  opts: { fallbackName: string; sourceUrl: string | null },
  now: Date = new Date(),
): Promise<PublicAddResult> {
  const check = checkPdf(bytes);
  if (!check.ok) throw new PublicAddError(check.status, check.error);
  const hash = sha256(bytes);
  const existing = (list: Chemical[]) => list.find((c) => c.pdfSha256 === hash);
  const found = (c: Chemical): PublicAddResult => ({ status: "exists", id: c.id, name: c.name, archived: c.status === "archived" });

  const first = existing((await getCatalog(adapter)).chemicals);
  if (first) return found(first);

  const suggestions = await extractSuggestions(bytes, opts.fallbackName);
  const input = parseChemicalInput({
    ...suggestions,
    name: suggestions.name || opts.fallbackName || "Unnamed safety data sheet",
    category: "Other",
  });
  const pdfKey = newPdfKey(input.name);
  await adapter.putPdf(pdfKey, bytes);

  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const current = await getCatalog(adapter);
    const dup = existing(current.chemicals);
    if (dup) return found(dup);
    const { catalog, chemical } = createChemical(current, input, { pdfKey, pdfSha256: hash, sourceUrl: opts.sourceUrl }, PUBLIC_ACTOR, now);
    try {
      await adapter.saveCatalog(catalog, current.version);
      return { status: "added", id: chemical.id, name: chemical.name };
    } catch (e) {
      if (!(e instanceof StorageError && e.code === "conflict")) throw e;
    }
  }
  throw new StorageError("conflict", "Someone else saved at the same time. Please try again.");
}
