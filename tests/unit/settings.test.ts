import { describe, expect, it } from "vitest";
import { CatalogError, createChemical, parseSettings, parseSourceUrl, updateSettings } from "@/lib/catalog-ops";
import type { Catalog } from "@/lib/types";

const base: Catalog = {
  version: 3,
  settings: { siteName: "Old Store", emergencyNumbers: [] },
  chemicals: [],
  changeLog: [],
};

describe("AC-27: binder settings", () => {
  it("validates and trims the site name and emergency numbers", () => {
    expect(parseSettings({ siteName: "  Main Street Store ", emergencyNumbers: [{ label: " Poison Control ", phone: "1-800-222-1222" }] })).toEqual({
      siteName: "Main Street Store",
      emergencyNumbers: [{ label: "Poison Control", phone: "1-800-222-1222" }],
    });
  });

  it.each([
    [{ siteName: "", emergencyNumbers: [] }],
    [{ siteName: "A", emergencyNumbers: "nope" }],
    [{ siteName: "A", emergencyNumbers: [{ label: "", phone: "1-800-222-1222" }] }],
    [{ siteName: "A", emergencyNumbers: [{ label: "X", phone: "call me <b>" }] }],
    [{ siteName: "A", emergencyNumbers: Array.from({ length: 11 }, () => ({ label: "X", phone: "911" })) }],
    [null],
  ])("rejects bad settings %#", (raw) => expect(() => parseSettings(raw)).toThrow(CatalogError));

  it("updates settings and appends a change log entry with editor email and ISO time", () => {
    const next = updateSettings(base, { siteName: "New Store", emergencyNumbers: [{ label: "Fire", phone: "911" }] }, "qa@teamhoneybadger.com", new Date("2026-12-19T10:00:00Z"));
    expect(next.settings.siteName).toBe("New Store");
    expect(next.changeLog).toEqual([{ at: "2026-12-19T10:00:00.000Z", by: "qa@teamhoneybadger.com", chemicalId: "settings", action: "settings" }]);
    expect(base.settings.siteName).toBe("Old Store");
  });
});

describe("AC-25: web source", () => {
  it("accepts only https URLs without credentials as sourceUrl", () => {
    expect(parseSourceUrl("https://example.com/a.pdf")).toBe("https://example.com/a.pdf");
    expect(parseSourceUrl("http://example.com/a.pdf")).toBeNull();
    expect(parseSourceUrl("https://u:p@example.com/a.pdf")).toBeNull();
    expect(parseSourceUrl(42)).toBeNull();
  });

  it("records source web and sourceUrl on create", () => {
    const input = { name: "Web Thing", synonyms: [], manufacturer: "", revisionDate: "", category: "Other", location: "", signalWord: null, pictograms: [], hazardStatements: [], firstAid: "", emergencyPhone: "", ppe: "" };
    const web = createChemical(base, input, { pdfKey: "a.pdf", pdfSha256: "", sourceUrl: "https://example.com/a.pdf" }, "qa@teamhoneybadger.com").chemical;
    expect(web).toMatchObject({ source: "web", sourceUrl: "https://example.com/a.pdf" });
    const up = createChemical(base, input, { pdfKey: "a.pdf", pdfSha256: "" }, "qa@teamhoneybadger.com").chemical;
    expect(up).toMatchObject({ source: "upload", sourceUrl: null });
  });
});
