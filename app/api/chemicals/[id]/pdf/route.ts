import { pdfResponse } from "@/lib/pdf-response";
import { getChemical, getPdf } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const notFound = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const chemical = await getChemical(id);
  if (!chemical) return notFound();
  const bytes = await getPdf(chemical);
  if (!bytes) return notFound();
  const download = new URL(request.url).searchParams.get("download") === "1";
  return pdfResponse(bytes, chemical.name, download ? "attachment" : "inline");
}
