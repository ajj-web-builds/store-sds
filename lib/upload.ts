import { createHash, randomUUID } from "node:crypto";

export const MAX_PDF_BYTES = 4 * 1024 * 1024;

export type PdfCheck = { ok: true } | { ok: false; status: 400 | 413; error: string };

/** AC-18: only real PDFs (magic bytes), at most 4 MB. Plain-English errors. */
export function checkPdf(bytes: Uint8Array): PdfCheck {
  if (bytes.byteLength === 0) return { ok: false, status: 400, error: "That file is empty. Choose a Safety Data Sheet PDF." };
  if (bytes.byteLength > MAX_PDF_BYTES) {
    return { ok: false, status: 413, error: "That file is too big. The limit is 4 MB. Try a smaller or compressed PDF." };
  }
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 5));
  if (head !== "%PDF-") return { ok: false, status: 400, error: "That file is not a PDF. Choose a Safety Data Sheet saved as a PDF." };
  return { ok: true };
}

export function slugify(name: string): string {
  const s = name
    .toLowerCase()
    .replace(/\.pdf$/i, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/g, "");
  return s || "sds";
}

/** Server-chosen storage key; never derived from client paths. */
export function newPdfKey(name: string): string {
  return `${slugify(name)}-${randomUUID().slice(0, 8)}.pdf`;
}

export function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/** Pretty name guess from a file name, e.g. "bleach_sds-2024.pdf" -> "Bleach Sds 2024". */
export function nameFromFile(fileName: string): string {
  return fileName
    .replace(/\.pdf$/i, "")
    .replace(/[_\-.]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b[a-z]/g, (c) => c.toUpperCase())
    .slice(0, 100);
}
