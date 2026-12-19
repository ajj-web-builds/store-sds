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
  const name = `E2E Cleaner ${info.project.name} ${Date.now()}`;
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByLabel(/PDF file/).setInputFiles(SAMPLE_PDF);

  // AC-19: suggestions are shown in an editable form before saving.
  const nameInput = page.getByLabel("Product name");
  await expect(nameInput).toHaveValue("Sample Bleach Sanitizer");
  await expect(page.getByLabel("Manufacturer")).toHaveValue(/Example Chemical Supply/);
  await expect(page.getByLabel("Emergency phone")).toHaveValue("1-800-555-0100");
  await nameInput.fill(name);
  await page.getByRole("button", { name: "Save" }).click();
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

  // Clean up: archive the temporary chemical so it does not leak into other specs.
  await page.goto("/editor");
  await page.getByRole("button", { name: "Test sign-in" }).click();
  await page.getByRole("listitem").filter({ hasText: name }).getByRole("button", { name: /Archive/ }).click();
  await expect(page.getByRole("status")).toContainText("archived");
});
