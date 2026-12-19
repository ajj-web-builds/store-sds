import { json, withEditor } from "@/lib/auth";
import { CatalogError, createChemical, parseChemicalInput, parseSourceUrl } from "@/lib/catalog-ops";
import { badBody, mutateCatalog, readJson } from "@/lib/editor-api";
import { getCatalog, selectAdapter } from "@/lib/storage";
import { safeKey } from "@/lib/storage/files";

export const dynamic = "force-dynamic";

/** All chemicals including archived, for the editor list. */
export const GET = withEditor(async () => {
  const catalog = await getCatalog(selectAdapter());
  return json({ version: catalog.version, chemicals: catalog.chemicals, settings: catalog.settings });
});

/** AC-19, AC-20: create a chemical from an uploaded PDF after the editor confirmed the fields. */
export const POST = withEditor(async (request, email) => {
  const body = await readJson(request);
  if (!body) return badBody();
  return mutateCatalog(body.version, async (catalog) => {
    const input = parseChemicalInput(body.fields);
    const pdfKey = typeof body.pdfKey === "string" ? safeKey(body.pdfKey) : null;
    if (!pdfKey || !(await selectAdapter().getPdf(pdfKey))) {
      throw new CatalogError(400, "Upload the PDF again before saving.");
    }
    const sha = typeof body.pdfSha256 === "string" && /^[a-f0-9]{64}$/.test(body.pdfSha256) ? body.pdfSha256 : "";
    return createChemical(catalog, input, { pdfKey, pdfSha256: sha, sourceUrl: parseSourceUrl(body.sourceUrl) }, email).catalog;
  });
});
