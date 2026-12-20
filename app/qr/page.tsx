import { WEDGES } from "@/lib/theme";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { PrintPageButton } from "@/components/PrintPageButton";
import { originFromHeaders, qrSvg } from "@/lib/qr";
import { getCatalog } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "QR poster · Store SDS" };

/** AC-26 and AC-27: printable safety poster with a locally generated QR code, the site name and emergency numbers. */
export default async function QrPoster() {
  const url = originFromHeaders(await headers());
  const [svg, catalog] = await Promise.all([qrSvg(url), getCatalog()]);
  const { siteName, emergencyNumbers } = catalog.settings;
  return (
    <div className="flex flex-col items-center gap-6 text-center">
      <div className="w-full overflow-hidden bg-[#FFD500] text-[#0B1B3A]">
        <div className="caution-stripe h-5" aria-hidden="true" />
        <div className="p-4">
        <p className="text-xl font-black uppercase tracking-widest">Safety Data Sheets</p>
        <h1 data-testid="poster-site-name" className="text-4xl font-black uppercase leading-none tracking-tight sm:text-6xl">{siteName}</h1>
        </div>
        <div className="caution-stripe h-5" aria-hidden="true" />
      </div>
      <p className="text-2xl font-black uppercase sm:text-4xl">Scan to find any chemical&apos;s SDS</p>
      <div role="img" aria-label={`QR code that opens ${url}`} className="w-full max-w-md border-8 border-[#FFD500] bg-white p-2 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
      <p className="break-all text-xl font-bold">{url}</p>
      <section aria-labelledby="how" style={{ borderLeftColor: WEDGES[0].color }} className="w-full border-l-[12px] bg-white p-4 text-left text-[#0B1B3A]">
        <h2 id="how" className="mb-2 text-2xl font-black uppercase">Crew and inspectors</h2>
        <ol className="list-decimal space-y-1 pl-6 text-lg">
          <li>Point your phone camera at the code.</li>
          <li>Tap the link, then search for the chemical by name.</li>
          <li>Open, print or download its Safety Data Sheet. No login needed.</li>
        </ol>
      </section>
      {emergencyNumbers.length > 0 && (
        <section aria-labelledby="emerg" style={{ borderLeftColor: WEDGES[5].color }} className="w-full border-l-[12px] bg-white p-4 text-left text-[#0B1B3A]">
          <h2 id="emerg" className="mb-2 text-2xl font-black uppercase">Emergency numbers</h2>
          <ul className="space-y-1 text-lg font-bold">
            {emergencyNumbers.map((n) => <li key={`${n.label}-${n.phone}`}>{n.label}: <span className="whitespace-nowrap">{n.phone}</span></li>)}
          </ul>
        </section>
      )}
      <PrintPageButton label="Print Poster" />
    </div>
  );
}
