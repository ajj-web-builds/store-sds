import { json, withEditor } from "@/lib/auth";
import { extractSuggestions } from "@/lib/extract";
import { StorageError, selectAdapter } from "@/lib/storage";
import { MAX_PDF_BYTES, checkPdf, nameFromFile, newPdfKey, sha256 } from "@/lib/upload";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** AC-18, AC-19: validate the PDF, store it, and return suggested metadata for the editor to review. */
export const POST = withEditor(async (request) => {
  // Cheap early rejection before reading the body.
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_PDF_BYTES + 64 * 1024) {
    return json({ error: "That file is too big. The limit is 4 MB. Try a smaller or compressed PDF." }, 413);
  }
  let file: FormDataEntryValue | null;
  try {
    file = (await request.formData()).get("file");
  } catch {
    return json({ error: "The upload could not be read. Please choose the PDF again." }, 400);
  }
  if (!(file instanceof File)) return json({ error: "Choose a PDF file to upload." }, 400);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkPdf(bytes);
  if (!check.ok) return json({ error: check.error }, check.status);

  const fallbackName = nameFromFile(file.name);
  const pdfKey = newPdfKey(fallbackName);
  try {
    await selectAdapter().putPdf(pdfKey, bytes);
  } catch (e) {
    if (e instanceof StorageError) return json({ error: e.message }, 503);
    throw e;
  }
  const suggestions = await extractSuggestions(bytes, fallbackName);
  return json({ pdfKey, pdfSha256: sha256(bytes), suggestions });
});
