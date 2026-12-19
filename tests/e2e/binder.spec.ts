import { expect, test } from "@playwright/test";

test("AC-7: /binder shows the active count and Download and Print buttons", async ({ page }) => {
  await page.goto("/binder");
  await expect(page.getByRole("heading", { level: 1, name: "Store SDS binder" })).toBeVisible();
  await expect(page.getByTestId("binder-count")).toContainText("8 active chemicals");
  await expect(page.getByRole("link", { name: "Download binder" })).toHaveAttribute("href", "/api/binder?download=1");
  await expect(page.getByRole("button", { name: "Print binder" })).toBeVisible();
});

test("AC-6: /api/binder returns one PDF", async ({ request }) => {
  const res = await request.get("/api/binder");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toBe("application/pdf");
  expect((await res.body()).subarray(0, 5).toString()).toBe("%PDF-");
});
