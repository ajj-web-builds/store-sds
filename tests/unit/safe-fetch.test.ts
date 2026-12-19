import { describe, expect, it, vi } from "vitest";
import { isBlockedIPv4, isBlockedIPv6, isBlockedIp, parseSafeUrl, safeFetchPdf } from "@/lib/safe-fetch";

const PUBLIC = async () => [{ address: "93.184.216.34", family: 4 }];
const pdfBody = (extra = "") => new TextEncoder().encode(`%PDF-1.4\n${extra}`);
const pdfRes = (bytes: Uint8Array = pdfBody()) => new Response(bytes as BodyInit, { status: 200 });
const redirect = (to: string, status = 302) => new Response(null, { status, headers: { location: to } });

describe("AC-24: IP blocking", () => {
  it.each([
    "0.0.0.0", "10.1.2.3", "100.64.0.1", "127.0.0.1", "169.254.169.254", "172.16.0.1", "172.31.255.255",
    "192.0.0.1", "192.0.2.5", "192.168.1.1", "198.18.0.1", "198.51.100.1", "203.0.113.9", "224.0.0.1", "240.0.0.1", "255.255.255.255",
  ])("blocks IPv4 %s", (ip) => expect(isBlockedIPv4(ip)).toBe(true));

  it.each(["8.8.8.8", "93.184.216.34", "172.32.0.1", "100.63.0.1", "1.1.1.1"])("allows public IPv4 %s", (ip) =>
    expect(isBlockedIPv4(ip)).toBe(false),
  );

  it.each([
    "::", "::1", "::ffff:127.0.0.1", "::ffff:169.254.169.254", "::ffff:7f00:1", "::ffff:10.0.0.1", "fc00::1", "fd12:3456::1",
    "fe80::1", "fe80::1%eth0", "febf::1", "fec0::1", "ff02::1", "2001:db8::1", "2001:0:4136:e378::1", "64:ff9b::7f00:1",
    "2002:7f00:1::1", "100::1", "::127.0.0.1", "[::1]",
  ])("blocks IPv6 %s", (ip) => expect(isBlockedIp(ip)).toBe(true));

  it.each(["2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8", "64:ff9b::808:808"])("allows public IPv6 %s", (ip) =>
    expect(isBlockedIPv6(ip)).toBe(false),
  );

  it("blocks anything that is not an IP", () => expect(isBlockedIp("example.com")).toBe(true));
});

describe("AC-24: URL checks", () => {
  it("accepts a plain https URL", () => expect(parseSafeUrl("https://example.com/a.pdf").hostname).toBe("example.com"));
  it.each(["http://example.com/a.pdf", "ftp://example.com/a.pdf", "file:///etc/passwd", "javascript:alert(1)", "not a url", ""])(
    "rejects %s",
    (u) => expect(() => parseSafeUrl(u)).toThrow(),
  );
  it("rejects credentials in the URL", () => {
    expect(() => parseSafeUrl("https://user:pw@example.com/a.pdf")).toThrow(/username or password/);
    expect(() => parseSafeUrl("https://user@example.com/a.pdf")).toThrow(/username or password/);
  });
});

