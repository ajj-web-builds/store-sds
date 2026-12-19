import type { Metadata } from "next";
import { PrintPdfButton } from "@/components/PrintPdfButton";
import { getCatalog } from "@/lib/storage";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Store SDS binder · Store SDS" };

export default async function BinderPage() {
  const catalog = await getCatalog();
  const count = catalog.chemicals.filter((c) => c.status === "active").length;
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-4xl font-black uppercase leading-none tracking-tight">Store SDS binder</h1>
      <p className="max-w-2xl text-lg">
        One PDF for health and OSHA inspectors: a cover page with emergency numbers, an alphabetized table of
        contents with page numbers, then the full Safety Data Sheet for every active chemical.
      </p>
      <p className="border-4 border-black bg-[#FFD500] p-4 text-2xl font-black" data-testid="binder-count">
        {count} active {count === 1 ? "chemical" : "chemicals"} in this binder
      </p>
      <div className="flex flex-col gap-3 sm:flex-row">
        <a href="/api/binder?download=1" className="inline-flex min-h-14 items-center justify-center border-4 border-black bg-[#FFD500] px-6 text-lg font-black uppercase hover:bg-black hover:text-[#FFD500]">Download binder</a>
        <PrintPdfButton src="/api/binder" label="Print binder" />
      </div>
      <p className="text-base">Building the binder can take a few seconds. No login is needed.</p>
    </div>
  );
}
