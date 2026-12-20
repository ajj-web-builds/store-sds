export const LOOKUP_ENDPOINT = "https://lite.duckduckgo.com/lite/";
export const LOOKUP_USER_AGENT = "StoreSDS/1.0 (store safety data sheet lookup; editor-initiated)";

export type Candidate = { title: string; site: string; url: string; likelyPdf: boolean };
export type LookupResult =
  | { status: "ok"; results: Candidate[]; searchUrl: string }
  | { status: "unavailable"; reason: "challenge" | "error" | "no-results"; searchUrl: string };

/** Link for the editor to run the same search in their own browser. */
export const browserSearchUrl = (query: string) => `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function removeTags(s: string): string {
  let prev: string;
  let out = s;
  do {
    prev = out;
    out = out.replace(/<[^>]*>/g, "");
  } while (out !== prev);
  return out;
}

const stripTags = (s: string) =>
  removeTags(decodeEntities(removeTags(s)))
    .replace(/[<>]/g, "")
    .replace(/\s+/g, " ")
    .trim();

/** True when DuckDuckGo answered with its bot check instead of results. */
export function isChallenge(status: number, html: string): boolean {
  return status === 202 || status === 403 || status === 429 || /anomaly|captcha|bots use duckduckgo/i.test(html);
}

/** Turns a DuckDuckGo result href (often a //duckduckgo.com/l/?uddg=... redirect) into the real http(s) URL, or null. */
export function decodeResultHref(href: string): string | null {
  let u: URL;
  try {
    u = new URL(decodeEntities(href), "https://duckduckgo.com");
  } catch {
    return null;
  }
  const target = u.searchParams.get("uddg");
  let real: URL;
  try {
    if (target) real = new URL(target);
    else if (/(^|\.)duckduckgo\.com$/i.test(u.hostname)) return null; // ads, internal links
    else real = u;
  } catch {
    return null;
  }
  if (real.protocol !== "https:" && real.protocol !== "http:") return null;
  if (/(^|\.)duckduckgo\.com$/i.test(real.hostname)) return null;
  return real.href;
}

export function isLikelyPdf(url: string, title: string): boolean {
  try {
    if (/\.pdf$/i.test(new URL(url).pathname)) return true;
  } catch {
    /* fall through */
  }
  return /\[pdf\]/i.test(title);
}

/** AC-23: parses DuckDuckGo Lite HTML into candidates, likely PDFs first. Never throws. */
export function parseLite(html: string, limit = 10): Candidate[] {
  const out: Candidate[] = [];
  const seen = new Set<string>();
  for (const m of html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)) {
    const attrs = m[1];
    if (!/class\s*=\s*['"][^'"]*result-link/i.test(attrs)) continue;
    const href = /href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(attrs);
    const url = href ? decodeResultHref(href[1] ?? href[2] ?? "") : null;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    const title = stripTags(m[2]) || url;
    out.push({ title: title.slice(0, 200), site: new URL(url).hostname.replace(/^www\./, ""), url, likelyPdf: isLikelyPdf(url, title) });
  }
  const score = (c: Candidate) => (c.likelyPdf ? 2 : 0) + (/\b(sds|msds|safety data sheet)\b/i.test(`${c.title} ${c.url}`) ? 1 : 0);
  return out
    .map((c, i) => ({ c, i }))
    .sort((a, b) => score(b.c) - score(a.c) || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.c);
}

/** Searches DuckDuckGo Lite. Challenge pages, errors and empty results become an "unavailable" status for the UI. */
export async function lookupSds(query: string, doFetch: typeof fetch = fetch, timeoutMs = 8000): Promise<LookupResult> {
  const searchUrl = browserSearchUrl(`${query} safety data sheet`);
  const q = `${query} safety data sheet SDS pdf`;
  try {
    const res = await doFetch(LOOKUP_ENDPOINT, {
      method: "POST",
      headers: { "User-Agent": LOOKUP_USER_AGENT, "Content-Type": "application/x-www-form-urlencoded", Accept: "text/html" },
      body: new URLSearchParams({ q }).toString(),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const html = (await res.text()).slice(0, 1_000_000);
    if (isChallenge(res.status, html)) return { status: "unavailable", reason: "challenge", searchUrl };
    if (!res.ok) return { status: "unavailable", reason: "error", searchUrl };
    const results = parseLite(html);
    if (results.length === 0) return { status: "unavailable", reason: "no-results", searchUrl };
    return { status: "ok", results, searchUrl };
  } catch {
    return { status: "unavailable", reason: "error", searchUrl };
  }
}
