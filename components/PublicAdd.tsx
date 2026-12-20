"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Candidate = { title: string; site: string; url: string; likelyPdf: boolean };
type Lookup =
  | { status: "ok"; results: Candidate[]; searchUrl: string }
  | { status: "unavailable"; reason: string; searchUrl: string };
type Note = { kind: "ok" | "error"; text: string; href?: string; linkText?: string };

const notice: Record<string, string> = {
  challenge: "Online search is unavailable right now (the search site asked for a human check).",
  error: "Online search is unavailable right now.",
  "no-results": "Online search found nothing for that name.",
};

const btn = "t-lift min-h-11 border-4 border-white bg-white px-4 font-black uppercase text-[#0B1B3A] hover:bg-[#FFD500] disabled:opacity-60";
const primary = "t-lift min-h-11 border-4 border-white bg-[#FFD500] px-5 font-black uppercase text-[#0B1B3A] disabled:opacity-60";

/** Store users can search online, add a found sheet, or upload a PDF. Add-only: no edit or delete here. */
export function PublicAdd({ query }: { query: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const [note, setNote] = useState<Note | null>(null);
  const q = query.replace(/\s+/g, " ").trim();

  const post = async (url: string, init: RequestInit) => {
    setBusy(true);
    setNote(null);
    try {
      const res = await fetch(url, init);
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.");
      return data;
    } catch (e) {
      setNote({ kind: "error", text: (e as Error).message });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const search = async () => {
    setLookup(null);
    const data = await post("/api/public/lookup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q }) });
    if (data) setLookup(data as unknown as Lookup);
  };

  const finish = (data: Record<string, unknown> | null) => {
    if (!data) return;
    const href = `/chemicals/${String(data.id)}`;
    if (data.status === "exists") {
      setNote(
        data.archived
          ? { kind: "ok", text: "That sheet is already in the database, so nothing was added." }
          : { kind: "ok", text: `That sheet is already in the database as ${String(data.name)}. Nothing was added.`, href, linkText: "Open it" },
      );
    } else {
      setNote({ kind: "ok", text: `Added ${String(data.name)} to the database.`, href, linkText: "Open it" });
      router.refresh();
    }
  };

  const addFound = async (url: string) =>
    finish(await post("/api/public/add", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) }));

  const upload = async (file: File) => {
    const fd = new FormData();
    fd.set("file", file);
    finish(await post("/api/public/add", { method: "POST", body: fd }));
  };

  return (
    <section aria-labelledby="not-found" className="flex flex-col gap-4 border-4 border-white p-4" data-testid="public-add">
      <h2 id="not-found" className="text-2xl font-black uppercase">Not on the list?</h2>
      <div className="flex flex-col gap-2">
        <p className="font-bold">Search online for a Safety Data Sheet, then add the one you find.</p>
        <button type="button" className={primary} disabled={busy || q.length < 2} onClick={() => void search()}>
          {q.length < 2 ? "Type a name above to search online" : `Search online for “${q}”`}
        </button>
      </div>
      {lookup?.status === "ok" && (
        <ul aria-label="Online results" className="flex flex-col gap-2">
          {lookup.results.map((r) => (
            <li key={r.url} className="flex flex-col gap-2 border-2 border-white p-3 sm:flex-row sm:items-center sm:justify-between">
              <span className="flex flex-col gap-1 break-words">
                <a
                  href={r.url} target="_blank" rel="noopener noreferrer"
                  className="inline-flex min-h-11 items-center font-black underline"
                >
                  {r.title}<span className="sr-only"> (opens in a new tab)</span>
                </a>
                <span className="block text-sm">{r.site}{r.likelyPdf && <strong className="ml-2 border-2 border-white px-1 uppercase">PDF</strong>}</span>
                {!r.likelyPdf && (
                  <span data-testid="web-page-notice" className="block border-2 border-white bg-[#FFD500] p-2 text-sm font-bold text-[#0B1B3A]">
                    This looks like a web page. It will not be saved to the database unless a PDF is uploaded. Use “Or upload a PDF” below.
                  </span>
                )}
              </span>
              {r.likelyPdf && (
                <button type="button" className={btn} disabled={busy || !r.url.startsWith("https://")} onClick={() => void addFound(r.url)}>
                  Add<span className="sr-only"> {r.title} to the database</span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
      {lookup?.status === "unavailable" && (
        <p className="border-4 border-white bg-[#FFD500] p-3 font-bold text-[#0B1B3A]">
          {notice[lookup.reason] ?? notice.error} You can{" "}
          <a className="inline-flex min-h-11 items-center underline" href={lookup.searchUrl} target="_blank" rel="noopener noreferrer">open a web search</a>{" "}
          in your own browser, save the PDF, and upload it below.
        </p>
      )}
      <div className="flex flex-col gap-2">
        <label htmlFor="public-pdf" className="font-black uppercase">Or upload a PDF (4 MB or smaller)</label>
        <input
          id="public-pdf" type="file" accept="application/pdf,.pdf" disabled={busy}
          className="min-h-11 w-full border-4 border-[#5b78b0] bg-white px-3 text-base text-[#0B1B3A]"
          onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }}
        />
      </div>
      <p role="status" aria-live="polite" className={note ? `border-4 border-white bg-[#FFD500] p-3 font-bold text-[#0B1B3A]` : "sr-only"}>
        {busy ? "Working…" : note?.text}
        {!busy && note?.href && <> <Link href={note.href} className="inline-flex min-h-11 items-center underline">{note.linkText}</Link></>}
      </p>
    </section>
  );
}
