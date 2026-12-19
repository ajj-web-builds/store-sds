"use client";

export function PrintPageButton({ label }: { label: string }) {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex min-h-14 items-center justify-center border-4 border-black bg-[#FFD500] px-6 text-lg font-black uppercase hover:bg-black hover:text-[#FFD500] print:hidden"
    >
      {label}
    </button>
  );
}
