"use client";

import { useMemo, useState } from "react";
import type { Chemical } from "@/lib/types";
import { categoriesOf, searchChemicals } from "@/lib/search";
import { ChemicalCard } from "./ChemicalCard";

export function ChemicalSearch({ chemicals }: { chemicals: Chemical[] }) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => categoriesOf(chemicals), [chemicals]);
  const results = useMemo(() => searchChemicals(chemicals, query, category), [chemicals, query, category]);
  const chip = (active: boolean) =>
    `min-h-11 border-4 border-black px-4 text-base font-black uppercase ${active ? "bg-black text-[#FFD500]" : "bg-white text-black hover:bg-[#FFD500]"}`;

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
          className="min-h-16 w-full border-4 border-black bg-white px-4 text-xl text-black placeholder:text-neutral-600"
        />
      </div>
      <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={category === null} className={chip(category === null)} onClick={() => setCategory(null)}>All</button>
        {categories.map((c) => (
          <button key={c} type="button" aria-pressed={category === c} className={chip(category === c)} onClick={() => setCategory(c)}>{c}</button>
        ))}
      </div>
      <p role="status" aria-live="polite" className="text-base font-bold">
        {results.length === 0 ? "" : `${results.length} of ${chemicals.length} chemicals`}
      </p>
      {results.length === 0 ? (
        <p className="border-4 border-black bg-[#FFD500] p-4 text-lg font-bold" data-testid="no-results">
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
