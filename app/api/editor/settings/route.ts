import { withEditor } from "@/lib/auth";
import { parseSettings, updateSettings } from "@/lib/catalog-ops";
import { badBody, mutateCatalog, readJson } from "@/lib/editor-api";

export const dynamic = "force-dynamic";

/** AC-27: body { version, settings: { siteName, emergencyNumbers } }. Version-checked and change-logged. */
export const PATCH = withEditor(async (request, email) => {
  const body = await readJson(request);
  if (!body) return badBody();
  return mutateCatalog(body.version, (catalog) => updateSettings(catalog, parseSettings(body.settings), email));
});
