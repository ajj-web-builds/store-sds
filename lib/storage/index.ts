import path from "node:path";
import { blobAdapter } from "./blob";
import { fileAdapter } from "./files";
import type { StorageAdapter } from "./types";
import type { Catalog, Chemical } from "@/lib/types";

export type { StorageAdapter } from "./types";
export { StorageError } from "./types";

const samplesDir = () => path.join(process.cwd(), "data", "samples");
const localDir = () => process.env.SDS_DATA_DIR || path.join(process.cwd(), ".data");

export function samplesAdapter(): StorageAdapter {
  return fileAdapter("samples", samplesDir(), path.join(samplesDir(), "pdfs"));
}

/** Blob when the token is set, else .data/ if present, else bundled samples (ADR-0004). */
export function selectAdapter(env: Record<string, string | undefined> = process.env): StorageAdapter {
  if (env.BLOB_READ_WRITE_TOKEN) return blobAdapter();
  return fileAdapter("local", localDir(), path.join(localDir(), "pdfs"), env);
}

/** Catalog with graceful fallback to samples. Never throws. */
export async function getCatalog(adapter: StorageAdapter = selectAdapter()): Promise<Catalog> {
  const fromPrimary = await adapter.getCatalog().catch(() => null);
  if (fromPrimary) return fromPrimary;
  if (adapter.kind !== "samples") {
    if (adapter.kind === "blob") console.warn("[storage] catalog missing or unreadable in Blob; using bundled samples");
  }
  const samples = await samplesAdapter().getCatalog();
  if (!samples) {
    console.warn("[storage] bundled samples unreadable; serving an empty catalog");
    return { version: 0, settings: { siteName: "Store", emergencyNumbers: [] }, chemicals: [], changeLog: [] };
  }
  return samples;
}

export async function getActiveChemicals(adapter?: StorageAdapter): Promise<Chemical[]> {
  return (await getCatalog(adapter)).chemicals.filter((c) => c.status === "active");
}

export async function getChemical(id: string, adapter?: StorageAdapter): Promise<Chemical | null> {
  return (await getActiveChemicals(adapter)).find((c) => c.id === id) ?? null;
}

/** PDF bytes for a chemical: primary store first, bundled sample as fallback for sample chemicals. */
export async function getPdf(c: Chemical, adapter: StorageAdapter = selectAdapter()): Promise<Uint8Array | null> {
  const bytes = await adapter.getPdf(c.pdfKey).catch(() => null);
  if (bytes) return bytes;
  return c.source === "sample" ? samplesAdapter().getPdf(c.pdfKey) : null;
}
