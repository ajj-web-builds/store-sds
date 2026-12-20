import type { Metadata } from "next";
import { PrintPdfButton } from "@/components/PrintPdfButton";
import { BinderIcon } from "@/components/BinderIcon";
import { WEDGES } from "@/lib/theme";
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
      <div className="overflow-hidden rounded-lg bg-[#FFD500] text-[#0B1B3A]">
        <div className="caution-stripe h-5" aria-hidden="true" />
        <p className="flex items-center gap-4 p-5 text-2xl font-black" data-testid="binder-count">
          <BinderIcon size={72} />
          <span>{count} active {count === 1 ? "chemical" : "chemicals"} in this binder</span>
        </p>
        <div className="flex h-4" aria-hidden="true" data-testid="binder-wheel-strip">
          {WEDGES.map((w) => <span key={w.n} className="flex-1" style={{ backgroundColor: w.color }} />)}
        </div>
        <div className="caution-stripe h-5" aria-hidden="true" />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <a href="/api/binder?download=1" className="inline-flex min-h-14 items-center justify-center border-4 border-white bg-[#FFD500] px-6 text-lg font-black uppercase text-[#0B1B3A] hover:bg-white">Download binder</a>
        <PrintPdfButton src="/api/binder" label="Print binder" />
      </div>
      <p className="text-base">Building the binder can take a few seconds. No login is needed.</p>
    </div>
  );
}
