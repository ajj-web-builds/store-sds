import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const serious = (violations: { id: string; impact?: string | null; nodes: { html: string }[] }[]) =>
  violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => `${v.id}: ${v.nodes[0]?.html}`);

test("AC-26: the QR Code button opens a modal with a local inline SVG QR and a link to the poster", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && u.host !== "localhost:3000") external.push(u.host);
  });
  await page.goto("/");
  await page.getByRole("button", { name: "QR Code" }).click();
  const dialog = page.getByRole("dialog", { name: /Scan to open the binder/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("img", { name: /QR code that opens http/ })).toBeVisible();
  await expect(dialog.locator("svg")).toHaveCount(1);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(serious(violations)).toEqual([]);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: "QR Code" }).click();
  await dialog.getByRole("link", { name: "Printable poster" }).click();
  await expect(page).toHaveURL(/\/qr$/);
  expect(external).toEqual([]);
});

test("AC-26: /qr poster has one h1, a big QR code, instructions and a Print Poster button, with no external requests", async ({ page }) => {
  const external: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.protocol.startsWith("http") && u.host !== "localhost:3000") external.push(u.host);
  });
  await page.goto("/qr");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByTestId("poster-site-name")).not.toBeEmpty();
  await expect(page.getByRole("img", { name: /QR code that opens/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Crew and inspectors" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print Poster" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(serious(violations)).toEqual([]);
  expect(external).toEqual([]);
});
