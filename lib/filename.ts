/** Safe ASCII file name for Content-Disposition. */
export function safeFileName(name: string, fallback = "sds"): string {
  const base = name.normalize("NFKD").replace(/[^A-Za-z0-9._ -]+/g, "").replace(/\.{2,}/g, ".").trim().replace(/\s+/g, "-").slice(0, 80);
  return `${base || fallback}.pdf`;
}
