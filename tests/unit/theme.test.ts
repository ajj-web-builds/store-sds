import { describe, it, expect } from "vitest";
import { wedgeFor } from "@/lib/theme";

const SAMPLE = ["Cleaning", "Sanitizer", "Kitchen", "Floor care", "Fuel and gas", "Maintenance", "Hygiene"];
const GRAY = ["#475569", "#64748B"];

describe("theme category colors", () => {
  it("D-AC-2: no category maps to a gray wedge", () => {
    for (const c of [...SAMPLE, "Other", "Paint", "Pest", "Safety", "x", "Garden", "Lab", "Office"]) {
      expect(GRAY).not.toContain(wedgeFor(c).color);
    }
  });
  it("D-AC-2: sample categories all get different colors", () => {
    expect(new Set(SAMPLE.map((c) => wedgeFor(c).color)).size).toBe(SAMPLE.length);
  });
  it("D-AC-2: deterministic and case-insensitive", () => {
    expect(wedgeFor(" sanitizer ")).toEqual(wedgeFor("Sanitizer"));
    expect(wedgeFor("Paint")).toEqual(wedgeFor("Paint"));
  });
});

describe("theme prototype-name safety", () => {
  it("D-AC-2: names like constructor and __proto__ still get a vivid wedge", () => {
    for (const c of ["constructor", "__proto__", "toString", "hasOwnProperty", "Constructor"]) {
      const w = wedgeFor(c);
      expect(w).toBeDefined();
      expect(w.color).toMatch(/^#/);
      expect(GRAY).not.toContain(w.color);
    }
  });
});
