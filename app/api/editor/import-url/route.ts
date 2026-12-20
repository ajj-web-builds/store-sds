import { json, withEditor } from "@/lib/auth";
import { extractSuggestions } from "@/lib/extract";
import { SafeFetchError, safeFetchPdf } from "@/lib/safe-fetch";
import { StorageError, selectAdapter } from "@/lib/storage";
import { newPdfKey, sha256 } from "@/lib/upload";
import { badBody, readJson } from "@/lib/editor-api";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

const safeDecode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};

/** AC-24, AC-25: fetch a pasted HTTPS PDF safely, store it, and return suggestions. Nothing is added to the catalog yet. */
export const POST = withEditor(async (request) => {
  const body = await readJson(request);
  if (!body || typeof body.url !== "string") return badBody();
  let fetched;
  try {
    fetched = await safeFetchPdf(body.url);
  } catch (e) {
    if (e instanceof SafeFetchError) return json({ error: e.message, code: e.code }, e.code === "too-big" ? 413 : e.code === "network" || e.code === "timeout" ? 502 : 400);
    throw e;
  }
  const lastSegment = new URL(fetched.finalUrl).pathname.split("/").pop() ?? "";
  const fallbackName = safeDecode(lastSegment).replace(/\.pdf$/i, "").replace(/[_\-.+]+/g, " ").trim().slice(0, 100);
  const pdfKey = newPdfKey(fallbackName || "imported-sds");
  try {
    await selectAdapter().putPdf(pdfKey, fetched.bytes);
  } catch (e) {
    if (e instanceof StorageError) return json({ error: e.message }, 503);
    throw e;
  }
  const suggestions = await extractSuggestions(fetched.bytes, fallbackName);
  return json({ pdfKey, pdfSha256: sha256(fetched.bytes), sourceUrl: new URL(body.url.trim()).href, suggestions });
});
