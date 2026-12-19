import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = ["/", "/chemicals/sample-bleach-sanitizer", "/binder", "/chemicals/missing"];

for (const url of pages) {
  test(`AC-11: axe finds no serious or critical violations on ${url}`, async ({ page }) => {
    await page.goto(url);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    const bad = violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(bad.map((v) => `${v.id}: ${v.nodes[0]?.html}`)).toEqual([]);
  });

  test(`AC-10: no horizontal scroll and 44px targets on ${url}`, async ({ page }) => {
    await page.goto(url);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)).toBe(false);
    const small = await page.evaluate(() =>
      [...document.querySelectorAll("a, button, input")]
        .filter((el) => !el.closest(".sr-only") && !(el as HTMLElement).className.toString().includes("sr-only"))
        .map((el) => ({ t: (el.textContent || el.id).trim().slice(0, 30), r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.height > 0 && r.height < 44)
        .map(({ t, r }) => `${t} ${Math.round(r.height)}px`),
    );
    expect(small).toEqual([]);
  });
}

test("AC-12: CSP is self-only and the page loads no third-party hosts", async ({ page }) => {
  const hosts = new Set<string>();
  page.on("request", (r) => hosts.add(new URL(r.url()).host));
  const res = await page.goto("/");
  const csp = res?.headers()["content-security-policy"] ?? "";
  expect(csp).toContain("default-src 'self'");
  // AC-22: the only external origin allowed is Google sign-in.
  const origins = new Set(csp.match(/https?:\/\/[^\s;]+/g) ?? []);
  expect([...origins]).toEqual(["https://accounts.google.com"]);
  expect([...hosts]).toEqual(["localhost:3000"]);
});

test("AC-10: signal word is text, not color alone", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("article").first()).toContainText(/DANGER|WARNING|NO SIGNAL WORD/);
});
