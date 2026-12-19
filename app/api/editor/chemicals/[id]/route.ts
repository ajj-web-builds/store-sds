import { withEditor } from "@/lib/auth";
import { CatalogError, archiveChemical, editChemical, parseChemicalInput, restoreChemical } from "@/lib/catalog-ops";
import { badBody, mutateCatalog, readJson } from "@/lib/editor-api";

export const dynamic = "force-dynamic";

/** AC-20: body { version, action: "edit" | "archive" | "restore", fields? }. */
export const PATCH = withEditor(async (request, email, ctx) => {
  const { id } = await ctx.params;
  const body = await readJson(request);
  if (!body) return badBody();
  return mutateCatalog(body.version, (catalog) => {
    switch (body.action) {
      case "edit":
        return editChemical(catalog, id, parseChemicalInput(body.fields), email);
      case "archive":
        return archiveChemical(catalog, id, email);
      case "restore":
        return restoreChemical(catalog, id, email);
      default:
        throw new CatalogError(400, "Unknown action.");
    }
  });
});
