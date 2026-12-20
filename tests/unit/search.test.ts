import { describe, expect, it } from "vitest";
import { categoriesOf, searchChemicals } from "@/lib/search";
import { getActiveChemicals, samplesAdapter } from "@/lib/storage";

describe("search", () => {
  it("AC-2: case-insensitive partial match over name, synonym, manufacturer, category, location", async () => {
    const list = await getActiveChemicals(samplesAdapter());
    const ids = (q: string, cat: string | null = null) => searchChemicals(list, q, cat).map((c) => c.id);
    expect(ids("BLEA")).toContain("sample-bleach-sanitizer");
    expect(ids("hypochlorite")).toEqual(["sample-bleach-sanitizer"]);
    expect(ids("example gas")).toEqual(["sample-propane-cylinder"]);
    expect(ids("janitor")).toEqual(["sample-floor-degreaser"]);
    expect(ids("kitchen")).toContain("sample-oven-degreaser");
    expect(ids("zzzz")).toEqual([]);
    expect(ids("", "Sanitizer")).toEqual(["sample-bleach-sanitizer"]);
    expect(categoriesOf(list)).toContain("Cleaning");
  });
});
