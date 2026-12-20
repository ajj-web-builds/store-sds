import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const pages = ["/", "/chemicals/sample-bleach-sanitizer", "/binder", "/qr", "/editor", "/chemicals/missing"];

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

test("D-AC-3: color-contrast passes on home with every category chip and card", async ({ page }) => {
  await page.goto("/");
  const { violations } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  expect(violations.map((v) => v.nodes[0]?.html)).toEqual([]);
});

test("D-AC-2: category chips and card edges use the wheel palette deterministically", async ({ page }) => {
  await page.goto("/");
  const edges = () => page.locator("[data-testid=chemical-card]").evaluateAll((els) => els.map((e) => getComputedStyle(e).borderLeftColor));
  const first = await edges();
  await page.reload();
  expect(await edges()).toEqual(first);
  expect(first.every((c) => c !== "rgba(0, 0, 0, 0)")).toBe(true);
});

test("D-AC-6: back path stays visible on a 390px detail page", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/chemicals/sample-bleach-sanitizer");
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await expect(page.getByRole("link", { name: /All chemicals/ })).toBeInViewport();
});

test("D-AC-7: transitions are disabled under prefers-reduced-motion", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const d = await page.locator("[data-testid=chemical-card]").first().evaluate((e) => getComputedStyle(e).transitionDuration);
  expect(d).toBe("0s");
});

test("D-AC-1: dark navy background", async ({ page }) => {
  await page.goto("/");
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(11, 27, 58)");
});

test("D-AC-4: hero keeps search above the fold at 390px and cards have a category band", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const box = await page.locator("#q").boundingBox();
  expect(box!.y + box!.height).toBeLessThan(844);
  await expect(page.getByTestId("card-band").first()).toBeVisible();
});

test("D-AC-4: at 390px at least 4 category chips share the first row and each is 36px+ tall", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const chips = page.getByRole("group", { name: "Filter by category" }).getByRole("button");
  const boxes = [];
  for (let i = 0; i < (await chips.count()); i++) boxes.push((await chips.nth(i).boundingBox())!);
  const firstRowTop = Math.min(...boxes.map((b) => b.y));
  expect(boxes.filter((b) => Math.abs(b.y - firstRowTop) < 4).length).toBeGreaterThanOrEqual(4);
  for (const b of boxes) expect(b.height).toBeGreaterThanOrEqual(36);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
