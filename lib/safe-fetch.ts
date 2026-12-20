import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { MAX_PDF_BYTES } from "@/lib/upload";

export const MAX_REDIRECTS = 3;
export const FETCH_TIMEOUT_MS = 15_000;

export class SafeFetchError extends Error {
  constructor(
    readonly code: "bad-url" | "blocked" | "redirects" | "timeout" | "http" | "too-big" | "not-pdf" | "network",
    message: string,
  ) {
    super(message);
  }
}

/** True for IPv4 ranges that must never be fetched (private, loopback, link-local, metadata, multicast, reserved). */
export function isBlockedIPv4(ip: string): boolean {
  const p = ip.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b, c] = p;
  return (
    a === 0 || // "this" network
    a === 10 ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT
    a === 127 ||
    (a === 169 && b === 254) || // link-local incl. cloud metadata 169.254.169.254
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 0 && c === 0) ||
    (a === 192 && b === 0 && c === 2) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113) ||
    a >= 224 // multicast, reserved, broadcast
  );
}

/** Parses an IPv6 literal into 16 bytes, or null when it is not valid IPv6. */
export function parseIPv6(input: string): number[] | null {
  let s = input.replace(/^\[|\]$/g, "");
  const zone = s.indexOf("%");
  if (zone >= 0) s = s.slice(0, zone);
  if (isIP(s) !== 6) return null;
  // Convert an embedded dotted IPv4 tail into two hex groups.
  const dotted = /^(.*:)(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (dotted) {
    const v4 = dotted[2].split(".").map(Number);
    s = `${dotted[1]}${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 0) return null;
  const groups = [...head, ...Array<string>(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.length !== 8) return null;
  const bytes: number[] = [];
  for (const g of groups) {
    const n = parseInt(g, 16);
    if (!/^[0-9a-f]{1,4}$/i.test(g) || Number.isNaN(n)) return null;
    bytes.push(n >> 8, n & 255);
  }
  return bytes;
}

/** True for IPv6 addresses that must never be fetched. Embedded IPv4 (mapped, NAT64, 6to4) is checked as IPv4. */
export function isBlockedIPv6(ip: string): boolean {
  const b = parseIPv6(ip);
  if (!b) return true;
  const embedded = (i: number) => `${b[i]}.${b[i + 1]}.${b[i + 2]}.${b[i + 3]}`;
  const zeroTo = (n: number) => b.slice(0, n).every((x) => x === 0);
  if (zeroTo(10) && b[10] === 0xff && b[11] === 0xff) return isBlockedIPv4(embedded(12)); // ::ffff:a.b.c.d
  if (zeroTo(12)) return true; // ::, ::1 and IPv4-compatible ::a.b.c.d
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && b.slice(4, 12).every((x) => x === 0)) {
    return isBlockedIPv4(embedded(12)); // 64:ff9b::/96 NAT64
  }
  if (b[0] === 0x20 && b[1] === 0x02) return isBlockedIPv4(embedded(2)); // 6to4
  if (b[0] === 0x01 && b[1] === 0x00 && b.slice(2, 8).every((x) => x === 0)) return true; // 100::/64 discard
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x00 && b[3] === 0x00) return true; // Teredo
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return true; // documentation
  if ((b[0] & 0xfe) === 0xfc) return true; // fc00::/7 unique local
  if (b[0] === 0xfe && (b[1] & 0xc0) >= 0x80) return true; // fe80::/10 link-local and fec0::/10 site-local
  if (b[0] === 0xff) return true; // multicast
  return false;
}

export function isBlockedIp(ip: string): boolean {
  const family = isIP(ip.replace(/^\[|\]$/g, ""));
  if (family === 4) return isBlockedIPv4(ip);
  if (family === 6) return isBlockedIPv6(ip);
  return true;
}

/** Validates the shape of a URL before any network call: HTTPS only, no credentials. */
export function parseSafeUrl(raw: string): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new SafeFetchError("bad-url", "That does not look like a web address. Paste the full link, starting with https://");
  }
  if (url.protocol !== "https:") throw new SafeFetchError("bad-url", "Only secure https:// links can be imported.");
  if (url.username || url.password) throw new SafeFetchError("bad-url", "Links that contain a username or password are not allowed.");
  if (!url.hostname) throw new SafeFetchError("bad-url", "That link has no website name.");
  return url;
}

export type Lookup = (hostname: string) => Promise<{ address: string; family: number }[]>;
export type SafeFetchDeps = {
  lookup?: Lookup;
  fetch?: typeof fetch;
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
};

const defaultLookup: Lookup = (h) => dnsLookup(h, { all: true });

/** Resolves the host and rejects when any address is blocked. IP literals are checked directly. */
export async function assertPublicHost(url: URL, lookup: Lookup = defaultLookup): Promise<void> {
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const blocked = () => new SafeFetchError("blocked", "That address points to a private or restricted network, so it cannot be imported.");
  if (isIP(host)) {
    if (isBlockedIp(host)) throw blocked();
    return;
  }
  let addresses: { address: string }[];
  try {
    addresses = await lookup(host);
  } catch {
    throw new SafeFetchError("network", "That website could not be found. Check the link and try again.");
  }
  if (addresses.length === 0 || addresses.some((a) => isBlockedIp(a.address))) throw blocked();
}

async function readCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const tooBig = () => new SafeFetchError("too-big", "That PDF is too big. The limit is 4 MB.");
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) {
    await res.body?.cancel().catch(() => {});
    throw tooBig();
  }
  if (!res.body) return new Uint8Array(0);
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw tooBig();
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/**
 * AC-24: fetch a PDF from an untrusted URL. HTTPS only, no credentials, every hop's DNS result checked,
 * manual redirects (max 3), overall timeout, size cap and %PDF- magic bytes.
 */
export async function safeFetchPdf(raw: string, deps: SafeFetchDeps = {}): Promise<{ bytes: Uint8Array; finalUrl: string }> {
  const doFetch = deps.fetch ?? fetch;
  const maxBytes = deps.maxBytes ?? MAX_PDF_BYTES;
  const maxRedirects = deps.maxRedirects ?? MAX_REDIRECTS;
  const timeoutMs = deps.timeoutMs ?? FETCH_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const timedOut = () => new SafeFetchError("timeout", "That website took too long to answer. Try again or download the PDF and upload it instead.");
  try {
    let url = parseSafeUrl(raw);
    for (let hop = 0; ; hop++) {
      await assertPublicHost(url, deps.lookup);
      let res: Response;
      try {
        res = await doFetch(url.href, {
          redirect: "manual",
          signal: controller.signal,
          headers: { Accept: "application/pdf", "User-Agent": "StoreSDS/1.0 (safety data sheet import)" },
        });
      } catch {
        throw controller.signal.aborted ? timedOut() : new SafeFetchError("network", "That website could not be reached. Try again or upload the PDF instead.");
      }
      if (res.status >= 300 && res.status < 400) {
        await res.body?.cancel().catch(() => {});
        const location = res.headers.get("location");
        if (!location) throw new SafeFetchError("http", "That website sent a broken redirect.");
        if (hop >= maxRedirects) throw new SafeFetchError("redirects", "That link redirects too many times.");
        let next: string;
        try {
          next = new URL(location, url).href;
        } catch {
          throw new SafeFetchError("http", "That website sent a broken redirect.");
        }
        url = parseSafeUrl(next); // re-validate scheme and credentials on every hop
        continue;
      }
      if (!res.ok) {
        await res.body?.cancel().catch(() => {});
        throw new SafeFetchError("http", `That website answered with an error (${res.status}). Download the PDF and upload it instead.`);
      }
      let bytes: Uint8Array;
      try {
        bytes = await readCapped(res, maxBytes);
      } catch (e) {
        if (e instanceof SafeFetchError) throw e;
        throw controller.signal.aborted ? timedOut() : new SafeFetchError("network", "The download was interrupted. Try again.");
      }
      if (new TextDecoder("latin1").decode(bytes.subarray(0, 5)) !== "%PDF-") {
        throw new SafeFetchError("not-pdf", "That link is not a PDF. Open it in your browser, download the PDF, and upload it instead.");
      }
      return { bytes, finalUrl: url.href };
    }
  } finally {
    clearTimeout(timer);
  }
}
