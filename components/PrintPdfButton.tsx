"use client";

import { useRef } from "react";

/** Loads the same-origin PDF in a hidden frame and opens the browser print dialog. */
export function PrintPdfButton({ src, label }: { src: string; label: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const print = () => {
    const f = frame.current;
    if (!f) return;
    f.onload = () => {
      f.contentWindow?.focus();
      f.contentWindow?.print();
    };
    f.src = src;
  };
  return (
    <>
      <button type="button" onClick={print} className="inline-flex min-h-14 items-center justify-center t-lift border-4 border-white bg-[#142B55] px-6 text-lg font-black uppercase text-white hover:bg-[#1d3a70]">
        {label}
      </button>
      <iframe ref={frame} title="Print frame" aria-hidden="true" tabIndex={-1} className="hidden" />
    </>
  );
}
