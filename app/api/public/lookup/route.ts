import { json } from "@/lib/auth";
import { readQuery } from "@/lib/public-api";
import { lookupSds } from "@/lib/lookup";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

/** AC-4: anyone can search the web for SDS candidates. Body: { query }. Read-only; nothing is stored. */
export async function POST(request: Request): Promise<Response> {
  const query = await readQuery(request);
  if (query === null) return json({ error: "Type the product name to search for (2 to 100 characters)." }, 400);
  return json(await lookupSds(query));
}
