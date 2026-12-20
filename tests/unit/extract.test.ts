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

// Synthetic SDS-like fixtures written for these tests (issue #10).
const NON_HAZARDOUS =
  "SECTION 1: Identification 1.1 Product identifier Product name: Clear Glass Wipes Manufacturer: Brightway Supply Co. Emergency telephone: Information: 1-800-555-0111 24 Hr. Emergency Telephone Number: 1-800-555-0122 Revision date: 12 March 2024 " +
  "SECTION 2: Hazard identification Classification: Not a hazardous substance. Pictograms: None Signal word: None Precautionary statements: Keep away from flame and explosive atmospheres. Corrosion of metals not expected. " +
  "SECTION 3: Composition Ingredient CAS H304 Skin Irrit. H315 Skin Sens. H317 Orange oil CAS No. 8028-48-6 " +
  "SECTION 7: Handling Oxidizing agents, corrosive vapours, health hazard NFPA flame. SECTION 14: Transport Class 3 flammable explosive. SECTION 16: Other H225 Highly flammable liquid.";

const ASPIRATION =
  "Section 1. Identification Product identifier: Citrus Solvent Supplier: North Peak Chemicals Ltd. Revision Number: 4 Revision date: 2023-11-09 " +
  "Section 2. Hazard identification Pictograms: GHS02 GHS08 Signal word: Danger Hazard statements: Highly flammable liquid and vapour. (H225) May be fatal if swallowed and enters airways. (H304) H315 Causes skin irritation. Precautionary statements: P210 Keep away from heat. " +
  "Section 3. Composition Orange oil H304 Skin Irrit. H317 Orange oil CAS No. 8028-48-6";

