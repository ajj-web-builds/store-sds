import { headers } from "next/headers";
import Link from "next/link";
import { QrModal } from "./QrModal";
import { originFromHeaders, qrSvg } from "@/lib/qr";

export async function SiteHeader() {
  const link = "inline-flex min-h-11 items-center px-3 font-black uppercase underline-offset-4 hover:underline";
  const url = originFromHeaders(await headers());
  const svg = await qrSvg(url);
  return (
    <header className="border-b-8 border-[#FFD500] bg-black text-white print:hidden">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-2">
        <Link href="/" className="inline-flex min-h-11 items-center text-xl font-black uppercase tracking-tight text-[#FFD500]">
          Store SDS
        </Link>
        <nav aria-label="Main" className="flex flex-wrap gap-1">
          <Link href="/" className={link}>Search</Link>
          <Link href="/binder" className={link}>Binder</Link>
          <QrModal svg={svg} url={url} />
        </nav>
      </div>
    </header>
  );
}
