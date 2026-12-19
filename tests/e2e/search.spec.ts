import { expect, test } from "@playwright/test";

test("AC-1: home shows title, big search input and sample cards, no login", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Store SDS Manager" })).toBeVisible();
  await expect(page.getByLabel("Find a chemical")).toBeVisible();
  await expect(page.getByRole("list", { name: "Chemicals" }).getByRole("listitem")).toHaveCount(8);
});

test("AC-2: typing filters instantly, chips filter, no-results message", async ({ page }) => {
  await page.goto("/");
  const q = page.getByLabel("Find a chemical");
  await q.fill("BLEACH");
  await expect(page.getByRole("list", { name: "Chemicals" }).getByRole("listitem")).toHaveCount(1);
  await q.fill("zzzzz");
  await expect(page.getByTestId("no-results")).toContainText("No chemicals match");
  await q.fill("");
  await page.getByRole("button", { name: "Kitchen" }).click();
  await expect(page.getByRole("list", { name: "Chemicals" }).getByRole("listitem")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Kitchen" })).toHaveAttribute("aria-pressed", "true");
});

test("AC-3: card shows manufacturer, category/location, signal word text and pictogram names", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Find a chemical").fill("bleach");
  const card = page.getByRole("article");
  await expect(card).toContainText("Example Chemical Supply");
  await expect(card).toContainText("Sanitizer · Back room shelf B");
  await expect(card).toContainText("DANGER");
  await expect(card.getByRole("img", { name: /Corrosive/ })).toBeVisible();
  await expect(card.getByRole("img", { name: /Environmental hazard/ })).toBeVisible();
});
