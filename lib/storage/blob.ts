import { get, put } from "@vercel/blob";
import { parseCatalog } from "./catalog";
import { safeKey } from "./files";
import { CONFLICT_MESSAGE, StorageError, type StorageAdapter } from "./types";

async function readBlob(pathname: string): Promise<Uint8Array | null> {
  const res = await get(pathname, { access: "private", useCache: false });
  if (!res || res.statusCode !== 200) return null;
  return new Uint8Array(await new Response(res.stream).arrayBuffer());
}

async function writeBlob(pathname: string, body: Uint8Array | string, contentType: string) {
  try {
    await put(pathname, typeof body === "string" ? body : Buffer.from(body), {
      access: "private",
      allowOverwrite: true,
      addRandomSuffix: false,
      contentType,
    });
  } catch {
    throw new StorageError("unavailable", "Saving to storage failed. Nothing was saved. Please try again.");
  }
}

/** Vercel Blob (private store), selected when BLOB_READ_WRITE_TOKEN is set (ADR-0004). */
export function blobAdapter(): StorageAdapter {
  const readCatalog = async () => {
    const bytes = await readBlob("catalog.json");
    return bytes ? parseCatalog(JSON.parse(new TextDecoder().decode(bytes))) : null;
  };
  return {
    kind: "blob",
    async getCatalog() {
      try {
        return await readCatalog();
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
    async saveCatalog(catalog, expectedVersion) {
      let current;
      try {
        current = await readCatalog();
      } catch {
        // Unreadable store: refuse to write rather than risk overwriting good data.
        throw new StorageError("unavailable", "Could not read the saved list to check for other edits. Nothing was saved.");
      }
      if (current && current.version !== expectedVersion) throw new StorageError("conflict", CONFLICT_MESSAGE);
      const saved = { ...catalog, version: expectedVersion + 1 };
      await writeBlob("catalog.json", JSON.stringify(saved, null, 2) + "\n", "application/json");
      return saved;
    },
    async putPdf(key, bytes) {
      const safe = safeKey(key);
      if (!safe) throw new StorageError("unavailable", "That file name is not allowed.");
      await writeBlob(`pdfs/${safe}`, bytes, "application/pdf");
    },
  };
}
