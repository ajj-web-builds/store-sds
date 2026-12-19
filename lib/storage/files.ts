import { readFile } from "node:fs/promises";
import path from "node:path";
import { parseCatalog } from "./catalog";
import { NOT_IMPLEMENTED, type StorageAdapter } from "./types";

/** Only plain file names, no path tricks. */
export function safeKey(key: string): string | null {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.pdf$/.test(key) ? key : null;
}

export function fileAdapter(kind: "local" | "samples", dir: string, pdfDir: string): StorageAdapter {
  return {
    kind,
    async getCatalog() {
      try {
        return parseCatalog(JSON.parse(await readFile(path.join(dir, "catalog.json"), "utf8")));
      } catch {
        return null;
      }
    },
    async getPdf(key) {
      const safe = safeKey(key);
      if (!safe) return null;
      try {
        return new Uint8Array(await readFile(path.join(pdfDir, safe)));
      } catch {
        return null;
      }
    },
    saveCatalog: () => Promise.reject(new Error(NOT_IMPLEMENTED)),
    putPdf: () => Promise.reject(new Error(NOT_IMPLEMENTED)),
  };
}
