import { readFile } from "node:fs/promises";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { extractSuggestions, normalizeDate, suggestFromText } from "@/lib/extract";

const sample = (name: string) => readFile(path.join(process.cwd(), "data", "samples", "pdfs", name));

describe("PDF metadata extraction", () => {
  it("AC-19: suggests fields from SDS-style text", () => {
    const s = suggestFromText(
      "Section 1. Identification Product name: Acme Degreaser. Manufacturer: Acme Chemical Inc. Emergency phone: 1-800-555-0199. " +
        "Section 2. Hazard identification Signal word: Danger. H314 Causes severe skin burns and eye damage. H400 Very toxic to aquatic life. Pictograms: GHS05, GHS09. Revision date: March 4, 2025",
    );
    expect(s.name).toBe("Acme Degreaser");
    expect(s.manufacturer).toBe("Acme Chemical Inc");
    expect(s.emergencyPhone).toBe("1-800-555-0199");
    expect(s.signalWord).toBe("DANGER");
    expect(s.pictograms).toEqual(["GHS05", "GHS09"]);
    expect(s.hazardStatements).toEqual(["H314 Causes severe skin burns and eye damage.", "H400 Very toxic to aquatic life."]);
    expect(s.revisionDate).toBe("2025-03-04");
  });

  it("AC-19: extracts from a real generated PDF with pdfjs", async () => {
    const s = await extractSuggestions(new Uint8Array(await sample("sample-bleach-sanitizer.pdf")));
    expect(s.name).toBe("Sample Bleach Sanitizer");
    expect(s.manufacturer).toContain("Example Chemical Supply");
    expect(s.revisionDate).toBe("2025-06-02");
    expect(s.emergencyPhone).toBe("1-800-555-0100");
    expect(s.signalWord).not.toBeNull();
    expect(s.hazardStatements.length).toBeGreaterThan(0);
  });

  it("AC-19: never throws on odd input and falls back to the file name", async () => {
    for (const junk of [new Uint8Array(0), new TextEncoder().encode("%PDF-1.4 garbage"), new Uint8Array([0, 1, 2, 255])]) {
      const s = await extractSuggestions(junk, "My File");
      expect(s.name).toBe("My File");
      expect(s.pictograms).toEqual([]);
    }
    expect(() => suggestFromText("")).not.toThrow();
  });

  it("AC-19: normalizes dates and leaves unknown ones empty", () => {
    expect(normalizeDate("03/04/2025")).toBe("2025-03-04");
    expect(normalizeDate("Mar 4, 2025")).toBe("2025-03-04");
    expect(normalizeDate("someday")).toBe("");
  });
});