describe("extraction accuracy (issue #10)", () => {
  it("AC-1: pictograms come only from Section 2; words elsewhere never add one", () => {
    const s = suggestFromText(NON_HAZARDOUS);
    expect(s.pictograms).toEqual([]);
    const words = suggestFromText(
      "Section 1. Identification Product name: X Section 2. Hazard identification Pictograms: Flame, Exclamation mark Signal word: Warning Section 3. Composition Section 7. Corrosive, skull, health hazard",
    );
    expect(words.pictograms).toEqual(["GHS02", "GHS07"]);
  });

  it("AC-2: a Section 2 with no pictograms gives none; printed codes in Section 2 still count", () => {
    expect(suggestFromText(NON_HAZARDOUS).pictograms).toEqual([]);
    expect(suggestFromText(ASPIRATION).pictograms).toEqual(["GHS02", "GHS08"]);
    expect(suggestFromText("Section 2. Hazard identification Pictograms: Not applicable Section 3. Composition GHS05").pictograms).toEqual([]);
  });

  it("AC-3: image-only pictograms stay empty instead of guessed", () => {
    const s = suggestFromText("Section 1. Identification Product name: Y Section 2. Hazard identification Signal word: Danger Hazard statements: H314 Causes severe skin burns. Section 3. Composition");
    expect(s.pictograms).toEqual([]);
    expect(s.signalWord).toBe("DANGER");
  });

  it("AC-4: hazard statements from Section 2, both code-first and statement-first styles", () => {
    const s = suggestFromText(ASPIRATION);
    expect(s.hazardStatements).toEqual([
      "H225 Highly flammable liquid and vapour.",
      "H304 May be fatal if swallowed and enters airways.",
      "H315 Causes skin irritation.",
    ]);
  });

  it("AC-5: H-codes in Section 3, Section 16 or elsewhere never become hazard statements", () => {
    expect(suggestFromText(NON_HAZARDOUS).hazardStatements).toEqual([]);
    const s = suggestFromText(ASPIRATION);
    expect(s.hazardStatements.some((h) => /Skin Irrit|Skin Sens|Orange oil/.test(h))).toBe(false);
  });

  it("AC-6: name, manufacturer and revision date come from Section 1 and normalize; unsure stays empty", () => {
    const a = suggestFromText(NON_HAZARDOUS);
    expect([a.name, a.manufacturer, a.revisionDate]).toEqual(["Clear Glass Wipes", "Brightway Supply Co", "2024-03-12"]);
    const b = suggestFromText(ASPIRATION);
    expect([b.name, b.manufacturer, b.revisionDate]).toEqual(["Citrus Solvent", "North Peak Chemicals Ltd", "2023-11-09"]);
    const c = suggestFromText("random text with no labels");
    expect([c.name, c.manufacturer, c.revisionDate]).toEqual(["", "", ""]);
    expect(suggestFromText("random", "File Name").name).toBe("File Name");
  });

  it("AC-7: emergency phone prefers the emergency number over an information line", () => {
    expect(suggestFromText(NON_HAZARDOUS).emergencyPhone).toBe("1-800-555-0122");
    expect(suggestFromText("Telephone: 555-123-4567 CHEMTREC 800-424-9300").emergencyPhone).toBe("800-424-9300");
    expect(suggestFromText("Telephone: 555-123-4567").emergencyPhone).toBe("555-123-4567");
  });

  it("AC-8: fixtures cover hazard words outside Section 2 and a Section 3 H-code table", () => {
    expect(NON_HAZARDOUS).toMatch(/H304 Skin Irrit/);
    const s = suggestFromText(NON_HAZARDOUS);
    expect(s.pictograms).toEqual([]);
    expect(s.hazardStatements).toEqual([]);
  });

  it("AC-4 (item 2): label 'Hazard statement(s):' keeps the first statement", () => {
    const s = suggestFromText(
      "Section 2. Hazard identification Signal word: Danger Hazard statement(s): H304 May be fatal if swallowed and enters airways. H317 May cause an allergic skin reaction. Precautionary statement(s): P261 Avoid breathing mist. Section 3. Composition",
    );
    expect(s.hazardStatements).toEqual(["H304 May be fatal if swallowed and enters airways.", "H317 May cause an allergic skin reaction."]);
  });

  it("AC-4 (item 3): statements printed without H-codes are suggested; Section 3 rows are not", () => {
    const s = suggestFromText(
      "Section 2. Hazard identification Signal word: Warning Hazard statements: May cause an allergic skin reaction. Causes eye irritation. Precautionary statements: Wear gloves. Section 3. Composition H315 Skin Sens. H317 Orange oil CAS No. 8028-48-6",
    );
    expect(s.hazardStatements).toEqual(["May cause an allergic skin reaction.", "Causes eye irritation."]);
    expect(suggestFromText("Section 2. Hazard identification Hazard statements: Not applicable Section 3. Composition").hazardStatements).toEqual([]);
  });

  it("AC-4 (item 7): code-first statement with a parenthetical qualifier is kept", () => {
    const s = suggestFromText("Section 2. Hazard identification Hazard statements: H351 Suspected of causing cancer (inhalation). H315 Causes skin irritation. Section 3. Composition");
    expect(s.hazardStatements).toEqual(["H315 Causes skin irritation.", "H351 Suspected of causing cancer (inhalation)."]);
  });

  it("AC-4 (item 7): a trailing code does not pick up an earlier code-first statement", () => {
    const s = suggestFromText(
      "Section 2. Hazard identification Hazard statements: H315 Causes skin irritation. May be fatal if swallowed and enters airways. (H304) Section 3. Composition",
    );
    expect(s.hazardStatements).toEqual(["H304 May be fatal if swallowed and enters airways.", "H315 Causes skin irritation."]);
  });

  it("AC-6 (item 4): the name stops before 'Other means of identification' and 'Additional Names'", () => {
    const a = suggestFromText("Section 1. Identification Product name : Citrus Cleaner Other means of identification : Not applicable Section 2. Hazard identification");
    expect(a.name).toBe("Citrus Cleaner");
    const b = suggestFromText("Section 1. Identification Product identifier: Green Wash Additional Names Lemon Wash Section 2. Hazard identification");
    expect(b.name).toBe("Green Wash");
    const c = suggestFromText("Section 1. Identification Product identifier: Super Clean Other means of Identification: Cleaning Solution Name and Section 2. Hazard identification");
    expect(c.name).toBe("Super Clean");
  });

  it("AC-6 (item 5): manufacturer labels 'Company and address' and 'Name and Address of Responsible Parties' stop before the address", () => {
    const a = suggestFromText("Section 1. Identification Product name: Spray Gel Company and address: Zenith Brands Company 1061 Main Place Springfield, ST 12345 USA Emergency telephone: 1-800-555-0133 Section 2. Hazard identification");
    expect(a.manufacturer).toBe("Zenith Brands Company");
    const b = suggestFromText("Section 1. Identification Product name: Kitchen Wash Name and Address of Responsible Parties: Harbor Products Inc. 22 Dock Road Portland Section 2. Hazard identification");
    expect(b.manufacturer).toBe("Harbor Products Inc");
    const c = suggestFromText("Section 1. Identification Product name: Rinse Manufacturer: PureTest 370 N. Elm Street Section 2. Hazard identification");
    expect(c.manufacturer).toBe("PureTest");
  });

  it("AC-6 (item 6): revision date also reads Issuing date, Date of issue and Preparation Date", () => {
    expect(suggestFromText("Product name: A Issuing date: 2022-05-17 Section 2. Hazard identification").revisionDate).toBe("2022-05-17");
    expect(suggestFromText("Section 16 Date of issue: 05/17/2022").revisionDate).toBe("2022-05-17");
    expect(suggestFromText("Section 16 Preparation Date: 17-May-2022").revisionDate).toBe("2022-05-17");
    expect(suggestFromText("Section 16 Preparation Date: May 17, 2022").revisionDate).toBe("2022-05-17");
  });

  it("AC-6 (item 7): names starting with 'Na' are not treated as N/A", () => {
    const s = suggestFromText("Section 1. Identification Product name: Natural Cleaner Manufacturer: National Chemical Supply Section 2. Hazard identification");
    expect([s.name, s.manufacturer]).toEqual(["Natural Cleaner", "National Chemical Supply"]);
    const na = suggestFromText("Section 1. Identification Product name: N/A Manufacturer: Not available Section 2. Hazard identification");
    expect([na.name, na.manufacturer]).toEqual(["", ""]);
  });

  it("AC-4 (item 7): an inline 'see Section 3' inside Section 2 does not end Section 2", () => {
    const s = suggestFromText(
      "Section 1. Identification Product name: Ref Wash Section 2. Hazard identification Classification (see Section 3 for ingredients) Signal word: Danger Hazard statements: H315 Causes skin irritation. Pictograms: GHS07 Section 3. Composition H317 Orange oil CAS No. 8028-48-6",
    );
    expect(s.signalWord).toBe("DANGER");
    expect(s.hazardStatements).toEqual(["H315 Causes skin irritation."]);
    expect(s.pictograms).toEqual(["GHS07"]);
  });

  it("AC-9: extraction is pure and touches no storage, so saved chemicals are unchanged", async () => {
    const src = await readFile(path.join(process.cwd(), "lib", "extract.ts"), "utf8");
    expect(src).not.toMatch(/from "@\/lib\/storage|@vercel\/blob|node:fs/);
  });
});

