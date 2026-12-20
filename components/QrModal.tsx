"use client";

import Link from "next/link";
import { useRef } from "react";

/** AC-26: QR Code button that opens an accessible modal (native dialog: focus trap and Esc come built in). */
export function QrModal({ svg, url }: { svg: string; url: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="inline-flex min-h-11 items-center px-3 font-black uppercase underline-offset-4 hover:underline"
      >
        QR Code
      </button>
      <dialog ref={ref} aria-labelledby="qr-title" className="m-auto w-[min(92vw,26rem)] border-4 border-[#FFD500] bg-white p-4 text-[#0B1B3A] backdrop:bg-[#0B1B3A]/80">
        <h2 id="qr-title" className="mb-3 text-2xl font-black uppercase">Scan to open the binder</h2>
        <div role="img" aria-label={`QR code that opens ${url}`} className="mx-auto w-full max-w-72 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
        <p className="mt-3 break-all text-center font-bold">{url}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <Link href="/qr" onClick={() => ref.current?.close()} className="inline-flex min-h-11 items-center border-4 border-[#0B1B3A] bg-[#FFD500] px-4 font-black uppercase">
            Printable poster
          </Link>
          <button type="button" onClick={() => ref.current?.close()} className="min-h-11 border-4 border-[#0B1B3A] bg-white px-4 font-black uppercase hover:bg-[#FFD500]">
            Close
          </button>
        </div>
      </dialog>
    </>
  );
}
