import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { parseCatalog } from "./catalog";
import { CONFLICT_MESSAGE, READ_ONLY_MESSAGE, StorageError, UNAVAILABLE_ON_VERCEL, type StorageAdapter } from "./types";

/** Only plain file names, no path tricks. */
export function safeKey(key: string): string | null {
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,120}\.pdf$/.test(key) ? key : null;
}

type Env = Record<string, string | undefined>;

/** Writes must fail loudly on Vercel (read-only disk) and on the bundled samples. */
function assertWritable(kind: StorageAdapter["kind"], env: Env) {
  if (kind === "samples") throw new StorageError("unavailable", READ_ONLY_MESSAGE);
  if (env.VERCEL || env.VERCEL_ENV) throw new StorageError("unavailable", UNAVAILABLE_ON_VERCEL);
}

// Serializes catalog writes inside one server process so the version check and write are atomic.
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(fn: () => Promise<T>): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.catch(() => undefined);
  return run;
}

export function fileAdapter(
  kind: "local" | "samples",
  dir: string,
  pdfDir: string,
  env: Env = process.env,
): StorageAdapter {
  const catalogPath = path.join(dir, "catalog.json");
  const read = async () => {
    try {
      return parseCatalog(JSON.parse(await readFile(catalogPath, "utf8")));
    } catch {
      return null;
    }
  };
  return {
    kind,
    getCatalog: read,
    async getPdf(key) {
      const safe = safeKey(key);
      if (!safe) return null;
      try {
        return new Uint8Array(await readFile(path.join(pdfDir, safe)));
      } catch {
        return null;
      }
    },
    async saveCatalog(catalog, expectedVersion) {
      assertWritable(kind, env);
      return serialized(async () => {
        const current = await read();
        if (current && current.version !== expectedVersion) throw new StorageError("conflict", CONFLICT_MESSAGE);
        const saved = { ...catalog, version: expectedVersion + 1 };
        await mkdir(dir, { recursive: true });
        const tmp = `${catalogPath}.${process.pid}.tmp`;
        await writeFile(tmp, JSON.stringify(saved, null, 2) + "\n");
        await rename(tmp, catalogPath);
        return saved;
      });
    },
    async putPdf(key, bytes) {
      assertWritable(kind, env);
      const safe = safeKey(key);
      if (!safe) throw new StorageError("unavailable", "That file name is not allowed.");
      await mkdir(pdfDir, { recursive: true });
      await writeFile(path.join(pdfDir, safe), bytes);
    },
  };
}
