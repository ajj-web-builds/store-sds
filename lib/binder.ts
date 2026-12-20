import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { NAVY, WEDGES, wedgeFor } from "@/lib/theme";
import type { Catalog, Chemical } from "@/lib/types";

export type TocEntry = { chemical: Chemical; startPage: number; pageCount: number };

const W = 612;
const H = 792;
const M = 48;
const ROWS_PER_PAGE = 16;

const hexRgb = (hex: string) => rgb(parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255);
const NAVY_RGB = hexRgb(NAVY);

/** 16-section wheel palette as a strip of equal-width bands. */
function wheelStrip(page: PDFPage, y: number, height: number) {
  const w = W / WEDGES.length;
  WEDGES.forEach((wd, i) => page.drawRectangle({ x: i * w, y, width: w + 0.5, height, color: hexRgb(wd.color) }));
}

/** Yellow binder illustration (spine, label, lines) drawn with plain shapes. */
function binderArt(page: PDFPage, x: number, y: number, w: number, h: number) {
  const yellow = rgb(1, 0.84, 0);
  page.drawRectangle({ x, y, width: w, height: h, color: yellow, borderColor: rgb(1, 1, 1), borderWidth: 3 });
  page.drawRectangle({ x, y, width: w * 0.22, height: h, color: rgb(0.9, 0.72, 0), borderColor: rgb(1, 1, 1), borderWidth: 3 });
  page.drawRectangle({ x: x + w * 0.4, y: y + h * 0.58, width: w * 0.48, height: h * 0.28, color: NAVY_RGB });
  for (const f of [0.4, 0.26, 0.12]) page.drawRectangle({ x: x + w * 0.4, y: y + h * f, width: w * 0.48, height: 4, color: NAVY_RGB });
}

/** Red and white caution stripe edge (printable: solid blocks, no gradients). */
function cautionEdge(page: PDFPage, y: number, height: number) {
  const step = 18;
  for (let i = 0; i * step < W; i++) {
    page.drawRectangle({ x: i * step, y, width: step, height, color: i % 2 ? rgb(1, 1, 1) : rgb(0.86, 0.15, 0.15) });
  }
  page.drawRectangle({ x: 0, y: y + height, width: W, height: 1, color: NAVY_RGB });
}

export function sortAlphabetical(list: Chemical[]): Chemical[] {
  return [...list].sort((a, b) => a.name.localeCompare(b.name, "en", { sensitivity: "base" }));
}

/** Truncate text to fit a width. pdf-lib standard fonts only support WinAnsi, so strip other characters. */
function fit(text: string, font: PDFFont, size: number, width: number): string {
  let t = text.replace(/[^\x20-\x7E -ÿ]/g, "?");
  while (t.length > 1 && font.widthOfTextAtSize(t, size) > width) t = t.slice(0, -2) + ".";
  return t;
}

/** Cover layout: the binder art starts at x=ART_X, so the site name must end before it. */
export const COVER_ART_X = W - M - 118;
export const COVER_NAME_MAX_WIDTH = COVER_ART_X - 12 - M;
/** TOC: category/location column starts at M+400 and must end before the page-number column (W-M-28). */
export const TOC_CATEGORY_MAX_WIDTH = W - M - 28 - (M + 400) - 6;

/** Site name as drawn on the cover (truncated so it never reaches the binder art). */
export function coverSiteName(name: string, font: PDFFont): string {
  return fit(name, font, 22, COVER_NAME_MAX_WIDTH);
}

/**
 * Builds the binder: cover, alphabetized TOC, then each active SDS in TOC order (AC-6).
 * `getPdf` returns bytes for a chemical. Chemicals whose PDF is missing or unreadable are
 * left out so TOC page numbers always match the pages that are really in the file.
 */
