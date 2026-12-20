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

describe("theme muted palette", () => {
  const lum = (h: string) => {
    const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  it("D-AC-2: every wedge keeps AA contrast with its text color", async () => {
    const { WEDGES } = await import("@/lib/theme");
    for (const w of WEDGES) {
      const [a, b] = [lum(w.color), lum(w.text)];
      expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
