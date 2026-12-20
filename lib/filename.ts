/** Safe ASCII file name for Content-Disposition. */
export function safeFileName(name: string, fallback = "sds"): string {
  const base = name.normalize("NFKD").replace(/[^A-Za-z0-9._ -]+/g, "").replace(/\.{2,}/g, ".").trim().replace(/\s+/g, "-").slice(0, 80);
  return `${base || fallback}.pdf`;
}

/** Name guess from the last part of a PDF link, e.g. ".../Bleach_SDS.pdf" -> "Bleach SDS". */
export function nameFromUrl(url: string): string {
  let segment = "";
  try {
    segment = new URL(url).pathname.split("/").pop() ?? "";
    segment = decodeURIComponent(segment);
  } catch {
    /* keep what we have */
  }
  return segment.replace(/\.pdf$/i, "").replace(/[_\-.+]+/g, " ").trim().slice(0, 100);
}
