import type { Metadata } from "next";
import Link from "next/link";
import { PrintPdfButton } from "@/components/PrintPdfButton";
import { Pictogram } from "@/components/Pictogram";
import { RatingsBlock } from "@/components/RatingsBlock";
import { SignalBadge } from "@/components/SignalBadge";
import { wedgeFor } from "@/lib/theme";
import { getCatalog, getChemical } from "@/lib/storage";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const c = await getChemical((await params).id);
  return { title: c ? `${c.name} · Store SDS` : "Chemical not found · Store SDS" };
}

export default async function ChemicalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [c, catalog] = await Promise.all([getChemical(id), getCatalog()]);
  const { siteName, emergencyNumbers } = catalog.settings;
  if (!c) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className="text-4xl font-black uppercase">Chemical not found</h1>
        <p className="text-lg">We could not find that chemical. It may have been archived, or the link may be old.</p>
        <Link href="/" className="inline-flex min-h-14 w-fit items-center border-4 border-white bg-[#FFD500] px-6 text-lg font-black uppercase text-[#0B1B3A]">Search all chemicals</Link>
      </div>
    );
  }
  const pdf = `/api/chemicals/${c.id}/pdf`;
  const rows: [string, string][] = [
    ["Manufacturer", c.manufacturer],
    ["Revision date", c.revisionDate],
    ["Category", c.category],
    ["Location", c.location],
    ["Emergency phone", c.emergencyPhone],
    ["PPE", c.ppe],
  ];
  const w = wedgeFor(c.category);
  return (
    <div className="flex flex-col gap-6">
      <div className="no-print sticky top-0 z-20 -mx-4 border-b-2 border-[#5b78b0] bg-[#0B1B3A]/95 px-4 py-1 backdrop-blur">
        <Link href="/" className="t-lift inline-flex min-h-11 w-fit items-center rounded-full border-4 border-white bg-[#FFD500] px-5 font-black uppercase text-[#0B1B3A] hover:bg-white">← All chemicals</Link>
      </div>
      <div>
        <h1 className="text-4xl font-black uppercase leading-none tracking-tight">{c.name}</h1>
        <div data-testid="title-bar" style={{ backgroundColor: w.color, color: w.text }} className="mt-3 inline-block rounded-r-full px-4 py-1 text-sm font-black uppercase tracking-wide">{c.category}</div>
        <div data-testid="title-rule" style={{ backgroundColor: w.color }} className="mt-1 h-3 w-full rounded-full" aria-hidden="true" />
      </div>
      <div className="no-print flex flex-col gap-3 sm:flex-row">
        <a href={pdf} target="_blank" rel="noopener" className="inline-flex min-h-14 items-center justify-center border-4 border-white bg-[#FFD500] px-6 text-lg font-black uppercase text-[#0B1B3A] hover:bg-white">Open PDF</a>
        <PrintPdfButton src={pdf} label="Print" />
        <a href={`${pdf}?download=1`} className="inline-flex min-h-14 items-center justify-center px-4 text-lg font-black underline underline-offset-4">Download PDF</a>
      </div>
      <section aria-labelledby="summary" style={{ borderLeftColor: w.color }} className="overflow-hidden border-l-[12px] bg-white text-[#0B1B3A] shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
        <div aria-hidden="true" style={{ backgroundColor: w.color }} className="h-4" />
        <div className="p-4">
        <h2 id="summary" className="mb-3 text-2xl font-black uppercase">Summary</h2>
        <div className="mb-4 flex flex-wrap items-center gap-3"><SignalBadge word={c.signalWord} /></div>
        <ul className="mb-4 flex flex-wrap gap-4" aria-label="GHS pictograms">
          {c.pictograms.length === 0 && <li>No GHS pictograms</li>}
          {c.pictograms.map((p) => <li key={p}><Pictogram code={p} showLabel size={56} /></li>)}
        </ul>
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[12rem_1fr]">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="font-black uppercase">{k}</dt>
              <dd className="mb-2 sm:mb-0">{k === "Emergency phone" && v ? <a className="inline-flex min-h-11 items-center font-bold underline" href={`tel:${v.replace(/[^0-9+]/g, "")}`}>{v}</a> : v || "Not listed"}</dd>
            </div>
          ))}
        </dl>
        <RatingsBlock ratings={c.ratings} />
        <h3 className="mt-4 text-xl font-black uppercase">Hazard statements</h3>
        <ul className="list-disc pl-6">{c.hazardStatements.length ? c.hazardStatements.map((h) => <li key={h}>{h}</li>) : <li>None listed</li>}</ul>
        <h3 className="mt-4 text-xl font-black uppercase">First aid</h3>
        <p>{c.firstAid || "Not listed"}</p>
        <h3 className="mt-4 text-xl font-black uppercase">Emergency numbers · {siteName}</h3>
        <ul data-testid="emergency-numbers">
          {emergencyNumbers.length ? emergencyNumbers.map((n) => <li key={`${n.label}-${n.phone}`}>{n.label}: <span className="whitespace-nowrap">{n.phone}</span></li>) : <li>None listed</li>}
        </ul>
        </div>
      </section>
      <section aria-labelledby="preview" className="no-print hidden lg:block">
        <h2 id="preview" className="mb-2 text-2xl font-black uppercase">PDF preview</h2>
        <iframe title={`SDS PDF for ${c.name}`} src={pdf} className="h-[80vh] w-full border-4 border-[#5b78b0] bg-white" />
      </section>
    </div>
  );
}
