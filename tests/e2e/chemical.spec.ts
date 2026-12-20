import { expect, test } from "@playwright/test";

test("AC-4: chemical page shows the summary and Open PDF / Print controls", async ({ page }) => {
  await page.goto("/chemicals/sample-bleach-sanitizer");
  await expect(page.getByRole("heading", { level: 1, name: "Sample Bleach Sanitizer" })).toBeVisible();
  for (const text of ["Example Chemical Supply", "2025-06-02", "Sanitizer", "Back room shelf B", "DANGER", "H314", "Skin: remove contaminated", "1-800-555-0100"]) {
    await expect(page.getByRole("region", { name: "Summary" })).toContainText(text);
  }
  await expect(page.getByRole("link", { name: "Open PDF" })).toHaveAttribute("href", "/api/chemicals/sample-bleach-sanitizer/pdf");
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
});

test("AC-4: unknown id shows a friendly not-found page", async ({ page }) => {
  await page.goto("/chemicals/does-not-exist");
  await expect(page.getByRole("heading", { level: 1, name: "Chemical not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Search all chemicals" })).toBeVisible();
});

test("AC-5: PDF route serves application/pdf and 404s unknown ids", async ({ request }) => {
  const ok = await request.get("/api/chemicals/sample-hand-soap/pdf");
  expect(ok.status()).toBe(200);
  expect(ok.headers()["content-type"]).toBe("application/pdf");
  expect((await ok.body()).subarray(0, 5).toString()).toBe("%PDF-");
  expect((await request.get("/api/chemicals/nope/pdf")).status()).toBe(404);
});

test("AC-3, AC-4: chemical page shows the official pictograms with names, once each", async ({ page }) => {
  await page.goto("/chemicals/sample-bleach-sanitizer");
  const summary = page.getByRole("region", { name: "Summary" });
  const imgs = summary.getByRole("img");
  await expect(imgs).toHaveCount(2);
  await expect(summary.getByRole("img", { name: "Corrosive (GHS05)" })).toHaveAttribute("src", "/pictograms/ghs05.svg");
  await expect(summary.getByRole("img", { name: "Environmental hazard (GHS09)" })).toHaveAttribute("src", "/pictograms/ghs09.svg");
  await expect.poll(() => imgs.first().evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true);
});

test("AC-3: print view keeps the official pictograms", async ({ page }) => {
  await page.goto("/chemicals/sample-bleach-sanitizer");
  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("img", { name: "Corrosive (GHS05)" })).toBeVisible();
});
