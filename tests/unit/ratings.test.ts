import { describe, expect, it } from "vitest";
import { createChemical, editChemical, parseChemicalInput } from "@/lib/catalog-ops";
import { emptyRatings, hasRatings, parseRatings, ratingsFromText } from "@/lib/ratings";
import { suggestFromText } from "@/lib/extract";
import type { Catalog, Chemical } from "@/lib/types";

// Synthetic text only. No real SDS content or PDFs (AC-10).
const CHART =
  "SECTION 16: Other information Product AS SOLD NFPA Health: 3 Flammability: 1 Instability: 0 Special: OX HMIS III Health: 2* Flammability: 1 Physical Hazard: 0 PPE: B " +
  "Product AT USE DILUTION NFPA Health: 1 Flammability: 0 Instability: 0 Special: HMIS III Health: 1 Flammability: 0 Physical Hazard: 0 PPE: A";

describe("NFPA and HMIS extraction", () => {
  it("AC-2: suggests as-sold NFPA and HMIS ratings stated in text", () => {
    const r = ratingsFromText("Section 16 NFPA Health 2 Flammability 3 Instability 1 Special None HMIS Health 1 Flammability 3 Physical Hazard 1 PPE C");
    expect(r.nfpa).toEqual({ health: "2", flammability: "3", instability: "1", special: "None" });
    expect(r.hmis).toEqual({ health: "1", flammability: "3", physical: "1", ppe: "C" });
  });

  it("AC-2: suggestFromText returns the ratings with the other suggestions", () => {
    expect(suggestFromText("Section 1. Identification Product name: Test Wipe. Section 2. Hazard identification " + CHART).ratings.nfpa.health).toBe("3");
  });

  it("AC-3: uses the as-sold ratings when use-dilution ratings follow", () => {
    const r = ratingsFromText(CHART);
    expect(r.nfpa).toEqual({ health: "3", flammability: "1", instability: "0", special: "OX" });
    expect(r.hmis).toEqual({ health: "2*", flammability: "1", physical: "0", ppe: "B" });
  });

  it("AC-3: an at-use-only chart is not used as the product's ratings", () => {
    const r = ratingsFromText("Section 16 Product AT USE DILUTION NFPA Health: 1 Flammability: 0 Instability: 0 HMIS Health: 1 Flammability: 0 Physical Hazard: 0");
    expect(hasRatings(r)).toBe(false);
  });

  it("AC-4: keeps the chronic mark on HMIS health", () => {
    expect(ratingsFromText("HMIS III Health: 2* Flammability: 0 Physical Hazard: 0").hmis.health).toBe("2*");
    expect(ratingsFromText("HMIS III Health: *3 Flammability: 0").hmis.health).toBe("3*");
    expect(ratingsFromText("HMIS III Health: 2 Flammability: 0").hmis.health).toBe("2");
  });

  it("AC-5: keeps a special hazard such as OX and leaves an empty one empty", () => {
    expect(ratingsFromText("NFPA Health: 1 Flammability: 0 Instability: 0 Special hazard: OX").nfpa.special).toBe("OX");
    expect(ratingsFromText("NFPA Health: 1 Flammability: 0 Instability: 0 Special hazard: HMIS Health: 1").nfpa.special).toBe("");
    expect(ratingsFromText("NFPA Health: 1 Flammability: 0 Instability: 0 Special:").nfpa.special).toBe("");
  });

  it("AC-6: keeps word ratings as written when no number is printed", () => {
    const r = ratingsFromText("NFPA Health – None Flammability – Non-flammable Stability – Stable Special - None");
    expect(r.nfpa).toEqual({ health: "None", flammability: "Non-flammable", instability: "Stable", special: "None" });
  });

  it("AC-6: reads the dashed number style (HMIS and NFPA lines)", () => {
    const r = ratingsFromText("HMIS – Health -2 Flammability -1 Physical Hazard -1 PPE –B NFPA – Health -2 Flammability -1 Reactivity -1");
    expect(r.hmis).toEqual({ health: "2", flammability: "1", physical: "1", ppe: "B" });
    expect(r.nfpa).toEqual({ health: "2", flammability: "1", instability: "1", special: "" });
  });

  it("AC-7: a sheet with no chart or unreadable text suggests empty ratings", () => {
    for (const t of ["", "   ", "Section 2 Health hazards: may irritate. Flammability: not applicable. Meets NFPA 30 storage rules.", "\u0000\u0001 ��"]) {
      expect(ratingsFromText(t)).toEqual(emptyRatings());
    }
    expect(suggestFromText("").ratings).toEqual(emptyRatings());
  });

  it("AC-7: a stray NFPA mention does not hide a later real chart", () => {
    const r = ratingsFromText("Store per NFPA 30 rules. Section 16 NFPA Health: 1 Flammability: 2 Instability: 0");
    expect(r.nfpa).toMatchObject({ health: "1", flammability: "2", instability: "0" });
  });

  it("AC-2: does not read the letter of an ordinary word as a PPE rating or special hazard", () => {
    const r = ratingsFromText("HMIS Health: 1 Flammability: 0 Physical Hazard: 0 PPE a respirator is needed NFPA Health: 1 Special with care");
    expect(r.hmis.ppe).toBe("");
    expect(r.nfpa.special).toBe("");
  });
});

