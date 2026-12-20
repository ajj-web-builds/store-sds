import { buildBinder } from "@/lib/binder";
import { pdfResponse } from "@/lib/pdf-response";
import { getCatalog, getPdf } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const catalog = await getCatalog();
  const { bytes } = await buildBinder(catalog, (c) => getPdf(c));
  const download = new URL(request.url).searchParams.get("download") === "1";
  return pdfResponse(bytes, `SDS Binder ${catalog.settings.siteName}`, download ? "attachment" : "inline");
}
