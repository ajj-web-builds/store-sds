"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { PICTOGRAMS } from "./Pictogram";
import type { Chemical, SignalWord } from "@/lib/types";

type Form = {
  name: string;
  manufacturer: string;
  revisionDate: string;
  category: string;
  location: string;
  signalWord: SignalWord;
  pictograms: string[];
  hazardStatements: string;
  synonyms: string;
  firstAid: string;
  emergencyPhone: string;
  ppe: string;
};
type Draft = { id: string | null; pdfKey: string; pdfSha256: string; sourceUrl: string | null; form: Form };
type Candidate = { title: string; site: string; url: string; likelyPdf: boolean };
type LookupState =
  | { status: "ok"; results: Candidate[]; searchUrl: string }
  | { status: "unavailable"; reason: string; searchUrl: string };

const lookupNotice: Record<string, string> = {
  challenge: "Web search is unavailable right now (the search site asked for a human check).",
  error: "Web search is unavailable right now.",
  "no-results": "Web search found nothing for that name.",
};

const emptyForm: Form = {
  name: "", manufacturer: "", revisionDate: "", category: "", location: "", signalWord: null, pictograms: [],
  hazardStatements: "", synonyms: "", firstAid: "", emergencyPhone: "", ppe: "",
};
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const toForm = (c: Chemical): Form => ({
  ...c, hazardStatements: c.hazardStatements.join("\n"), synonyms: c.synonyms.join(", "),
});
const toFields = (f: Form) => ({ ...f, hazardStatements: lines(f.hazardStatements), synonyms: f.synonyms.split(",").map((x) => x.trim()).filter(Boolean) });

