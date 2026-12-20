import { expect, test } from "@playwright/test";

const SAMPLE_PDF = "data/samples/pdfs/sample-bleach-sanitizer.pdf";

test("AC-8: chemical page shows NFPA and HMIS ratings as text and a diamond, with no horizontal overflow", async ({ page }) => {
  await page.goto("/chemicals/sample-bleach-sanitizer");
  const block = page.getByTestId("ratings");
  await expect(block).toBeVisible();
  await expect(block.getByRole("heading", { name: "NFPA 704", exact: true })).toBeVisible();
  await expect(block.getByRole("heading", { name: "HMIS III", exact: true })).toBeVisible();
  await expect(block).toContainText("OX");
  await expect(block).toContainText("3*");
  await expect(block.locator("svg")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test("AC-6, AC-8: word ratings are shown as written and missing HMIS values read Not listed", async ({ page }) => {
  await page.goto("/chemicals/sample-hand-soap");
  const block = page.getByTestId("ratings");
  await expect(block).toContainText("Non-flammable");
  await expect(block).toContainText("Stable");
  await expect(block).toContainText("Not listed");
});

test("AC-8: the ratings block is hidden when no rating is saved", async ({ page }) => {
  await page.goto("/chemicals/sample-glass-cleaner");
  await expect(page.getByRole("heading", { level: 1, name: "Sample Glass Cleaner" })).toBeVisible();
  await expect(page.getByTestId("ratings")).toHaveCount(0);
});

test("AC-9: the editor review form has NFPA and HMIS fields that can be changed before saving", async ({ page }) => {
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByLabel(/PDF file/).setInputFiles(SAMPLE_PDF);
  await expect(page.getByLabel("Product name")).toHaveValue("Sample Bleach Sanitizer");
  for (const label of ["NFPA health", "NFPA flammability", "NFPA instability", "NFPA special hazard", "HMIS health", "HMIS flammability", "HMIS physical hazard", "HMIS PPE"]) {
    await expect(page.getByLabel(label, { exact: true })).toBeVisible();
  }
  await page.getByLabel("NFPA special hazard", { exact: true }).fill("OX");
  await expect(page.getByLabel("NFPA special hazard", { exact: true })).toHaveValue("OX");
});

test("AC-9: suggested ratings from an upload fill the review form", async ({ page }) => {
  await page.route("**/api/editor/upload", (route) =>
    route.fulfill({
      json: {
        pdfKey: "mock.pdf", pdfSha256: "a".repeat(64),
        suggestions: {
          name: "Mock Cleaner", manufacturer: "Vendor", signalWord: null, pictograms: [], hazardStatements: [],
          ratings: { nfpa: { health: "2", flammability: "1", instability: "0", special: "OX" }, hmis: { health: "2*", flammability: "1", physical: "0", ppe: "B" } },
        },
      },
    }),
  );
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByLabel(/PDF file/).setInputFiles(SAMPLE_PDF);
  await expect(page.getByLabel("HMIS health", { exact: true })).toHaveValue("2*");
  await expect(page.getByLabel("NFPA special hazard", { exact: true })).toHaveValue("OX");
  await expect(page.getByLabel("HMIS PPE", { exact: true })).toHaveValue("B");
});

for (const width of [390, 320]) {
  test(`AC-8: every rating value is fully visible at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.goto("/chemicals/sample-hand-soap");
    const block = page.getByTestId("ratings");
    await expect(block).toContainText("Non-flammable");
    const clipped = await block.evaluate((el) => {
      const right = document.documentElement.clientWidth;
      return [...el.querySelectorAll("dd")]
        .filter((d) => d.getBoundingClientRect().right > right + 0.5 || d.scrollWidth > d.clientWidth + 1)
        .map((d) => d.textContent);
    });
    expect(clipped).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  });
}
