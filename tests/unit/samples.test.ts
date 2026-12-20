import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";

const dir = path.join(process.cwd(), "data", "samples");

describe("sample library", () => {
  it("AC-9: every sample chemical has a real PDF marked SAMPLE - NOT A REAL SDS", async () => {
    const catalog = JSON.parse(readFileSync(path.join(dir, "catalog.json"), "utf8"));
    expect(catalog.chemicals.length).toBeGreaterThanOrEqual(8);
    for (const c of catalog.chemicals) {
      const bytes = readFileSync(path.join(dir, "pdfs", c.pdfKey));
      expect(bytes.subarray(0, 5).toString()).toBe("%PDF-");
      const doc = await PDFDocument.load(bytes);
      expect(doc.getTitle()).toMatch(/^SAMPLE SDS - /);
      expect(doc.getPageCount()).toBeGreaterThan(0);
    }
    expect(readdirSync(path.join(dir, "pdfs")).length).toBe(catalog.chemicals.length);
  });

  it("AC-9: .gitignore blocks stray PDFs and .data/", () => {
    const ignore = readFileSync(path.join(process.cwd(), ".gitignore"), "utf8");
    expect(ignore).toContain("*.pdf");
    expect(ignore).toContain("/.data/");
  });
});
