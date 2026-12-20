import path from "node:path";
import { expect, test } from "@playwright/test";

const SAMPLE_PDF = path.join(process.cwd(), "data", "samples", "pdfs", "sample-bleach-sanitizer.pdf");

test("AC-17: read pages and PDF/binder routes stay open without signing in", async ({ page, request }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect((await request.get("/api/binder")).status()).toBe(200);
  expect((await request.get("/api/chemicals/sample-bleach-sanitizer/pdf")).status()).toBe(200);
});

test("AC-17: every write route rejects requests without a valid editor token", async ({ request }) => {
  expect((await request.get("/api/editor/chemicals")).status()).toBe(401);
  expect((await request.post("/api/editor/chemicals", { data: {} })).status()).toBe(401);
  expect((await request.patch("/api/editor/chemicals/sample-bleach-sanitizer", { data: { action: "archive" } })).status()).toBe(401);
  expect((await request.post("/api/editor/upload", { multipart: { file: { name: "a.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") } } })).status()).toBe(401);
});

test("AC-15: a bad bearer token and a non-company test email are rejected", async ({ request }) => {
  const bad = await request.get("/api/editor/chemicals", { headers: { Authorization: "Bearer not.a.token" } });
  expect(bad.status()).toBe(401);
  const other = await request.get("/api/editor/chemicals", { headers: { "x-sds-e2e-editor": "someone@gmail.com" } });
  expect(other.status()).toBe(401);
});

test("AC-22: CSP allows only Google sign-in besides self, and the Google script is not on read pages", async ({ page }) => {
  const requested: string[] = [];
  page.on("request", (r) => requested.push(new URL(r.url()).host));
  const res = await page.goto("/");
  const csp = res?.headers()["content-security-policy"] ?? "";
  expect(new Set(csp.match(/https?:\/\/[^\s;]+/g))).toEqual(new Set(["https://accounts.google.com"]));
  expect(requested.filter((h) => h !== "localhost:3000")).toEqual([]);
});

test("AC-16: editor page shows the test sign-in only when test auth is on", async ({ page }) => {
  await page.goto("/editor");
  await expect(page.getByRole("heading", { level: 1, name: "Editor" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Test sign-in" })).toBeVisible();
  await expect(page.getByLabel(/PDF file/)).toBeHidden();
});

test("AC-18: a file that is not a PDF gets a plain-English error", async ({ page }) => {
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByLabel(/PDF file/).setInputFiles({ name: "notes.pdf", mimeType: "application/pdf", buffer: Buffer.from("just some text") });
  await expect(page.getByRole("status")).toContainText("not a PDF");
});

test("AC-19, AC-20: upload, review suggestions, save, archive and restore", async ({ page }, info) => {
  // The catalog is shared by both projects on one server, so only one project changes it.
  test.skip(info.project.name !== "desktop", "catalog writes are shared state; run once");
  const name = `E2E Cleaner ${info.project.name} ${Date.now()}`;
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByLabel(/PDF file/).setInputFiles(SAMPLE_PDF);

  // AC-19: suggestions are shown in an editable form before saving.
  const nameInput = page.getByLabel("Product name");
  await expect(nameInput).toHaveValue("Sample Bleach Sanitizer");
  await expect(page.getByLabel("Manufacturer")).toHaveValue(/Example Chemical Supply/);
  await expect(page.getByLabel("Emergency phone")).toHaveValue("1-800-555-0100");
  // AC-25: the pending PDF can be previewed before saving.
  await expect(page.getByRole("link", { name: "Open PDF preview" })).toBeVisible();
  await nameInput.fill(name);
  await page.getByRole("button", { name: "Save" }).click();
  try {
  await expect(page.getByRole("status")).toContainText("Saved");
  const row = page.getByRole("listitem").filter({ hasText: name });
  await expect(row).toBeVisible();

  const searchFor = async () => {
    await page.goto("/");
    await page.getByLabel("Find a chemical").fill(name);
  };
  await searchFor();
  await expect(page.getByRole("article").filter({ hasText: name })).toBeVisible();

  // Archive hides it from search.
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: /Archive/ }).click();
  await expect(page.getByRole("status")).toContainText("archived");
  await searchFor();
  await expect(page.getByRole("article").filter({ hasText: name })).toHaveCount(0);

  // Restore brings it back.
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: /Restore/ }).click();
  await expect(page.getByRole("status")).toContainText("restored");
  await searchFor();
  await expect(page.getByRole("article").filter({ hasText: name })).toBeVisible();

  } finally {
    // Clean up even on failure: archive the temporary chemical so it does not leak into other specs.
    await page.goto("/editor");
    await page.getByRole("button", { name: "Test sign-in" }).click();
    const archive = page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: /Archive/ });
    const present = await archive.waitFor({ timeout: 5000 }).then(() => true, () => false);
    if (present) {
      await archive.click();
      await expect(page.getByRole("status")).toContainText("archived");
    }
  }
});

