import type { SignalWord } from "@/lib/types";

export function SignalBadge({ word }: { word: SignalWord }) {
  if (word === "DANGER")
    return <span className="inline-flex min-h-8 items-center border-4 border-black bg-red-700 px-3 text-sm font-black tracking-wider text-white">⚠ DANGER</span>;
  if (word === "WARNING")
    return <span className="inline-flex min-h-8 items-center border-4 border-black bg-[#FFD500] px-3 text-sm font-black tracking-wider text-black">⚠ WARNING</span>;
  return <span className="inline-flex min-h-8 items-center border-4 border-black bg-white px-3 text-sm font-black tracking-wider text-black">NO SIGNAL WORD</span>;
}
