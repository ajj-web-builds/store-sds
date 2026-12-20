import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PICTOGRAMS, pictogramLabel } from "@/components/Pictogram";

const CODES = Array.from({ length: 9 }, (_, i) => `GHS0${i + 1}`);
const LABELS = ["Explosive", "Flammable", "Oxidizing", "Gas under pressure", "Corrosive", "Toxic", "Irritant or harmful", "Serious health hazard", "Environmental hazard"];

describe("official GHS pictograms", () => {
  it("AC-1: GHS01 to GHS09 each point at an official SVG file in public/pictograms", () => {
    expect(Object.keys(PICTOGRAMS)).toEqual(CODES);
    for (const code of CODES) {
      const file = path.join(process.cwd(), "public", PICTOGRAMS[code].src);
      const svg = fs.readFileSync(file, "utf8");
      expect(svg).toContain("<svg");
      expect(svg).not.toMatch(/<script|onload=|href="https?:/i);
    }
  });

  it("AC-2: each file keeps a white background and a red diamond border", () => {
    for (const code of CODES) {
      const svg = fs.readFileSync(path.join(process.cwd(), "public", PICTOGRAMS[code].src), "utf8").toLowerCase();
      expect(svg).toMatch(/#fff\b|#ffffff/);
      expect(svg).toMatch(/#f00\b|#ff0000|"red"/);
    }
  });

  it("AC-5: labels (accessible names) are unchanged", () => {
    expect(CODES.map((c) => pictogramLabel(c))).toEqual(LABELS);
    expect(pictogramLabel("GHS99")).toBe("GHS99");
  });
});
