import { PDFDocument } from "pdf-lib";
import { expect, test } from "@playwright/test";

const candidate = { title: "Acme Window Cleaner SDS [PDF]", site: "example.com", url: "https://example.com/acme.pdf", likelyPdf: true };

test("AC-1: /editor still asks for the company sign-in and refuses signed-out edits", async ({ page, request }) => {
  await page.goto("/editor");
  await expect(page.getByRole("button", { name: "Test sign-in" })).toBeVisible();
  await expect(page.getByLabel(/PDF file/)).toBeHidden();
  expect((await request.patch("/api/editor/chemicals/sample-bleach-sanitizer", { data: { action: "archive" } })).status()).toBe(401);
  expect((await request.patch("/api/editor/settings", { data: {} })).status()).toBe(401);
});

test("AC-2: no public page, header, footer, binder, QR page or sitemap links to the editor", async ({ page, request }) => {
  for (const url of ["/", "/binder", "/qr", "/chemicals/sample-bleach-sanitizer"]) {
    await page.goto(url);
    expect(await page.locator('a[href*="editor"]').count(), url).toBe(0);
    expect((await page.content()).toLowerCase(), url).not.toContain("/editor");
  }
  for (const url of ["/sitemap.xml", "/robots.txt"]) {
    const res = await request.get(url);
    if (res.ok()) expect(await res.text()).not.toContain("editor");
  }
});

test("AC-3: stored matches show first, then the online search", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Find a chemical").fill("bleach");
  const cards = page.getByTestId("chemical-card");
  await expect(cards.first()).toBeVisible();
  const cardBox = await cards.first().boundingBox();
  const addBox = await page.getByTestId("public-add").boundingBox();
  expect(cardBox!.y).toBeLessThan(addBox!.y);
});

test("AC-4, AC-5: search online and add a found sheet without signing in", async ({ page }) => {
  await page.route("**/api/public/lookup", (r) => r.fulfill({ json: { status: "ok", results: [candidate], searchUrl: "https://duckduckgo.com/?q=x" } }));
  let added: unknown = null;
  await page.route("**/api/public/add", (r) => {
    added = r.request().postDataJSON();
    return r.fulfill({ json: { status: "added", id: "acme-window-cleaner", name: "Acme Window Cleaner" } });
  });
  await page.goto("/");
  await page.getByLabel("Find a chemical").fill("acme window");
  await expect(page.getByTestId("no-results")).toBeVisible();
  await page.getByRole("button", { name: /Search online for/ }).click();
  await expect(page.getByRole("list", { name: "Online results" })).toContainText("Acme Window Cleaner");
  await page.getByRole("button", { name: /Add Acme Window Cleaner/ }).click();
  await expect(page.getByTestId("public-add").getByRole("status")).toContainText("Added Acme Window Cleaner");
  expect(added).toEqual({ url: candidate.url });
});

test("AC-6, AC-8: upload a PDF without signing in, and the same PDF is not added twice", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "catalog writes are shared state; run once");
  // A fresh one-page PDF whose name matches no sample, so other specs' searches stay unchanged.
  const doc = await PDFDocument.create();
  doc.addPage().drawText(`Zephyr test sheet ${Date.now()}`);
  const bytes = Buffer.from(await doc.save());
  await page.goto("/");
  const file = { name: "zephyr-e2e-public.pdf", mimeType: "application/pdf", buffer: bytes };
  await page.getByLabel(/Or upload a PDF/).setInputFiles(file);
  const status = page.getByTestId("public-add").getByRole("status");
  await expect(status).toContainText("Added");
  await page.getByLabel(/Or upload a PDF/).setInputFiles(file);
  await expect(status).toContainText("already in the database");
});

test("AC-7: the public add route has no way to edit, archive, restore or delete", async ({ request }) => {
  for (const method of ["PATCH", "PUT", "DELETE"] as const) {
    const res = await request.fetch("/api/public/add", { method, data: { action: "archive", id: "sample-bleach-sanitizer" } });
    expect(res.status(), method).toBe(405);
  }
});

test("AC-9: a file that is not a PDF is refused with a plain message", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel(/Or upload a PDF/).setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("just text") });
  await expect(page.getByTestId("public-add").getByRole("status")).toContainText("not a PDF");
});

const page1 = { title: "Acme Window Cleaner product page", site: "example.com", url: "https://example.com/products/acme", likelyPdf: false };
const mockResults = async (page: import("@playwright/test").Page) => {
  await page.route("**/api/public/lookup", (r) => r.fulfill({ json: { status: "ok", results: [candidate, page1], searchUrl: "https://duckduckgo.com/?q=x" } }));
  await page.goto("/");
  await page.getByLabel("Find a chemical").fill("acme window");
  await page.getByRole("button", { name: /Search online for/ }).click();
  await expect(page.getByRole("list", { name: "Online results" })).toBeVisible();
};

test("P18 AC-1: each online result title is a link that opens in a new tab", async ({ page }) => {
  await mockResults(page);
  for (const c of [candidate, page1]) {
    const link = page.getByRole("link", { name: new RegExp(c.title) });
    await expect(link).toHaveAttribute("href", c.url);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", /noopener/);
  }
});

test("P18 AC-2: a web-page result shows the not-saved notice; a PDF result does not", async ({ page }) => {
  await mockResults(page);
  const items = page.getByRole("list", { name: "Online results" }).getByRole("listitem");
  await expect(items.nth(1).getByTestId("web-page-notice")).toContainText("will not be saved to the database unless a PDF is uploaded");
  await expect(items.nth(0).getByTestId("web-page-notice")).toHaveCount(0);
});

test("P18 AC-3, AC-4: PDF result keeps Add; a web-page result has no Add and saves nothing", async ({ page }) => {
  let adds = 0;
  await page.route("**/api/public/add", (r) => {
    adds++;
    return r.fulfill({ json: { status: "added", id: "acme-window-cleaner", name: "Acme Window Cleaner" } });
  });
  await mockResults(page);
  await expect(page.getByRole("button", { name: /Add Acme Window Cleaner Product page/i })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Add/ })).toHaveCount(1);
  await page.getByRole("button", { name: /^Add/ }).click();
  await expect(page.getByTestId("public-add").getByRole("status")).toContainText("Added");
  expect(adds).toBe(1);
});
