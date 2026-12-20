import { describe, expect, it, vi } from "vitest";
import { LOOKUP_ENDPOINT, LOOKUP_USER_AGENT, decodeResultHref, lookupSds, parseLite } from "@/lib/lookup";

const link = (href: string, title: string, cls = "result-link") => `<tr><td><a rel="nofollow" href="${href}" class='${cls}'>${title}</a></td></tr>`;
const uddg = (u: string) => `//duckduckgo.com/l/?uddg=${encodeURIComponent(u)}&amp;rut=abc`;

const page = [
  link(uddg("https://example.com/product-page"), "Bleach <b>Sanitizer</b> product page"),
  link(uddg("https://vendor.example/files/bleach-sds.pdf"), "Bleach SDS &amp; Safety"),
  link(uddg("https://www.other.example/sds"), "Bleach Safety Data Sheet"),
  link(uddg("https://vendor.example/files/bleach-sds.pdf"), "Duplicate"),
  link("//duckduckgo.com/y.js?ad_provider=x", "Sponsored ad"),
  link(uddg("javascript:alert(1)"), "Bad scheme"),
  `<a href="/other">not a result</a>`,
].join("\n");

describe("AC-23: DuckDuckGo Lite parsing", () => {
  it("decodes uddg redirect parameters", () => {
    expect(decodeResultHref(uddg("https://a.example/x.pdf?a=1&b=2"))).toBe("https://a.example/x.pdf?a=1&b=2");
    expect(decodeResultHref("https://direct.example/a")).toBe("https://direct.example/a");
    expect(decodeResultHref("//duckduckgo.com/y.js?ad=1")).toBeNull();
    expect(decodeResultHref(uddg("ftp://a.example/x"))).toBeNull();
  });

  it("returns title, site, url, likelyPdf with PDFs ranked first", () => {
    const r = parseLite(page);
    expect(r.map((c) => c.url)).toEqual([
      "https://vendor.example/files/bleach-sds.pdf",
      "https://www.other.example/sds",
      "https://example.com/product-page",
    ]);
    expect(r[0]).toEqual({ title: "Bleach SDS & Safety", site: "vendor.example", url: "https://vendor.example/files/bleach-sds.pdf", likelyPdf: true });
    expect(r[1].site).toBe("other.example");
    expect(r[2]).toMatchObject({ title: "Bleach Sanitizer product page", likelyPdf: false });
  });

  it("never throws on garbage and honors the limit", () => {
    expect(parseLite("")).toEqual([]);
    expect(parseLite("<a class='result-link' href='::::'>x</a><<<>>")).toEqual([]);
    const many = Array.from({ length: 30 }, (_, i) => link(uddg(`https://s${i}.example/a`), `r${i}`)).join("");
    expect(parseLite(many, 5)).toHaveLength(5);
  });
});

describe("AC-23: lookupSds", () => {
  const res = (body: string, status = 200) =>
    vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response(body, { status }));

  it("sends a descriptive User-Agent to DuckDuckGo Lite and returns candidates", async () => {
    const f = res(page);
    const out = await lookupSds("Bleach", f as never);
    expect(out.status).toBe("ok");
    expect(f.mock.calls[0][0]).toBe(LOOKUP_ENDPOINT);
    expect((f.mock.calls[0][1] as RequestInit).headers).toMatchObject({ "User-Agent": LOOKUP_USER_AGENT });
    if (out.status === "ok") expect(out.results[0].likelyPdf).toBe(true);
  });

  it("falls back on a 202 challenge", async () => {
    expect(await lookupSds("Bleach", res("", 202) as never)).toMatchObject({ status: "unavailable", reason: "challenge" });
  });

  it("falls back on a captcha page", async () => {
    expect(await lookupSds("Bleach", res("<div class='anomaly-modal'>Unfortunately, bots use DuckDuckGo too.</div>") as never)).toMatchObject({ reason: "challenge" });
  });

  it("falls back on errors, network failures and empty results, with a browser search link", async () => {
    expect(await lookupSds("Bleach", res("oops", 500) as never)).toMatchObject({ status: "unavailable", reason: "error" });
    expect(await lookupSds("Bleach", (async () => { throw new Error("down"); }) as never)).toMatchObject({ reason: "error" });
    const none = await lookupSds("Bleach", res("<html>no links</html>") as never);
    expect(none).toMatchObject({ status: "unavailable", reason: "no-results" });
    expect(none.searchUrl).toBe("https://duckduckgo.com/?q=Bleach%20safety%20data%20sheet");
  });
});
