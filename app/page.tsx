import { ChemicalSearch } from "@/components/ChemicalSearch";
import { getCatalog } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function Home() {
  const catalog = await getCatalog();
  const chemicals = catalog.chemicals.filter((c) => c.status === "active");
  const { siteName, emergencyNumbers } = catalog.settings;
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">Store SDS Manager</h1>
        <p data-testid="site-name" className="mt-2 text-xl font-black uppercase">{siteName}</p>
        {emergencyNumbers.length > 0 && (
          <p data-testid="emergency-numbers" className="font-bold">
            Emergency: {emergencyNumbers.map((n) => `${n.label} ${n.phone}`).join(" · ")}
          </p>
        )}
      </div>
      <ChemicalSearch chemicals={chemicals} />
    </div>
  );
}
