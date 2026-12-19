import { safeFileName } from "./filename";

export function pdfResponse(bytes: Uint8Array, name: string, disposition: "inline" | "attachment" = "inline"): Response {
  return new Response(new Blob([bytes as BlobPart], { type: "application/pdf" }), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${safeFileName(name)}"`,
      "Content-Length": String(bytes.byteLength),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
