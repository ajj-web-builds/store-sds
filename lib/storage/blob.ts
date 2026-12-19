import { get } from "@vercel/blob";
import { parseCatalog } from "./catalog";
import { safeKey } from "./files";
import { NOT_IMPLEMENTED, type StorageAdapter } from "./types";

async function readBlob(pathname: string): Promise<Uint8Array | null> {
  const res = await get(pathname, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) return null;
  return new Uint8Array(await new Response(res.stream).arrayBuffer());
}

/** Vercel Blob (private store), selected when BLOB_READ_WRITE_TOKEN is set (ADR-0004). */
export function blobAdapter(): StorageAdapter {
  return {
    kind: "blob",
    async getCatalog() {
      try {
        const bytes = await readBlob("catalog.json");
        return bytes ? parseCatalog(JSON.parse(new TextDecoder().decode(bytes))) : null;
      } catch {
        return null;
      }
    },
    async getPdf(key) {
      const safe = safeKey(key);
      if (!safe) return null;
      try {
        return await readBlob(`pdfs/${safe}`);
      } catch {
        return null;
      }
    },
    saveCatalog: () => Promise.reject(new Error(NOT_IMPLEMENTED)),
    putPdf: () => Promise.reject(new Error(NOT_IMPLEMENTED)),
  };
}
