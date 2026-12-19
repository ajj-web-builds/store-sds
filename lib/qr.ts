import QRCode from "qrcode";

/** AC-26: QR code as inline SVG, generated locally. No third-party QR service. */
export async function qrSvg(url: string): Promise<string> {
  return QRCode.toString(url, { type: "svg", margin: 2, errorCorrectionLevel: "M" });
}

/** Public store origin from the request headers. Only a plain host name is trusted. */
export function originFromHeaders(h: { get(name: string): string | null }): string {
  const rawHost = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim();
  const host = /^[a-z0-9.-]+(:\d{1,5})?$/i.test(rawHost) ? rawHost : "localhost:3000";
  const rawProto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  const proto = rawProto === "http" || rawProto === "https" ? rawProto : /^(localhost|127\.0\.0\.1)(:|$)/.test(host) ? "http" : "https";
  return `${proto}://${host}`;
}
