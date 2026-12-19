import { describe, expect, it, vi } from "vitest";
import { getCatalog, getChemical, getPdf, samplesAdapter, selectAdapter } from "@/lib/storage";
import { parseCatalog } from "@/lib/storage/catalog";
import type { StorageAdapter } from "@/lib/storage";

const broken = (kind: StorageAdapter["kind"]): StorageAdapter => ({
  kind,
  getCatalog: () => Promise.reject(new Error("boom")),
  getPdf: () => Promise.resolve(null),
  saveCatalog: () => Promise.reject(new Error("no")),
  putPdf: () => Promise.reject(new Error("no")),
});

describe("storage adapter", () => {
  it("AC-8: serves bundled samples with no token and no network", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const catalog = await getCatalog(samplesAdapter());
    expect(catalog.chemicals.length).toBeGreaterThanOrEqual(8);
    const c = await getChemical(catalog.chemicals[0].id, samplesAdapter());
    const pdf = c && (await getPdf(c, samplesAdapter()));
    expect(pdf && new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("AC-8: selects Blob when the token is set, local files otherwise", () => {
    expect(selectAdapter({ BLOB_READ_WRITE_TOKEN: "placeholder" }).kind).toBe("blob");
    expect(selectAdapter({}).kind).toBe("local");
  });

  it("AC-8: a missing or corrupt catalog falls back to samples with a warning, never a crash", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = await getCatalog(broken("blob"));
    expect(catalog.chemicals.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalled();
    expect(parseCatalog("nope")).toBeNull();
    expect(parseCatalog({ chemicals: [{ id: "../x", name: "x", pdfKey: "x.pdf" }] })).toBeNull();
  });

  it("AC-8: rejects path tricks in PDF keys", async () => {
    expect(await samplesAdapter().getPdf("../catalog.json")).toBeNull();
  });
});
