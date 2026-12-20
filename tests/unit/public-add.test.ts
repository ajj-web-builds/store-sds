import { mkdir, mkdtemp, readFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as addRoute from "@/app/api/public/add/route";
import { POST as lookupPost } from "@/app/api/public/lookup/route";
import { PATCH as editorPatch } from "@/app/api/editor/chemicals/[id]/route";
import { PATCH as settingsPatch } from "@/app/api/editor/settings/route";
import { addPublicPdf, PUBLIC_ACTOR } from "@/lib/public-add";
import { getCatalog, selectAdapter } from "@/lib/storage";
import { fileAdapter } from "@/lib/storage/files";
import { MAX_PDF_BYTES } from "@/lib/upload";

const SAMPLE = path.join(process.cwd(), "data", "samples", "pdfs", "sample-bleach-sanitizer.pdf");
let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sds-public-"));
  await mkdir(path.join(dir, "pdfs"), { recursive: true });
  vi.stubEnv("SDS_DATA_DIR", dir);
  vi.stubEnv("SDS_E2E_AUTH", "");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
});
afterEach(() => vi.unstubAllEnvs());

const adapter = () => fileAdapter("local", dir, path.join(dir, "pdfs"));
const originalBytes = async () => new Uint8Array(await readFile(SAMPLE));
/** The sample sheet with a trailing PDF comment: same text and ratings, different hash. */
const sampleBytes = async () => {
  const o = await originalBytes();
  const tail = new TextEncoder().encode(`\n%copy-${Math.random()}\n`);
  return Uint8Array.from([...o, ...tail]);
};
const form = (bytes: Uint8Array, name = "found.pdf") => {
  const fd = new FormData();
  fd.set("file", new File([bytes as BlobPart], name, { type: "application/pdf" }));
  return new Request("http://localhost/api/public/add", { method: "POST", body: fd });
};
const unique = (n: number) => new TextEncoder().encode(`%PDF-1.4\nunique-${n}-${Date.now()}\n%%EOF`);

describe("public add", () => {
  it("AC-6: adds an uploaded PDF without signing in, and records no editor", async () => {
    const res = await addRoute.POST(form(await sampleBytes(), "bleach.pdf"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("added");
    const c = (await getCatalog(adapter())).chemicals.find((x) => x.id === body.id);
    expect(c).toMatchObject({ status: "active", source: "upload", updatedBy: PUBLIC_ACTOR });
  });

  it("AC-5: a found online sheet is saved with its source link", async () => {
    const bytes = unique(1);
    const added = await addPublicPdf(adapter(), bytes, { fallbackName: "Found Cleaner", sourceUrl: "https://example.com/found.pdf" });
    expect(added.status).toBe("added");
    const c = (await getCatalog(adapter())).chemicals.find((x) => x.name === "Found Cleaner");
    expect(c).toMatchObject({ source: "web", sourceUrl: "https://example.com/found.pdf" });
  });

  it("AC-5: keeps NFPA and HMIS ratings the auto-fill reads", async () => {
    const bytes = await sampleBytes();
    const r = await addPublicPdf(adapter(), bytes, { fallbackName: "x", sourceUrl: null });
    const c = (await getCatalog(adapter())).chemicals.find((x) => x.id === r.id)!;
    // Whatever auto-fill reads must be saved as is, never dropped by the public path.
    const { extractSuggestions } = await import("@/lib/extract");
    const s = await extractSuggestions(bytes, "x");
    expect(c.ratings).toEqual(s.ratings);
  });

  it("AC-8: the same PDF twice makes one chemical", async () => {
    const bytes = unique(2);
    const a = await addPublicPdf(adapter(), bytes, { fallbackName: "Same", sourceUrl: null });
    const before = (await getCatalog(adapter())).chemicals.length;
    const b = await addPublicPdf(adapter(), bytes, { fallbackName: "Same again", sourceUrl: null });
    expect(b).toMatchObject({ status: "exists", id: a.id });
    expect((await getCatalog(adapter())).chemicals).toHaveLength(before);
  });

  it("AC-8: a PDF that is already a bundled sample is not added again", async () => {
    const before = (await getCatalog(adapter())).chemicals.length;
    const res = await (await addRoute.POST(form(await originalBytes()))).json();
    expect(res.status).toBe("exists");
    expect((await getCatalog(adapter())).chemicals).toHaveLength(before);
  });

  it("AC-9: rejects non-PDFs and files over 4 MiB", async () => {
    const text = await addRoute.POST(form(new TextEncoder().encode("just text")));
    expect(text.status).toBe(400);
    const big = new Uint8Array(MAX_PDF_BYTES + 1);
    big.set(new TextEncoder().encode("%PDF-"));
    expect((await addRoute.POST(form(big))).status).toBe(413);
  });

  it("AC-9: link adds use the safe fetch rules (private and non-HTTPS links are refused)", async () => {
    for (const url of ["http://example.com/a.pdf", "https://127.0.0.1/a.pdf", "https://user:pw@example.com/a.pdf"]) {
      const res = await addRoute.POST(new Request("http://localhost/api/public/add", { method: "POST", body: JSON.stringify({ url }), headers: { "content-type": "application/json" } }));
      expect(res.status).toBe(400);
    }
  });

  it("AC-4: online search needs no sign-in and validates the query", async () => {
    const bad = await lookupPost(new Request("http://localhost/api/public/lookup", { method: "POST", body: JSON.stringify({ query: "a" }) }));
    expect(bad.status).toBe(400);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("<html></html>", { status: 200 }));
    const ok = await lookupPost(new Request("http://localhost/api/public/lookup", { method: "POST", body: JSON.stringify({ query: "bleach" }) }));
    expect(ok.status).toBe(200);
    vi.restoreAllMocks();
  });

  it("AC-7: the public route can only add; there is no edit, replace, archive, restore or delete handler", () => {
    expect(Object.keys(addRoute).filter((k) => /^(GET|PUT|PATCH|DELETE)$/.test(k))).toEqual([]);
  });

  it("AC-7: editing, archiving and settings still refuse a signed-out request", async () => {
    const patch = await editorPatch(new Request("http://localhost/x", { method: "PATCH", body: JSON.stringify({ action: "archive" }) }), { params: Promise.resolve({ id: "sample-bleach-sanitizer" }) });
    expect(patch.status).toBe(401);
    const settings = await settingsPatch(new Request("http://localhost/x", { method: "PATCH", body: "{}" }), { params: Promise.resolve({}) });
    expect(settings.status).toBe(401);
  });

  it("AC-7: a public add leaves every existing chemical and the settings unchanged", async () => {
    const before = await getCatalog(adapter());
    await addPublicPdf(adapter(), unique(3), { fallbackName: "Another", sourceUrl: null });
    const after = await getCatalog(adapter());
    expect(after.chemicals.slice(0, before.chemicals.length)).toEqual(before.chemicals);
    expect(after.settings).toEqual(before.settings);
    expect(selectAdapter().kind).toBe("local");
  });
});
