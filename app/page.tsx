import { HeroArt } from "@/components/HeroArt";
import { ChemicalSearch } from "@/components/ChemicalSearch";
import { getCatalog } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function Home() {
  const catalog = await getCatalog();
  const chemicals = catalog.chemicals.filter((c) => c.status === "active");
  const { siteName, emergencyNumbers } = catalog.settings;
  return (
    <div className="flex flex-col gap-6">
      <div className="hero-glow -mx-4 flex items-center gap-4 px-4 py-2">
        <HeroArt />
        <div>
          <h1 className="text-3xl font-black uppercase leading-none tracking-tight sm:text-5xl">Store SDS Manager</h1>
          <p data-testid="site-name" className="mt-2 text-lg font-black uppercase sm:text-xl">{siteName}</p>
          {emergencyNumbers.length > 0 && (
            <div data-testid="emergency-numbers" className="font-bold">
              <p>Emergency:</p>
              <ul>
                {emergencyNumbers.map((n) => (
                  <li key={`${n.label}-${n.phone}`}>
                    {n.label} <span className="whitespace-nowrap">{n.phone}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      <ChemicalSearch chemicals={chemicals} />
    </div>
  );
}
