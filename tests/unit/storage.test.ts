import { mkdtemp } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fileAdapter } from "@/lib/storage/files";
import type { Catalog } from "@/lib/types";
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

describe("storage writes", () => {
  const tmp = async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "sds-"));
    return { dir, adapter: fileAdapter("local", dir, path.join(dir, "pdfs"), {}) };
  };
  const base = async () => (await getCatalog(samplesAdapter())) as Catalog;

  it("AC-21: saves the catalog and a PDF to local files and reads them back", async () => {
    const { adapter } = await tmp();
    const saved = await adapter.saveCatalog(await base(), 1);
    expect(saved.version).toBe(2);
    expect((await adapter.getCatalog())?.version).toBe(2);
    await adapter.putPdf("new-one.pdf", new TextEncoder().encode("%PDF-1.4 x"));
    expect(new TextDecoder().decode((await adapter.getPdf("new-one.pdf")) ?? new Uint8Array())).toBe("%PDF-1.4 x");
  });

  it("AC-21: a stale version is rejected so editors cannot overwrite each other", async () => {
    const { adapter } = await tmp();
    await adapter.saveCatalog(await base(), 1);
    await expect(adapter.saveCatalog(await base(), 1)).rejects.toMatchObject({ code: "conflict" });
    await expect(adapter.saveCatalog(await base(), 2)).resolves.toMatchObject({ version: 3 });
  });

  it("AC-21: concurrent saves with the same version let only one win", async () => {
    const { adapter } = await tmp();
    await adapter.saveCatalog(await base(), 1);
    const results = await Promise.allSettled([adapter.saveCatalog(await base(), 2), adapter.saveCatalog(await base(), 2)]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });

  it("AC-21: on Vercel without Blob, writes fail with a clear message", async () => {
    const { dir } = await tmp();
    const onVercel = fileAdapter("local", dir, path.join(dir, "pdfs"), { VERCEL: "1" });
    await expect(onVercel.saveCatalog(await base(), 1)).rejects.toThrow(/Blob/);
    await expect(onVercel.putPdf("a.pdf", new Uint8Array([1]))).rejects.toThrow(/Nothing was saved/);
    await expect(samplesAdapter().putPdf("a.pdf", new Uint8Array([1]))).rejects.toThrow(/read-only/);
  });

  it("AC-21: refuses unsafe PDF keys on write", async () => {
    const { adapter } = await tmp();
    await expect(adapter.putPdf("../evil.pdf", new Uint8Array([1]))).rejects.toThrow();
  });
});
