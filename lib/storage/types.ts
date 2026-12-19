import type { Catalog } from "@/lib/types";

/** Read path for Phase 1. Write methods arrive in Phase 2 (AC-21). */
export interface StorageAdapter {
  readonly kind: "blob" | "local" | "samples";
  /** Returns the parsed catalog, or null if missing or corrupt. */
  getCatalog(): Promise<Catalog | null>;
  /** Returns PDF bytes for a stored key, or null if missing. */
  getPdf(pdfKey: string): Promise<Uint8Array | null>;
  /** Phase 2 stubs: always reject for now. */
  saveCatalog(catalog: Catalog, expectedVersion: number): Promise<never>;
  putPdf(pdfKey: string, bytes: Uint8Array): Promise<never>;
}

export const NOT_IMPLEMENTED = "Writing to storage is not available yet (Phase 2).";
