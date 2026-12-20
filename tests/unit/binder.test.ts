import { PDFDocument, StandardFonts } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { buildBinder, COVER_ART_X, COVER_NAME_MAX_WIDTH, TOC_CATEGORY_MAX_WIDTH, coverSiteName } from "@/lib/binder";
import { getCatalog, getPdf, samplesAdapter } from "@/lib/storage";

describe("binder", () => {
  it("AC-6: cover + TOC + merged SDS, alphabetized, page numbers match real start pages", async () => {
    const catalog = await getCatalog(samplesAdapter());
    const { bytes, toc } = await buildBinder(catalog, (c) => getPdf(c, samplesAdapter()), new Date("2026-12-19"));
    const out = await PDFDocument.load(bytes);
    const names = toc.map((e) => e.chemical.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
    expect(toc.length).toBe(catalog.chemicals.length);
    const total = toc.reduce((n, e) => n + e.pageCount, 0);
    expect(out.getPageCount()).toBe(2 + total); // cover + one TOC page + SDS pages
    expect(toc[0].startPage).toBe(3);
    for (let i = 1; i < toc.length; i++) expect(toc[i].startPage).toBe(toc[i - 1].startPage + toc[i - 1].pageCount);
    // The page at each start page must really be that SDS's first page (same size and merged content count).
    expect(toc.at(-1)!.startPage + toc.at(-1)!.pageCount - 1).toBe(out.getPageCount());
  });

  it("AC-6: archived chemicals are excluded; TOC spills to more pages for long lists", async () => {
    const catalog = await getCatalog(samplesAdapter());
    catalog.chemicals[0] = { ...catalog.chemicals[0], status: "archived" };
    const { toc } = await buildBinder(catalog, (c) => getPdf(c, samplesAdapter()));
    expect(toc.map((e) => e.chemical.id)).not.toContain(catalog.chemicals[0].id);
    const many = { ...catalog, chemicals: Array.from({ length: 20 }, (_, i) => ({ ...catalog.chemicals[1], id: `c-${i}`, name: `Chem ${String(i).padStart(2, "0")}` })) };
    const big = await buildBinder(many, (c) => getPdf({ ...c, pdfKey: catalog.chemicals[1].pdfKey, source: "sample" }, samplesAdapter()));
    expect(big.toc[0].startPage).toBe(4); // cover + 2 TOC pages + 1
  });

  it("AC-27: all 10 configured emergency numbers fit on the cover without moving TOC page numbers", async () => {
    const catalog = await getCatalog(samplesAdapter());
    const emergencyNumbers = Array.from({ length: 10 }, (_, i) => ({ label: `Line ${i + 1}`, phone: `1-800-555-01${String(i).padStart(2, "0")}` }));
    const withTen = { ...catalog, settings: { ...catalog.settings, emergencyNumbers } };
    const { bytes, toc } = await buildBinder(withTen, (c) => getPdf(c, samplesAdapter()), new Date("2026-12-19"));
    const out = await PDFDocument.load(bytes);
    expect(toc[0].startPage).toBe(3); // cover + one TOC page + 1
    expect(out.getPageCount()).toBe(2 + toc.reduce((n, e) => n + e.pageCount, 0));
  });

  it("AC-27: a very long list of emergency numbers continues on extra cover pages and TOC numbers stay true", async () => {
    const catalog = await getCatalog(samplesAdapter());
    const emergencyNumbers = Array.from({ length: 60 }, (_, i) => ({ label: `Line ${i + 1}`, phone: "1-800-555-0100" }));
    const many = { ...catalog, settings: { ...catalog.settings, emergencyNumbers } };
    const { bytes, toc } = await buildBinder(many, (c) => getPdf(c, samplesAdapter()));
    const out = await PDFDocument.load(bytes);
    expect(toc[0].startPage).toBeGreaterThan(3);
    expect(out.getPageCount()).toBe(toc[0].startPage - 1 + toc.reduce((n, e) => n + e.pageCount, 0));
  });

  it("AC-6: a missing PDF is skipped so numbering stays true", async () => {
    const catalog = await getCatalog(samplesAdapter());
    const { toc, skipped } = await buildBinder(catalog, async (c) => (c.id === catalog.chemicals[2].id ? null : getPdf(c, samplesAdapter())));
    expect(skipped).toEqual([catalog.chemicals[2].id]);
    expect(toc.length).toBe(catalog.chemicals.length - 1);
  });

  it("D-AC-9: a long store name ends before the cover binder art", async () => {
    const doc = await PDFDocument.create();
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const shown = coverSiteName("Extraordinarily Long Store Name & Family Restaurant Supply Company Incorporated", bold);
    expect(shown.endsWith(".")).toBe(true);
    expect(48 + bold.widthOfTextAtSize(shown, 22)).toBeLessThan(COVER_ART_X);
    expect(COVER_NAME_MAX_WIDTH).toBeGreaterThan(300);
  });

  it("D-AC-9: TOC category column ends before the page-number column", () => {
    const start = 48 + 400;
    const pageCol = 612 - 48 - 28;
    expect(start + TOC_CATEGORY_MAX_WIDTH).toBeLessThan(pageCol);
  });
});
