"use client";

import { useMemo, useState } from "react";
import type { Chemical } from "@/lib/types";
import { categoriesOf, searchChemicals } from "@/lib/search";
import { wedgeFor } from "@/lib/theme";
import { ChemicalCard } from "./ChemicalCard";

export function ChemicalSearch({ chemicals }: { chemicals: Chemical[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => categoriesOf(chemicals), [chemicals]);
  const results = useMemo(() => searchChemicals(chemicals, query, category), [chemicals, query, category]);
  const chip = (active: boolean) =>
    `t-lift min-h-11 rounded-lg border-4 px-4 text-base font-black uppercase ${active ? "border-white" : "border-transparent"}`;

  return (
    <div className="flex flex-col gap-5">
      <div role="search" className="flex flex-col gap-2">
        <label htmlFor="q" className="text-lg font-black uppercase">Find a chemical</label>
        <input
          id="q"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Name, brand, category or location"
          autoComplete="off"
          className="min-h-16 w-full rounded-xl border-4 border-[#FFD500] bg-white px-4 text-xl text-black placeholder:text-neutral-700"
        />
      </div>
      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={category === null} style={{ backgroundColor: "#FFD500", color: "#0B1B3A" }} className={chip(category === null)} onClick={() => setCategory(null)}>All</button>
        {categories.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} style={{ backgroundColor: wedgeFor(c).color, color: wedgeFor(c).text }} className={chip(category === c)} onClick={() => setCategory(c)}>{c}</button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="text-base font-bold">
        {results.length === 0 ? "" : `${results.length} of ${chemicals.length} chemicals`}
      </p>
      {results.length === 0 ? (
        <p className="border-4 border-white bg-[#FFD500] p-4 text-lg font-bold text-[#0B1B3A]" data-testid="no-results">
          No chemicals match your search. Try a shorter word or clear the category filter.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Chemicals">
          {results.map((c) => <ChemicalCard key={c.id} c={c} />)}
        </ul>
      )}
    </div>
  );
}
