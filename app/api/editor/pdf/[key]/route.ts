import { json, withEditor } from "@/lib/auth";
import { pdfResponse } from "@/lib/pdf-response";
import { StorageError, selectAdapter } from "@/lib/storage";
import { safeKey } from "@/lib/storage/files";

export const dynamic = "force-dynamic";

/** AC-25: lets a signed-in editor preview a pending (not yet saved) upload or import. */
export const GET = withEditor(async (_request, _email, ctx) => {
  const { key } = await ctx.params;
  const safe = safeKey(key ?? "");
  if (!safe) return json({ error: "That file name is not valid." }, 400);
  try {
    const bytes = await selectAdapter().getPdf(safe);
    if (!bytes) return json({ error: "That PDF was not found." }, 404);
    return pdfResponse(bytes, safe.replace(/\.pdf$/i, ""), "inline");
  } catch (e) {
    if (e instanceof StorageError) return json({ error: e.message }, 503);
    throw e;
  }
});
