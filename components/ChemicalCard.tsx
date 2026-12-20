import Link from "next/link";
import type { Chemical } from "@/lib/types";
import { wedgeFor } from "@/lib/theme";
import { Pictogram } from "./Pictogram";
import { SignalBadge } from "./SignalBadge";

export function ChemicalCard({ c }: { c: Chemical }) {
  const w = wedgeFor(c.category);
  return (
    <li data-testid="chemical-card" style={{ borderLeftColor: w.color }} className="t-lift card-glow overflow-hidden border-l-[12px] bg-white text-[#0B1B3A] shadow-[0_6px_18px_rgba(0,0,0,0.35)]">
      <div aria-hidden="true" data-testid="card-band" style={{ backgroundColor: w.color, color: w.text }} className="px-4 py-1.5 text-sm font-black uppercase tracking-wide">{c.category}</div>
      <article className="flex h-full flex-col gap-3 p-4">
        <h3 className="text-xl font-black uppercase leading-tight">
          <Link href={`/chemicals/${c.id}`} className="inline-flex min-h-11 items-center underline decoration-4 underline-offset-4 hover:bg-[#FFD500]">
            {c.name}
          </Link>
        </h3>
        <p className="text-base">{c.manufacturer}</p>
        <p className="text-base font-bold"><span style={{ backgroundColor: w.color, color: w.text }} className="inline-block rounded px-2 py-0.5 text-sm">{c.category}</span>{" · "}{c.location}</p>
        <div><SignalBadge word={c.signalWord} /></div>
        <ul className="flex flex-wrap gap-2" aria-label="GHS pictograms">
          {c.pictograms.length === 0 && <li className="text-sm">No GHS pictograms</li>}
          {c.pictograms.map((p) => (
            <li key={p}><Pictogram code={p} size={44} /></li>
          ))}
        </ul>
      </article>
    </li>
  );
}
