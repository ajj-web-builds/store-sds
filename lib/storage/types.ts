import type { Catalog } from "@/lib/types";

export class StorageError extends Error {
  constructor(
    readonly code: "conflict" | "unavailable",
    message: string,
  ) {
    super(message);
  }
}

export interface StorageAdapter {
  readonly kind: "blob" | "local" | "samples";
  /** Returns the parsed catalog, or null if missing or corrupt. */
  getCatalog(): Promise<Catalog | null>;
  /** Returns PDF bytes for a stored key, or null if missing. */
  getPdf(pdfKey: string): Promise<Uint8Array | null>;
  /**
   * Saves the catalog if the stored version still equals `expectedVersion` (AC-21). Returns the saved
   * catalog with `version` bumped by one. Throws StorageError("conflict") when someone else saved first
   * and StorageError("unavailable") when this environment cannot persist writes.
   */
  saveCatalog(catalog: Catalog, expectedVersion: number): Promise<Catalog>;
  /** Stores PDF bytes under a safe key. */
  putPdf(pdfKey: string, bytes: Uint8Array): Promise<void>;
}

export const CONFLICT_MESSAGE =
  "Someone else saved changes at the same time. Reload the page to see their changes, then try again.";
export const UNAVAILABLE_ON_VERCEL =
  "Saving is not set up on this site yet: Vercel Blob storage is missing (BLOB_READ_WRITE_TOKEN). Nothing was saved.";
export const READ_ONLY_MESSAGE = "This storage is read-only. Nothing was saved.";
