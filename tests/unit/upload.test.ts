import { describe, expect, it } from "vitest";
import { MAX_PDF_BYTES, checkPdf, newPdfKey, slugify } from "@/lib/upload";
import { safeKey } from "@/lib/storage/files";

const bytes = (s: string, pad = 0) => {
  const b = new Uint8Array(Math.max(s.length, pad));
  b.set(new TextEncoder().encode(s));
  return b;
};

describe("upload validation", () => {
  it("AC-18: accepts a file that starts with %PDF-", () => {
    expect(checkPdf(bytes("%PDF-1.7\n..."))).toEqual({ ok: true });
  });

  it("AC-18: rejects non-PDF files with a plain-English message", () => {
    const r = checkPdf(bytes("<html>not a pdf</html>"));
    expect(r).toMatchObject({ ok: false, status: 400 });
    expect(!r.ok && r.error).toMatch(/not a PDF/);
  });

  it("AC-18: rejects a renamed file whose first bytes are not the PDF magic", () => {
    expect(checkPdf(bytes(" %PDF-1.4"))).toMatchObject({ ok: false });
  });

  it("AC-18: rejects empty files and files over 4 MB", () => {
    expect(checkPdf(new Uint8Array(0))).toMatchObject({ ok: false, status: 400 });
    const big = checkPdf(bytes("%PDF-1.4", MAX_PDF_BYTES + 1));
    expect(big).toMatchObject({ ok: false, status: 413 });
    expect(!big.ok && big.error).toMatch(/4 MB/);
    expect(checkPdf(bytes("%PDF-1.4", MAX_PDF_BYTES))).toEqual({ ok: true });
  });

  it("AC-18: storage keys are server-made and safe", () => {
    const key = newPdfKey("../../Weird Name!!.pdf");
    expect(safeKey(key)).toBe(key);
    expect(slugify("../x")).toBe("x");
    expect(safeKey(newPdfKey(""))).not.toBeNull();
  });
});
