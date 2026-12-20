import { describe, expect, it } from "vitest";
import { CatalogError, archiveChemical, createChemical, editChemical, parseChemicalInput, restoreChemical } from "@/lib/catalog-ops";
import { buildBinder } from "@/lib/binder";
import { getActiveChemicals, getCatalog, getPdf, samplesAdapter } from "@/lib/storage";
import type { StorageAdapter } from "@/lib/storage";
import { searchChemicals } from "@/lib/search";

const NOW = new Date("2026-02-03T04:05:06.000Z");
const input = parseChemicalInput({ name: "  New Cleaner ", manufacturer: "Acme", pictograms: ["GHS05", "bad", "GHS05"], signalWord: "DANGER", revisionDate: "2025-01-02" });

describe("catalog changes", () => {
  it("AC-20: creating a chemical cleans input, adds it, and logs editor and time", async () => {
    const base = await getCatalog(samplesAdapter());
    const { catalog, chemical } = createChemical(base, input, { pdfKey: "new-cleaner-abc12345.pdf", pdfSha256: "" }, "ed@teamhoneybadger.com", NOW);
    expect(chemical).toMatchObject({ name: "New Cleaner", pictograms: ["GHS05"], status: "active", source: "upload" });
    expect(catalog.chemicals).toHaveLength(base.chemicals.length + 1);
    expect(catalog.changeLog.at(-1)).toEqual({ at: NOW.toISOString(), by: "ed@teamhoneybadger.com", chemicalId: chemical.id, action: "create" });
    expect(base.changeLog).toHaveLength(0);
  });

  it("AC-20: ids stay unique when two chemicals share a name", async () => {
    const base = await getCatalog(samplesAdapter());
    const a = createChemical(base, input, { pdfKey: "a.pdf", pdfSha256: "" }, "e@teamhoneybadger.com").catalog;
    const b = createChemical(a, input, { pdfKey: "b.pdf", pdfSha256: "" }, "e@teamhoneybadger.com").catalog;
    expect(new Set(b.chemicals.map((c) => c.id)).size).toBe(b.chemicals.length);
  });

  it("AC-20: edit updates fields and logs it", async () => {
    const base = await getCatalog(samplesAdapter());
    const id = base.chemicals[0].id;
    const next = editChemical(base, id, { ...input, name: "Renamed" }, "ed@teamhoneybadger.com", NOW);
    expect(next.chemicals[0]).toMatchObject({ name: "Renamed", updatedBy: "ed@teamhoneybadger.com", updatedAt: NOW.toISOString() });
    expect(next.chemicals[0].pdfKey).toBe(base.chemicals[0].pdfKey);
    expect(next.changeLog.at(-1)?.action).toBe("edit");
  });

  it("AC-20: archive hides from search, chemical lookup and binder, keeps the PDF, and restore brings it back", async () => {
    const base = await getCatalog(samplesAdapter());
    const target = base.chemicals[0];
    const archived = archiveChemical(base, target.id, "ed@teamhoneybadger.com", NOW);
    const adapter = { ...samplesAdapter(), getCatalog: async () => archived } as StorageAdapter;
    const active = await getActiveChemicals(adapter);
    expect(active.some((c) => c.id === target.id)).toBe(false);
    expect(searchChemicals(active, target.name, null).some((c) => c.id === target.id)).toBe(false);
    const kept = archived.chemicals.find((c) => c.id === target.id);
    expect(kept?.pdfKey).toBe(target.pdfKey);
    const binder = await buildBinder(archived, (c) => getPdf(c, samplesAdapter()));
    expect(binder.toc.length).toBe(active.length);
    expect(binder.toc.some((t) => t.chemical.id === target.id)).toBe(false);

    const restored = restoreChemical(archived, target.id, "ed@teamhoneybadger.com", NOW);
    expect(restored.chemicals.find((c) => c.id === target.id)?.status).toBe("active");
    expect(restored.changeLog.map((l) => l.action)).toEqual(["archive", "restore"]);
  });

  it("AC-20: rejects bad input and unknown chemicals with plain messages", async () => {
    expect(() => parseChemicalInput({ name: "" })).toThrow(/product name/);
    expect(() => parseChemicalInput({ name: "x", revisionDate: "yesterday" })).toThrow(CatalogError);
    expect(() => parseChemicalInput(null)).toThrow(CatalogError);
    const base = await getCatalog(samplesAdapter());
    expect(() => archiveChemical(base, "nope", "e@teamhoneybadger.com")).toThrow(/not found/);
  });
});
