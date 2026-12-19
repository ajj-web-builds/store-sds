import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/editor/pdf/[key]/route";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(path.join(os.tmpdir(), "sds-pdf-route-"));
  await mkdir(path.join(dir, "pdfs"), { recursive: true });
  await writeFile(path.join(dir, "pdfs", "pending.pdf"), "%PDF-1.4\nhello");
  vi.stubEnv("SDS_DATA_DIR", dir);
  vi.stubEnv("SDS_E2E_AUTH", "1");
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("VERCEL_ENV", "");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
});
afterEach(() => vi.unstubAllEnvs());

const call = (key: string, headers: Record<string, string> = {}) =>
  GET(new Request(`http://localhost/api/editor/pdf/${key}`, { headers }), { params: Promise.resolve({ key }) });
const editor = { "x-sds-e2e-editor": "ed@teamhoneybadger.com" };

describe("AC-25: pending PDF preview route", () => {
  it("rejects requests without editor auth", async () => {
    expect((await call("pending.pdf")).status).toBe(401);
  });

  it("rejects unsafe keys", async () => {
    expect((await call("..%2F..%2Fetc%2Fpasswd", editor)).status).toBe(400);
    expect((await call("notes.txt", editor)).status).toBe(400);
  });

  it("returns 404 for a PDF that does not exist", async () => {
    expect((await call("missing.pdf", editor)).status).toBe(404);
  });

  it("serves a pending PDF inline to an editor", async () => {
    const res = await call("pending.pdf", editor);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toMatch(/^inline/);
    expect(new TextDecoder().decode(new Uint8Array(await res.arrayBuffer())).startsWith("%PDF-")).toBe(true);
  });
});