describe("AC-24: safeFetchPdf", () => {
  it("returns the PDF bytes", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => pdfRes());
    const out = await safeFetchPdf("https://example.com/a.pdf", { lookup: PUBLIC, fetch: fetchMock as never });
    expect(out.finalUrl).toBe("https://example.com/a.pdf");
    expect(new TextDecoder().decode(out.bytes.subarray(0, 5))).toBe("%PDF-");
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ redirect: "manual" });
  });

  it("blocks IP literals without any network call", async () => {
    const fetchMock = vi.fn();
    for (const u of ["https://127.0.0.1/a.pdf", "https://[::1]/a.pdf", "https://[::ffff:127.0.0.1]/a.pdf", "https://[::ffff:169.254.169.254]/a.pdf", "https://169.254.169.254/latest/meta-data", "https://0x7f.1/a.pdf"]) {
      await expect(safeFetchPdf(u, { lookup: PUBLIC, fetch: fetchMock as never })).rejects.toMatchObject({ code: "blocked" });
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks a host when any DNS answer is private", async () => {
    const lookup = async () => [{ address: "93.184.216.34", family: 4 }, { address: "10.0.0.5", family: 4 }];
    const fetchMock = vi.fn();
    await expect(safeFetchPdf("https://evil.example/a.pdf", { lookup, fetch: fetchMock as never })).rejects.toMatchObject({ code: "blocked" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("blocks a host that resolves to IPv4-mapped IPv6 loopback", async () => {
    const lookup = async () => [{ address: "::ffff:127.0.0.1", family: 6 }];
    await expect(safeFetchPdf("https://evil.example/a.pdf", { lookup, fetch: vi.fn() as never })).rejects.toMatchObject({ code: "blocked" });
  });

  it("reports a DNS failure in plain English", async () => {
    const lookup = async () => { throw new Error("ENOTFOUND"); };
    await expect(safeFetchPdf("https://nope.example/a.pdf", { lookup, fetch: vi.fn() as never })).rejects.toThrow(/could not be found/);
  });

  it("follows redirects and re-validates DNS on every hop", async () => {
    const lookup = vi.fn(async (h: string) => [{ address: h === "internal.example" ? "10.0.0.1" : "93.184.216.34", family: 4 }]);
    const fetchMock = vi.fn(async (u: string) => (new URL(u).hostname === "a.example" ? redirect("https://internal.example/x.pdf") : pdfRes()));
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup, fetch: fetchMock as never })).rejects.toMatchObject({ code: "blocked" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("resolves relative redirects and allows up to 3", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(redirect("/b.pdf", 301))
      .mockResolvedValueOnce(redirect("https://cdn.example/c.pdf", 307))
      .mockResolvedValueOnce(redirect("/d.pdf", 308))
      .mockResolvedValueOnce(pdfRes());
    const out = await safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: fetchMock as never });
    expect(out.finalUrl).toBe("https://cdn.example/d.pdf");
  });

  it("rejects a 4th redirect", async () => {
    const fetchMock = vi.fn(async () => redirect("/again.pdf"));
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: fetchMock as never })).rejects.toMatchObject({ code: "redirects" });
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });

  it("rejects a redirect to http or to a URL with credentials", async () => {
    for (const to of ["http://a.example/x.pdf", "https://u:p@a.example/x.pdf"]) {
      await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: (async () => redirect(to)) as never })).rejects.toMatchObject({ code: "bad-url" });
    }
  });

  it("rejects a redirect with no location", async () => {
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: (async () => new Response(null, { status: 302 })) as never })).rejects.toMatchObject({ code: "http" });
  });

  it("rejects files over the size cap by header and by streaming", async () => {
    const big = new Response(pdfBody(), { status: 200, headers: { "content-length": String(5 * 1024 * 1024) } });
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: (async () => big) as never })).rejects.toMatchObject({ code: "too-big" });
    const streamed = new Response(pdfBody("x".repeat(200)) as BodyInit, { status: 200 });
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: (async () => streamed) as never, maxBytes: 100 })).rejects.toMatchObject({ code: "too-big" });
  });

  it("requires %PDF- magic bytes", async () => {
    const html = new Response("<html>nope</html>", { status: 200 });
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: (async () => html) as never })).rejects.toMatchObject({ code: "not-pdf" });
  });

  it("reports HTTP errors", async () => {
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: (async () => new Response("no", { status: 404 })) as never })).rejects.toMatchObject({ code: "http" });
  });

  it("times out", async () => {
    const hang = (_u: string, init: RequestInit) =>
      new Promise<Response>((_, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted"))));
    await expect(safeFetchPdf("https://a.example/a.pdf", { lookup: PUBLIC, fetch: hang as never, timeoutMs: 20 })).rejects.toMatchObject({ code: "timeout" });
  });
});