const signIn = async (page: import("@playwright/test").Page) => {
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
};

test("AC-17: lookup, import-url and settings routes reject requests without editor auth", async ({ request }) => {
  expect((await request.post("/api/editor/lookup", { data: { query: "bleach" } })).status()).toBe(401);
  expect((await request.post("/api/editor/import-url", { data: { url: "https://example.com/a.pdf" } })).status()).toBe(401);
  expect((await request.patch("/api/editor/settings", { data: {} })).status()).toBe(401);
});

test("AC-23: web lookup lists candidates with a PDF marker (mocked search) and imports a pick", async ({ page }) => {
  await page.route("**/api/editor/lookup", (route) =>
    route.fulfill({
      json: {
        status: "ok",
        searchUrl: "https://duckduckgo.com/?q=x",
        results: [{ title: "Bleach SDS", site: "vendor.example", url: "https://vendor.example/bleach.pdf", likelyPdf: true }],
      },
    }),
  );
  let imported = "";
  await page.route("**/api/editor/import-url", (route) => {
    imported = route.request().postDataJSON().url;
    return route.fulfill({
      json: { pdfKey: "mock.pdf", pdfSha256: "a".repeat(64), sourceUrl: imported, suggestions: { name: "Imported Bleach", manufacturer: "Vendor", signalWord: "DANGER", pictograms: ["GHS05"], hazardStatements: [] } },
    });
  });
  await signIn(page);
  await page.getByLabel("Search the web for").fill("bleach");
  await page.getByRole("button", { name: "Search the web" }).click();
  const results = page.getByRole("list", { name: "Search results" });
  await expect(results).toContainText("vendor.example");
  await expect(results).toContainText("PDF");
  // AC-25: importing shows an editable preview; nothing is saved until Save.
  await results.getByRole("button", { name: /Import/ }).click();
  expect(imported).toBe("https://vendor.example/bleach.pdf");
  await expect(page.getByLabel("Product name")).toHaveValue("Imported Bleach");
  await expect(page.getByRole("heading", { name: "Review details" })).toBeVisible();
});

test("AC-23: when web search is unavailable the editor sees a notice, the paste box and an Open web search link", async ({ page }) => {
  await page.route("**/api/editor/lookup", (route) =>
    route.fulfill({ json: { status: "unavailable", reason: "challenge", searchUrl: "https://duckduckgo.com/?q=bleach%20safety%20data%20sheet" } }),
  );
  await signIn(page);
  await page.getByLabel("Search the web for").fill("bleach");
  await page.getByRole("button", { name: "Search the web" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "unavailable right now" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open web search" })).toHaveAttribute("href", /duckduckgo\.com/);
  await expect(page.getByLabel(/paste a link to the PDF/i)).toBeVisible();
});

test("AC-24, AC-25: pasting a private or non-https address is refused in plain English and saves nothing", async ({ page }) => {
  await signIn(page);
  const paste = page.getByLabel(/paste a link to the PDF/i);
  await paste.fill("https://127.0.0.1/a.pdf");
  await page.getByRole("button", { name: "Import PDF" }).click();
  await expect(page.getByRole("status")).toContainText("private or restricted");
  await paste.fill("http://example.com/a.pdf");
  await page.getByRole("button", { name: "Import PDF" }).click();
  await expect(page.getByRole("status")).toContainText("https://");
  await expect(page.getByRole("heading", { name: "Review details" })).toHaveCount(0);
});

test("AC-27: settings update the home page, chemical page and /qr poster, then are restored", async ({ page }, info) => {
  // The catalog is shared by both projects on one server, so only one project edits settings.
  test.skip(info.project.name !== "desktop", "settings are shared state; run once");
  const name = `E2E Store ${Date.now()}`;
  await signIn(page);
  await expect(page.getByLabel("Store name")).not.toHaveValue("");
  const original = {
    name: await page.getByLabel("Store name").inputValue(),
    count: await page.getByLabel(/Emergency number \d+ name/).count(),
  };
  const submit = async (siteName: string, extra: boolean) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      await page.reload();
      await page.getByRole("button", { name: "Test sign-in" }).click();
      await expect(page.getByLabel("Store name")).not.toHaveValue("");
      await page.getByLabel("Store name").fill(siteName);
      if (extra) {
        await page.getByRole("button", { name: "Add emergency number" }).click();
        const n = await page.getByLabel(/Emergency number \d+ name/).count();
        await page.getByLabel(`Emergency number ${n} name`).fill("E2E Line");
        await page.getByLabel(`Emergency number ${n} phone`).fill("1-800-555-0199");
      }
      await page.getByRole("button", { name: "Update settings" }).click();
      const status = page.getByRole("status");
      await expect(status).not.toBeEmpty();
      if ((await status.textContent())?.includes("Settings saved")) return;
    }
    throw new Error("Could not save settings after retries");
  };
  try {
    await submit(name, true);
    await page.goto("/");
    await expect(page.getByTestId("site-name")).toHaveText(name);
    await expect(page.getByTestId("emergency-numbers")).toContainText("E2E Line 1-800-555-0199");
    await page.goto("/chemicals/sample-bleach-sanitizer");
    await expect(page.getByRole("heading", { name: new RegExp(name) })).toBeVisible();
    await expect(page.getByTestId("emergency-numbers")).toContainText("E2E Line: 1-800-555-0199");
    await page.goto("/qr");
    await expect(page.getByTestId("poster-site-name")).toHaveText(name);
    await expect(page.getByText("E2E Line: 1-800-555-0199")).toBeVisible();
  } finally {
    // Restore: original name and remove the temporary emergency number (it is the last row).
    for (let attempt = 0; attempt < 5; attempt++) {
      await page.goto("/editor");
      await page.getByRole("button", { name: "Test sign-in" }).click();
      await expect(page.getByLabel("Store name")).not.toHaveValue("");
      await page.getByLabel("Store name").fill(original.name);
      while ((await page.getByLabel(/Emergency number \d+ name/).count()) > original.count) {
        await page.getByRole("button", { name: /Remove emergency number/ }).last().click();
      }
      await page.getByRole("button", { name: "Update settings" }).click();
      await expect(page.getByRole("status")).not.toBeEmpty();
      if ((await page.getByRole("status").textContent())?.includes("Settings saved")) break;
    }
  }
});

