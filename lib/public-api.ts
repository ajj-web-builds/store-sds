import { readJson } from "@/lib/editor-api";

/** Trimmed search text of 2 to 100 characters, or null. */
export async function readQuery(request: Request): Promise<string | null> {
  const body = await readJson(request);
  const query = typeof body?.query === "string" ? body.query.replace(/\s+/g, " ").trim() : "";
  return query.length >= 2 && query.length <= 100 ? query : null;
}
