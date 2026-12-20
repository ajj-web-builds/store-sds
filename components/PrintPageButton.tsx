"use client";

export function PrintPageButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-14 items-center justify-center border-4 border-white bg-[#FFD500] px-6 text-lg font-black uppercase text-[#0B1B3A] hover:bg-white print:hidden"
    >
      {label}
    </button>
  );
}
