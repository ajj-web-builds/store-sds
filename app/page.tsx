import { ChemicalSearch } from "@/components/ChemicalSearch";
import { getActiveChemicals } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function Home() {
  const chemicals = await getActiveChemicals();
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-4xl font-black uppercase leading-none tracking-tight sm:text-5xl">Store SDS Manager</h1>
      <ChemicalSearch chemicals={chemicals} />
    </div>
  );
}
