import { json } from "@/lib/auth";
import { CatalogError } from "@/lib/catalog-ops";
import { readJson } from "@/lib/editor-api";
import { nameFromUrl } from "@/lib/filename";
import { PublicAddError, addPublicPdf } from "@/lib/public-add";
import { SafeFetchError, safeFetchPdf } from "@/lib/safe-fetch";
import { StorageError, selectAdapter } from "@/lib/storage";
import { MAX_PDF_BYTES, nameFromFile } from "@/lib/upload";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

/**
 * AC-5, AC-6: anyone can add a sheet. JSON { url } fetches a found HTTPS PDF with the safe fetch rules;
 * multipart `file` uploads a PDF. Add-only (AC-7); an already stored PDF is reported, not duplicated (AC-8).
 * PATCH, PUT and DELETE are not exported, so editing and deleting stay in /api/editor behind sign-in.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const type = request.headers.get("content-type") ?? "";
    if (type.startsWith("multipart/form-data")) return await fromUpload(request);
    return await fromUrl(request);
  } catch (e) {
    if (e instanceof PublicAddError || e instanceof CatalogError) return json({ error: e.message }, e.status);
    if (e instanceof StorageError) return json({ error: e.message }, e.code === "conflict" ? 409 : 503);
    if (e instanceof SafeFetchError) {
      return json({ error: e.message, code: e.code }, e.code === "too-big" ? 413 : e.code === "network" || e.code === "timeout" ? 502 : 400);
    }
    throw e;
  }
}

async function fromUpload(request: Request): Promise<Response> {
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
  return json(await addPublicPdf(selectAdapter(), bytes, { fallbackName: nameFromFile(file.name), sourceUrl: null }));
}

async function fromUrl(request: Request): Promise<Response> {
  const body = await readJson(request);
  if (!body || typeof body.url !== "string") return json({ error: "The request could not be read." }, 400);
  const fetched = await safeFetchPdf(body.url);
  return json(await addPublicPdf(selectAdapter(), fetched.bytes, { fallbackName: nameFromUrl(fetched.finalUrl), sourceUrl: new URL(body.url.trim()).href }));
}
