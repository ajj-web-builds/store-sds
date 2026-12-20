import { describe, expect, it } from "vitest";
import { GET } from "@/app/api/chemicals/[id]/pdf/route";
import { safeFileName } from "@/lib/filename";

const call = (id: string, q = "") => GET(new Request(`http://x/api/chemicals/${id}/pdf${q}`), { params: Promise.resolve({ id }) });

describe("single SDS route", () => {
  it("AC-5: serves the PDF inline with a safe file name", async () => {
    const res = await call("sample-glass-cleaner");
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("content-disposition")).toBe('inline; filename="Sample-Glass-Cleaner.pdf"');
    expect(new TextDecoder().decode((await res.arrayBuffer()).slice(0, 5))).toBe("%PDF-");
  });
  it("AC-5: 404 for unknown ids and path tricks", async () => {
    expect((await call("nope")).status).toBe(404);
    expect((await call("../catalog")).status).toBe(404);
  });
  it("AC-5: file names never contain unsafe characters", () => {
    expect(safeFileName('a"b/../c\r\n')).toBe("ab.c.pdf");
  });
});