test("AC-1 AC-2 AC-3 AC-6: home emergency numbers each sit on their own line at 390px and never split", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "settings are shared state; run once");
  await page.setViewportSize({ width: 390, height: 844 });
  await signIn(page);
  await expect(page.getByLabel("Store name")).not.toHaveValue("");
  const original = await page.getByLabel(/Emergency number \d+ name/).count();
  const save = async (extra: number) => {
    for (let attempt = 0; attempt < 5; attempt++) {
      await page.goto("/editor");
      await page.getByRole("button", { name: "Test sign-in" }).click();
      await expect(page.getByLabel("Store name")).not.toHaveValue("");
      while ((await page.getByLabel(/Emergency number \d+ name/).count()) > original) {
        await page.getByRole("button", { name: /Remove emergency number/ }).last().click();
      }
      for (let i = 0; i < extra; i++) {
        await page.getByRole("button", { name: "Add emergency number" }).click();
        const n = await page.getByLabel(/Emergency number \d+ name/).count();
        await page.getByLabel(`Emergency number ${n} name`).fill(`E2E Line ${i + 1}`);
        await page.getByLabel(`Emergency number ${n} phone`).fill(`1-800-555-01${90 + i}`);
      }
      await page.getByRole("button", { name: "Update settings" }).click();
      await expect(page.getByRole("status")).not.toBeEmpty();
      if ((await page.getByRole("status").textContent())?.includes("Settings saved")) return;
    }
    throw new Error("Could not save settings after retries");
  };
  try {
    await save(2);
    await page.goto("/");
    const box = page.getByTestId("emergency-numbers");
    await expect(box.getByText("Emergency:")).toBeVisible();
    await expect(box).not.toContainText("·");
    const items = box.getByRole("listitem");
    expect(await items.count()).toBe(original + 2);
    const tops: number[] = [];
    for (const i of [original, original + 1]) {
      const item = items.nth(i);
      const phone = item.locator("span");
      const pb = (await phone.boundingBox())!;
      const lineHeight = await phone.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
      expect(pb.height).toBeLessThanOrEqual(lineHeight + 1);
      tops.push((await item.boundingBox())!.y);
    }
    expect(tops[1]).toBeGreaterThan(tops[0]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    // Also at 360px.
    await page.setViewportSize({ width: 360, height: 800 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  } finally {
    await save(0);
  }
});

test("AC-3: the editor pictogram choices show the official symbols", async ({ page }) => {
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByLabel(/PDF file/).setInputFiles(SAMPLE_PDF);
  await expect(page.getByLabel("Product name")).toHaveValue("Sample Bleach Sanitizer");
  const group = page.getByRole("group", { name: "Pictograms" });
  await expect(group.getByRole("checkbox")).toHaveCount(9);
  await expect(group.locator('img[src="/pictograms/ghs05.svg"]')).toBeVisible();
  await expect(group.getByLabel("Corrosive")).toBeChecked();
});
