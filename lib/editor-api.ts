import { json } from "@/lib/auth";
import { CatalogError } from "@/lib/catalog-ops";
import { StorageError, getCatalog, selectAdapter } from "@/lib/storage";
import type { Catalog } from "@/lib/types";

/**
 * Loads the catalog, checks the editor's version still matches (AC-21), applies a change and saves.
 * Turns known failures into plain-English JSON errors.
 */
export async function mutateCatalog(
  clientVersion: unknown,
  apply: (catalog: Catalog) => Catalog | Promise<Catalog>,
): Promise<Response> {
  try {
    const adapter = selectAdapter();
    const current = await getCatalog(adapter);
    if (typeof clientVersion !== "number" || clientVersion !== current.version) {
      return json({ error: "The list changed since you opened this page. Reload, then try again.", code: "conflict" }, 409);
    }
    const saved = await adapter.saveCatalog(await apply(current), current.version);
    return json({ version: saved.version, chemicals: saved.chemicals, settings: saved.settings });
  } catch (e) {
    if (e instanceof CatalogError) return json({ error: e.message }, e.status);
    if (e instanceof StorageError) return json({ error: e.message, code: e.code }, e.code === "conflict" ? 409 : 503);
    throw e;
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export const badBody = () => json({ error: "The request could not be read." }, 400);
