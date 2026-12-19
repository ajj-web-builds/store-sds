import Link from "next/link";
import type { Chemical } from "@/lib/types";
import { Pictogram } from "./Pictogram";
import { SignalBadge } from "./SignalBadge";

export function ChemicalCard({ c }: { c: Chemical }) {
  return (
    <li className="border-4 border-black bg-white shadow-[6px_6px_0_#000]">
      <article className="flex h-full flex-col gap-3 p-4">
        <h3 className="text-xl font-black uppercase leading-tight">
          <Link href={`/chemicals/${c.id}`} className="inline-flex min-h-11 items-center underline decoration-4 underline-offset-4 hover:bg-[#FFD500]">
            {c.name}
          </Link>
        </h3>
        <p className="text-base">{c.manufacturer}</p>
        <p className="text-base font-bold">{c.category} · {c.location}</p>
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
