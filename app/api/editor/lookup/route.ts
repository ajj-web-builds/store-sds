import { json, withEditor } from "@/lib/auth";
import { badBody, readJson } from "@/lib/editor-api";
import { lookupSds } from "@/lib/lookup";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** AC-23: editor-only web search for SDS candidates. Body: { query }. */
export const POST = withEditor(async (request) => {
  const body = await readJson(request);
  const query = typeof body?.query === "string" ? body.query.replace(/\s+/g, " ").trim() : "";
  if (!body) return badBody();
  if (query.length < 2 || query.length > 100) return json({ error: "Type the product name to search for (2 to 100 characters)." }, 400);
  return json(await lookupSds(query));
});