type GoogleId = {
  initialize(o: { client_id: string; hd?: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: { theme: string; size: string; text: string }): void;
};

const btn = "min-h-11 border-4 border-black px-4 font-black uppercase bg-white hover:bg-[#FFD500]";
const primary = "min-h-11 border-4 border-black bg-black px-5 font-black uppercase text-[#FFD500]";
const input = "min-h-11 w-full border-4 border-black bg-white px-3 text-base";

export function EditorApp({ clientId, testAuth }: { clientId: string; testAuth: boolean }) {
  const [token, setToken] = useState<string | null>(null);
  const [testEmail, setTestEmail] = useState<string | null>(null);
  const [chemicals, setChemicals] = useState<Chemical[]>([]);
  const [version, setVersion] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [lookupQuery, setLookupQuery] = useState("");
  const [lookupState, setLookupState] = useState<LookupState | null>(null);
  const [importUrl, setImportUrl] = useState("");
  const buttonRef = useRef<HTMLDivElement>(null);
  const signedIn = Boolean(token || testEmail);

  const headers = useCallback((): Record<string, string> => {
    if (testEmail) return { "x-sds-e2e-editor": testEmail };
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [token, testEmail]);

  const call = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const res = await fetch(url, { ...init, headers: { ...headers(), ...(init.headers ?? {}) } });
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        if (res.status === 401) { setToken(null); setTestEmail(null); }
        throw new Error(typeof data.error === "string" ? data.error : "Something went wrong. Please try again.");
      }
      return data;
    },
    [headers],
  );

  const load = useCallback(async () => {
    const data = await call("/api/editor/chemicals");
    setChemicals(data.chemicals as Chemical[]);
    setVersion(data.version as number);
  }, [call]);

  // Google Identity Services is loaded on demand, only on this page.
  useEffect(() => {
    if (!clientId || testAuth) return;
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.onload = () => {
      const g = (window as unknown as { google?: { accounts: { id: GoogleId } } }).google?.accounts.id;
      if (!g || !buttonRef.current) return;
      g.initialize({ client_id: clientId, hd: "teamhoneybadger.com", callback: (r) => setToken(r.credential) });
      g.renderButton(buttonRef.current, { theme: "filled_black", size: "large", text: "signin_with" });
    };
    document.head.appendChild(s);
    return () => { s.remove(); };
  }, [clientId, testAuth]);

  useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    const fetchList = async () => {
      try {
        await load();
      } catch (e) {
        if (!cancelled) setMessage({ kind: "error", text: (e as Error).message });
      }
    };
    void fetchList();
    return () => { cancelled = true; };
  }, [signedIn, load]);

  async function run(fn: () => Promise<string>) {
    setBusy(true);
    setMessage(null);
    try {
      const text = await fn();
      setMessage(text ? { kind: "ok", text } : null);
    } catch (e) {
      setMessage({ kind: "error", text: (e as Error).message });
      load().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  const draftFrom = (d: Record<string, unknown>, sourceUrl: string | null) => {
    const s = d.suggestions as Record<string, unknown>;
    setDraft({
      id: null, pdfKey: d.pdfKey as string, pdfSha256: d.pdfSha256 as string, sourceUrl,
      form: {
        ...emptyForm, name: String(s.name ?? ""), manufacturer: String(s.manufacturer ?? ""), revisionDate: String(s.revisionDate ?? ""),
        signalWord: (s.signalWord as SignalWord) ?? null, pictograms: (s.pictograms as string[]) ?? [],
        hazardStatements: ((s.hazardStatements as string[]) ?? []).join("\n"), emergencyPhone: String(s.emergencyPhone ?? ""),
      },
    });
  };

  const upload = (file: File) =>
    run(async () => {
      const body = new FormData();
      body.append("file", file);
      draftFrom(await call("/api/editor/upload", { method: "POST", body }), null);
      return "PDF uploaded. Check the suggested details below, fix anything that is wrong, then save.";
    });

  // AC-25: import from a web address. Nothing is saved to the list until the editor presses Save.
  const importFrom = (url: string) =>
    run(async () => {
      const d = await call("/api/editor/import-url", { method: "POST", body: JSON.stringify({ url }) });
      draftFrom(d, typeof d.sourceUrl === "string" ? d.sourceUrl : url);
      return "PDF imported. Check the suggested details below, fix anything that is wrong, then save.";
    });

  // AC-23: web lookup. Failure shows a notice; the paste-a-URL box stays available.
  const lookup = () =>
    run(async () => {
      setLookupState(null);
      const d = await call("/api/editor/lookup", { method: "POST", body: JSON.stringify({ query: lookupQuery }) });
      setLookupState(d as unknown as LookupState);
      return (d as unknown as LookupState).status === "ok" ? "Search finished. Pick a result to import." : "";
    });

  const save = () =>
    run(async () => {
      if (!draft) return "";
      const fields = toFields(draft.form);
      const d = draft.id
        ? await call(`/api/editor/chemicals/${draft.id}`, { method: "PATCH", body: JSON.stringify({ version, action: "edit", fields }) })
        : await call("/api/editor/chemicals", { method: "POST", body: JSON.stringify({ version, fields, pdfKey: draft.pdfKey, pdfSha256: draft.pdfSha256, sourceUrl: draft.sourceUrl }) });
      setChemicals(d.chemicals as Chemical[]);
      setVersion(d.version as number);
      setDraft(null);
      return "Saved.";
    });

  const act = (c: Chemical, action: "archive" | "restore") =>
    run(async () => {
      const d = await call(`/api/editor/chemicals/${c.id}`, { method: "PATCH", body: JSON.stringify({ version, action }) });
      setChemicals(d.chemicals as Chemical[]);
      setVersion(d.version as number);
      return action === "archive" ? `${c.name} is archived. It no longer shows in search or the binder.` : `${c.name} is restored.`;
    });

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setDraft((d) => (d ? { ...d, form: { ...d.form, [k]: v } } : d));

  const field = (id: keyof Form, label: string, extra: { type?: string; area?: boolean } = {}) => {
    const value = String(draft?.form[id] ?? "");
    return (
      <div className="flex flex-col gap-1">
        <label htmlFor={`f-${id}`} className="font-black uppercase">{label}</label>
        {extra.area ? (
          <textarea id={`f-${id}`} rows={3} className={`${input} py-2`} value={value} onChange={(e) => set(id, e.target.value as never)} />
        ) : (
          <input id={`f-${id}`} type={extra.type ?? "text"} className={input} value={value} onChange={(e) => set(id, e.target.value as never)} />
        )}
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="signin" className="flex flex-col gap-3 border-4 border-black p-4">
        <h2 id="signin" className="text-2xl font-black uppercase">Sign in</h2>
        {signedIn ? (
          <p>Signed in as an editor.</p>
        ) : testAuth ? (
          <button type="button" className={primary} onClick={() => setTestEmail("qa-editor@teamhoneybadger.com")}>Test sign-in</button>
        ) : clientId ? (
          <>
            <p>Sign in with your @teamhoneybadger.com Google account to add or change safety data sheets.</p>
            <div ref={buttonRef} />
          </>
        ) : (
          <p role="alert">Editor sign-in is not set up yet. Ask the site owner to add the Google client ID.</p>
        )}
      </section>

      <div aria-live="polite" role="status">
        {message && (
          <p className={`border-4 p-3 font-bold ${message.kind === "error" ? "border-red-700 bg-red-50 text-red-900" : "border-black bg-[#FFD500]"}`}>
            {message.text}
          </p>
        )}
      </div>

      {signedIn && (
        <>
          <section aria-labelledby="upload" className="flex flex-col gap-3 border-4 border-black p-4">
            <h2 id="upload" className="text-2xl font-black uppercase">Add a Safety Data Sheet</h2>
            <label htmlFor="pdf" className="font-black uppercase">PDF file (4 MB or smaller)</label>
            <input
              id="pdf" type="file" accept="application/pdf,.pdf" disabled={busy} className={input}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }}
            />
          </section>

          <section aria-labelledby="web" className="flex flex-col gap-4 border-4 border-black p-4">
            <h2 id="web" className="text-2xl font-black uppercase">Find or import from the web</h2>
            <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void lookup(); }}>
              <label htmlFor="lookup-q" className="font-black uppercase">Product name to search for</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="lookup-q" type="text" className={input} value={lookupQuery} maxLength={100} onChange={(e) => setLookupQuery(e.target.value)} />
                <button type="submit" className={primary} disabled={busy || lookupQuery.trim().length < 2}>Search the web</button>
              </div>
            </form>
            {lookupState?.status === "ok" && (
              <ul aria-label="Search results" className="flex flex-col gap-2">
                {lookupState.results.map((r) => (
                  <li key={r.url} className="flex flex-col gap-2 border-2 border-black p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="break-words">
                      <span className="font-black">{r.title}</span>
                      <span className="block text-sm">{r.site}{r.likelyPdf && <strong className="ml-2 border-2 border-black px-1 uppercase">PDF</strong>}</span>
                    </span>
                    <button type="button" className={btn} disabled={busy || !r.url.startsWith("https://")} onClick={() => void importFrom(r.url)}>
                      Import<span className="sr-only"> {r.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {lookupState?.status === "unavailable" && (
              <p role="alert" className="border-4 border-black bg-[#FFD500] p-3 font-bold">
                {lookupNotice[lookupState.reason] ?? lookupNotice.error} Paste a link to the PDF below, or use{" "}
                <a className="inline-flex min-h-11 items-center underline" href={lookupState.searchUrl} target="_blank" rel="noopener noreferrer">Open web search</a>{" "}
                to search in your own browser and copy the PDF link.
              </p>
            )}
            <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void importFrom(importUrl); }}>
              <label htmlFor="import-url" className="font-black uppercase">Or paste a link to the PDF (https only)</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="import-url" type="url" inputMode="url" className={input} value={importUrl} onChange={(e) => setImportUrl(e.target.value)} />
                <button type="submit" className={primary} disabled={busy || !importUrl.trim()}>Import PDF</button>
              </div>
            </form>
          </section>

          {draft && (
            <form
              aria-labelledby="review" className="flex flex-col gap-4 border-4 border-black bg-[#FFD500]/30 p-4"
              onSubmit={(e) => { e.preventDefault(); void save(); }}
            >
              <h2 id="review" className="text-2xl font-black uppercase">{draft.id ? "Edit details" : "Review details"}</h2>
              {field("name", "Product name")}
              {field("manufacturer", "Manufacturer")}
              {field("revisionDate", "Revision date", { type: "date" })}
              {field("category", "Category (for example Cleaning)")}
              {field("location", "Where it is stored")}
              <div className="flex flex-col gap-1">
                <label htmlFor="f-signal" className="font-black uppercase">Signal word</label>
                <select id="f-signal" className={input} value={draft.form.signalWord ?? ""} onChange={(e) => set("signalWord", (e.target.value || null) as SignalWord)}>
                  <option value="">Not set</option>
                  <option value="DANGER">Danger</option>
                  <option value="WARNING">Warning</option>
                  <option value="NONE">No signal word</option>
                </select>
              </div>
              <fieldset className="flex flex-col gap-1">
                <legend className="font-black uppercase">Pictograms</legend>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(PICTOGRAMS).map(([code, p]) => (
                    <label key={code} className="inline-flex min-h-11 items-center gap-2 border-2 border-black bg-white px-3">
                      <input
                        type="checkbox" className="size-5" checked={draft.form.pictograms.includes(code)}
                        onChange={(e) => set("pictograms", e.target.checked ? [...draft.form.pictograms, code] : draft.form.pictograms.filter((x) => x !== code))}
                      />
                      {p.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {field("hazardStatements", "Hazard statements (one per line)", { area: true })}
              {field("synonyms", "Other names people search for (comma separated)")}
              {field("firstAid", "First aid", { area: true })}
              {field("ppe", "Protective equipment", { area: true })}
              {field("emergencyPhone", "Emergency phone", { type: "tel" })}
              <div className="flex flex-wrap gap-3">
                <button type="submit" className={primary} disabled={busy}>Save</button>
                <button type="button" className={btn} onClick={() => setDraft(null)}>Cancel</button>
              </div>
            </form>
          )}

          <section aria-labelledby="list" className="flex flex-col gap-3">
            <h2 id="list" className="text-2xl font-black uppercase">All chemicals</h2>
            <ul className="flex flex-col gap-2">
              {chemicals.map((c) => (
                <li key={c.id} data-testid={`row-${c.id}`} className="flex flex-wrap items-center justify-between gap-2 border-4 border-black p-3">
                  <span className="font-black">
                    {c.name} {c.status === "archived" && <span className="ml-2 border-2 border-black px-2 text-sm uppercase">Archived</span>}
                  </span>
                  <span className="flex gap-2">
                    <button type="button" className={btn} disabled={busy} onClick={() => setDraft({ id: c.id, pdfKey: c.pdfKey, pdfSha256: c.pdfSha256, sourceUrl: c.sourceUrl, form: toForm(c) })}>
                      Edit<span className="sr-only"> {c.name}</span>
                    </button>
                    {c.status === "active" ? (
                      <button type="button" className={btn} disabled={busy} onClick={() => void act(c, "archive")}>Archive<span className="sr-only"> {c.name}</span></button>
                    ) : (
                      <button type="button" className={btn} disabled={busy} onClick={() => void act(c, "restore")}>Restore<span className="sr-only"> {c.name}</span></button>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