describe("ratings in the catalog", () => {
  const base: Catalog = { version: 1, settings: { siteName: "S", emergencyNumbers: [] }, chemicals: [], changeLog: [] };

  it("AC-1: stores NFPA and HMIS values; missing values are empty", () => {
    const input = parseChemicalInput({ name: "X", ratings: { nfpa: { health: "2", special: "OX" }, hmis: { health: "2*", ppe: "B" } } });
    expect(input.ratings.nfpa).toEqual({ health: "2", flammability: "", instability: "", special: "OX" });
    expect(input.ratings.hmis).toEqual({ health: "2*", flammability: "", physical: "", ppe: "B" });
    expect(parseChemicalInput({ name: "X" }).ratings).toEqual(emptyRatings());
    const { chemical } = createChemical(base, input, { pdfKey: "a.pdf", pdfSha256: "0".repeat(64) }, "e@x.com");
    expect(chemical.ratings?.nfpa.special).toBe("OX");
  });

  it("AC-1: existing records without ratings still load and edit", () => {
    const { chemical } = createChemical(base, parseChemicalInput({ name: "Old" }), { pdfKey: "a.pdf", pdfSha256: "0".repeat(64) }, "e@x.com");
    const old: Chemical = { ...chemical };
    delete old.ratings;
    const cat = { ...base, chemicals: [old] };
    expect(hasRatings(cat.chemicals[0].ratings)).toBe(false);
    const edited = editChemical(cat, old.id, parseChemicalInput({ name: "Old", ratings: { hmis: { health: "1" } } }), "e@x.com");
    expect(edited.chemicals[0].ratings?.hmis.health).toBe("1");
  });

  it("AC-1: server cleans odd client values", () => {
    const r = parseRatings({ nfpa: { health: "<script>2</script>", flammability: 5, special: "x".repeat(100) }, hmis: "bad" });
    expect(r.nfpa.health).toBe("script2/script");
    expect(r.nfpa.flammability).toBe("");
    expect(r.nfpa.special.length).toBe(24);
    expect(r.hmis).toEqual(emptyRatings().hmis);
    expect(parseRatings(null)).toEqual(emptyRatings());
  });
});

describe("catalog reading keeps ratings", () => {
  const rec = { id: "a", name: "A", pdfKey: "a.pdf" };
  it("AC-1: saved ratings survive a read, and records without ratings gain no field", async () => {
    const { parseCatalog } = await import("@/lib/storage/catalog");
    const cat = parseCatalog({ chemicals: [{ ...rec, ratings: { nfpa: { health: "2", special: "OX" } } }, { ...rec, id: "b" }] });
    expect(cat?.chemicals[0].ratings?.nfpa).toEqual({ health: "2", flammability: "", instability: "", special: "OX" });
    expect(cat?.chemicals[1]).not.toHaveProperty("ratings");
  });
});