export async function buildBinder(
  catalog: Catalog,
  getPdf: (c: Chemical) => Promise<Uint8Array | null>,
  now: Date = new Date(),
): Promise<{ bytes: Uint8Array; toc: TocEntry[]; skipped: string[] }> {
  const active = sortAlphabetical(catalog.chemicals.filter((c) => c.status === "active"));
  const loaded: { c: Chemical; doc: PDFDocument }[] = [];
  const skipped: string[] = [];
  for (const c of active) {
    try {
      const raw = await getPdf(c);
      if (!raw) throw new Error("missing");
      loaded.push({ c, doc: await PDFDocument.load(raw, { ignoreEncryption: true }) });
    } catch {
      skipped.push(c.id);
    }
  }

  const numbers = catalog.settings.emergencyNumbers.length ? catalog.settings.emergencyNumbers : [{ label: "Poison Control (US)", phone: "1-800-222-1222" }];
  // Emergency numbers start at this y on the cover; extra numbers continue on added cover pages.
  const COVER_NUMBERS_Y = H - 384;
  const CONT_Y = H - 90;
  const BOTTOM = 60;
  const ROW = 26;
  const firstCap = Math.floor((COVER_NUMBERS_Y - BOTTOM) / ROW) + 1;
  const contCap = Math.floor((CONT_Y - BOTTOM) / ROW) + 1;
  const extra = Math.max(0, numbers.length - firstCap);
  const coverPages = 1 + Math.ceil(extra / contCap);

  const tocPages = Math.max(1, Math.ceil(loaded.length / ROWS_PER_PAGE));
  let next = coverPages + tocPages + 1; // cover pages + TOC pages, then 1-based first SDS page
  const toc: TocEntry[] = loaded.map(({ c, doc }) => {
    const entry = { chemical: c, startPage: next, pageCount: doc.getPageCount() };
    next += entry.pageCount;
    return entry;
  });

  const out = await PDFDocument.create();
  out.setTitle("Safety Data Sheet Binder");
  out.setProducer("Store SDS Manager");
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);

  // Cover
  const cover = out.addPage([W, H]);
  cover.drawRectangle({ x: 0, y: H - 220, width: W, height: 220, color: NAVY_RGB });
  cover.drawRectangle({ x: 0, y: H - 232, width: W, height: 12, color: rgb(1, 0.84, 0) });
  wheelStrip(cover, H - 256, 24);
  binderArt(cover, COVER_ART_X, H - 205, 100, 150);
  cautionEdge(cover, 0, 14);
  cover.drawText("Safety Data Sheet Binder", { x: M, y: H - 120, size: 34, font: bold, color: rgb(1, 0.84, 0) });
  cover.drawText(coverSiteName(catalog.settings.siteName, bold), { x: M, y: H - 170, size: 22, font: bold, color: rgb(1, 1, 1) });
  let y = H - 290;
  let current = cover;
  const line = (label: string, value: string) => {
    current.drawText(label, { x: M, y, size: 12, font: bold });
    current.drawText(fit(value, font, 14, W - 2 * M - 150), { x: M + 150, y, size: 14, font });
    y -= ROW;
  };
  line("Generated", now.toISOString().slice(0, 10));
  line("Chemicals", String(loaded.length));
  y -= 14;
  cover.drawText("Emergency numbers", { x: M, y, size: 18, font: bold });
  y -= 28;
  const header = (page: PDFPage, title: string) => {
    page.drawRectangle({ x: 0, y: H - 50, width: W, height: 50, color: NAVY_RGB });
    wheelStrip(page, H - 56, 6);
    page.drawText(title, { x: M, y: H - 33, size: 18, font: bold, color: rgb(1, 0.84, 0) });
  };
  for (const n of numbers) {
    if (y < BOTTOM) {
      current = out.addPage([W, H]);
      header(current, "Emergency numbers (continued)");
      y = CONT_Y;
    }
    line(fit(n.label, bold, 12, 140), n.phone);
  }

  // TOC
  for (let p = 0; p < tocPages; p++) {
    const page = out.addPage([W, H]);
    header(page, p === 0 ? "Table of contents" : "Table of contents (continued)");
    let ty = H - 90;
    page.drawText("Product", { x: M, y: ty, size: 9, font: bold });
    page.drawText("Manufacturer", { x: M + 200, y: ty, size: 9, font: bold });
    page.drawText("Revised", { x: M + 340, y: ty, size: 9, font: bold });
    page.drawText("Category / location", { x: M + 400, y: ty, size: 9, font: bold });
    page.drawText("Page", { x: W - M - 28, y: ty, size: 9, font: bold });
    ty -= 8;
    page.drawLine({ start: { x: M, y: ty }, end: { x: W - M, y: ty }, thickness: 1.5 });
    ty -= 28;
    for (const e of toc.slice(p * ROWS_PER_PAGE, (p + 1) * ROWS_PER_PAGE)) {
      page.drawRectangle({ x: M - 10, y: ty - 6, width: 5, height: 22, color: hexRgb(wedgeFor(e.chemical.category).color) });
      page.drawText(fit(e.chemical.name, bold, 10, 190), { x: M, y: ty, size: 10, font: bold });
      page.drawText(fit(e.chemical.manufacturer, font, 9, 130), { x: M + 200, y: ty, size: 9, font });
      page.drawText(fit(e.chemical.revisionDate, font, 9, 55), { x: M + 340, y: ty, size: 9, font });
      page.drawText(fit(`${e.chemical.category} / ${e.chemical.location}`, font, 8, TOC_CATEGORY_MAX_WIDTH), { x: M + 400, y: ty, size: 8, font });
      page.drawText(String(e.startPage), { x: W - M - 28, y: ty, size: 10, font: bold });
      ty -= 40;
    }
  }

  // SDS pages in TOC order
  for (const { doc } of loaded) {
    const pages = await out.copyPages(doc, doc.getPageIndices());
    pages.forEach((pg) => out.addPage(pg));
  }

  return { bytes: await out.save(), toc, skipped };
}
