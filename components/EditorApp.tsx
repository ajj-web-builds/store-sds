"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pictogram, PICTOGRAMS } from "./Pictogram";
import { emptyRatings, ratingsOf, type Ratings } from "@/lib/ratings";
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
  ratings: Ratings;
};
type Draft = { id: string | null; pdfKey: string; pdfSha256: string; sourceUrl: string | null; form: Form };
type SettingsForm = { siteName: string; emergencyNumbers: { label: string; phone: string }[] };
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
  hazardStatements: "", synonyms: "", firstAid: "", emergencyPhone: "", ppe: "", ratings: emptyRatings(),
};
const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);
const toForm = (c: Chemical): Form => ({
  ...c, hazardStatements: c.hazardStatements.join("\n"), synonyms: c.synonyms.join(", "), ratings: ratingsOf(c),
});
const toFields = (f: Form) => ({ ...f, hazardStatements: lines(f.hazardStatements), synonyms: f.synonyms.split(",").map((x) => x.trim()).filter(Boolean) });

type GoogleId = {
  initialize(o: { client_id: string; hd?: string; callback: (r: { credential: string }) => void }): void;
  renderButton(el: HTMLElement, o: { theme: string; size: string; text: string }): void;
};

const btn = "t-lift min-h-11 border-4 border-white px-4 font-black uppercase bg-white text-[#0B1B3A] hover:bg-[#FFD500]";
const primary = "t-lift min-h-11 border-4 border-white bg-[#FFD500] px-5 font-black uppercase text-[#0B1B3A]";
const input = "min-h-11 w-full border-4 border-[#5b78b0] bg-white px-3 text-base text-[#0B1B3A]";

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
  const [settings, setSettings] = useState<SettingsForm>({ siteName: "", emergencyNumbers: [] });
  const [preview, setPreview] = useState<{ key: string; url: string } | null>(null);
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
    const s = data.settings as SettingsForm | undefined;
    if (s) setSettings({ siteName: s.siteName, emergencyNumbers: s.emergencyNumbers.map((n) => ({ ...n })) });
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

  // AC-25: preview the pending PDF (fetched with the editor's auth) before Save.
  const pendingKey = draft && !draft.id ? draft.pdfKey : null;
  useEffect(() => {
    if (!pendingKey) return;
    let cancelled = false;
    let url: string | null = null;
    const fetchPreview = async () => {
      try {
        const res = await fetch(`/api/editor/pdf/${encodeURIComponent(pendingKey)}`, { headers: headers() });
        if (!res.ok || cancelled) return;
        url = URL.createObjectURL(await res.blob());
        if (cancelled) { URL.revokeObjectURL(url); return; }
        setPreview({ key: pendingKey, url });
      } catch {
        // The preview is optional; the form still works without it.
      }
    };
    void fetchPreview();
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pendingKey, headers]);
  const previewUrl = preview && preview.key === pendingKey ? preview.url : null;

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
        hazardStatements: ((s.hazardStatements as string[]) ?? []).join("\n"), emergencyPhone: String(s.emergencyPhone ?? ""), ratings: ratingsOf({ ratings: s.ratings as Ratings | undefined }),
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

  // AC-27: binder settings, saved with the same version check as every other change.
  const saveSettings = () =>
    run(async () => {
      const d = await call("/api/editor/settings", { method: "PATCH", body: JSON.stringify({ version, settings }) });
      setVersion(d.version as number);
      setChemicals(d.chemicals as Chemical[]);
      setSettings(d.settings as SettingsForm);
      return "Settings saved.";
    });
  const setNumber = (i: number, k: "label" | "phone", v: string) =>
    setSettings((s) => ({ ...s, emergencyNumbers: s.emergencyNumbers.map((n, j) => (j === i ? { ...n, [k]: v } : n)) }));

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setDraft((d) => (d ? { ...d, form: { ...d.form, [k]: v } } : d));

  const setRating = <G extends "nfpa" | "hmis">(g: G, k: keyof Ratings[G], v: string) =>
    setDraft((d) => (d ? { ...d, form: { ...d.form, ratings: { ...d.form.ratings, [g]: { ...d.form.ratings[g], [k]: v } } } } : d));

  const ratingFields = <G extends "nfpa" | "hmis">(g: G, legend: string, items: [keyof Ratings[G], string][]) => (
    <fieldset className="flex flex-col gap-2">
      <legend className="font-black uppercase">{legend}</legend>
      <div className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2">
        {items.map(([k, label]) => (
          <div key={String(k)} className="flex flex-col gap-1">
            <label htmlFor={`r-${g}-${String(k)}`} className="font-bold">{label}</label>
            <input
              id={`r-${g}-${String(k)}`} className={input} maxLength={24} autoComplete="off"
              value={(draft?.form.ratings[g] as Record<string, string>)[k as string] ?? ""} onChange={(e) => setRating(g, k, e.target.value)}
            />
          </div>
        ))}
      </div>
    </fieldset>
  );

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
      <section aria-labelledby="signin" className="flex flex-col gap-3 border-4 border-[#5b78b0] p-4">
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
          <p className={`border-4 p-3 font-bold ${message.kind === "error" ? "border-red-700 bg-red-50 text-red-900" : "border-[#5b78b0] bg-[#FFD500] text-[#0B1B3A]"}`}>
            {message.text}
          </p>
        )}
      </div>

      {signedIn && (
        <>
          <section aria-labelledby="upload" className="flex flex-col gap-3 border-4 border-[#5b78b0] p-4">
            <h2 id="upload" className="text-2xl font-black uppercase">Add a Safety Data Sheet</h2>
            <label htmlFor="pdf" className="font-black uppercase">PDF file (4 MB or smaller)</label>
            <input
              id="pdf" type="file" accept="application/pdf,.pdf" disabled={busy} className={input}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = ""; }}
            />
          </section>

          <section aria-labelledby="web" className="flex flex-col gap-4 border-4 border-[#5b78b0] p-4">
            <h2 id="web" className="text-2xl font-black uppercase">Find or import from the web</h2>
            <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void lookup(); }}>
              <label htmlFor="lookup-q" className="font-black uppercase">Search the web for</label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input id="lookup-q" type="text" className={input} value={lookupQuery} maxLength={100} onChange={(e) => setLookupQuery(e.target.value)} />
                <button type="submit" className={primary} disabled={busy || lookupQuery.trim().length < 2}>Search the web</button>
              </div>
            </form>
            {lookupState?.status === "ok" && (
              <ul aria-label="Search results" className="flex flex-col gap-2">
                {lookupState.results.map((r) => (
                  <li key={r.url} className="flex flex-col gap-2 border-2 border-[#5b78b0] p-3 sm:flex-row sm:items-center sm:justify-between">
                    <span className="break-words">
                      <span className="font-black">{r.title}</span>
                      <span className="block text-sm">{r.site}{r.likelyPdf && <strong className="ml-2 border-2 border-[#5b78b0] px-1 uppercase">PDF</strong>}</span>
                    </span>
                    <button type="button" className={btn} disabled={busy || !r.url.startsWith("https://")} onClick={() => void importFrom(r.url)}>
                      Import<span className="sr-only"> {r.title}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {lookupState?.status === "unavailable" && (
              <p role="alert" className="border-4 border-white bg-[#FFD500] p-3 font-bold text-[#0B1B3A]">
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
              aria-labelledby="review" className="flex flex-col gap-4 border-4 border-[#FFD500] bg-[#142B55] p-4"
              onSubmit={(e) => { e.preventDefault(); void save(); }}
            >
              <h2 id="review" className="text-2xl font-black uppercase">{draft.id ? "Edit details" : "Review details"}</h2>
              {previewUrl && (
                <div className="flex flex-col gap-2">
                  <a className={`${btn} inline-flex items-center justify-center`} href={previewUrl} target="_blank" rel="noopener noreferrer">
                    Open PDF preview
                  </a>
                  <iframe title="PDF preview" src={previewUrl} className="hidden h-[480px] w-full border-4 border-[#5b78b0] bg-white md:block" />
                </div>
              )}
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
                    <label key={code} className="inline-flex min-h-11 items-center gap-2 border-2 border-[#5b78b0] bg-white px-3 text-[#0B1B3A]">
                      <input
                        type="checkbox" className="size-5" checked={draft.form.pictograms.includes(code)}
                        onChange={(e) => set("pictograms", e.target.checked ? [...draft.form.pictograms, code] : draft.form.pictograms.filter((x) => x !== code))}
                      />
                      <Pictogram code={code} size={32} decorative />
                      {p.label}
                    </label>
                  ))}
                </div>
              </fieldset>
              {ratingFields("nfpa", "NFPA 704 ratings (as sold, for example 2 or OX)", [["health", "NFPA health"], ["flammability", "NFPA flammability"], ["instability", "NFPA instability"], ["special", "NFPA special hazard"]])}
              {ratingFields("hmis", "HMIS III ratings (as sold, for example 2* or B)", [["health", "HMIS health"], ["flammability", "HMIS flammability"], ["physical", "HMIS physical hazard"], ["ppe", "HMIS PPE"]])}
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

          <form aria-labelledby="settings-h" className="flex flex-col gap-3 border-4 border-[#5b78b0] p-4" onSubmit={(e) => { e.preventDefault(); void saveSettings(); }}>
            <h2 id="settings-h" className="text-2xl font-black uppercase">Binder settings</h2>
            <div className="flex flex-col gap-1">
              <label htmlFor="s-name" className="font-black uppercase">Store name</label>
              <input id="s-name" className={input} maxLength={80} value={settings.siteName} onChange={(e) => setSettings((s) => ({ ...s, siteName: e.target.value }))} />
            </div>
            <fieldset className="flex flex-col gap-3">
              <legend className="font-black uppercase">Emergency numbers</legend>
              {settings.emergencyNumbers.map((n, i) => (
                <div key={i} className="flex flex-col gap-2 border-2 border-[#5b78b0] p-2 sm:flex-row sm:items-end">
                  <div className="flex flex-1 flex-col gap-1">
                    <label htmlFor={`en-l-${i}`} className="font-bold">Emergency number {i + 1} name</label>
                    <input id={`en-l-${i}`} className={input} maxLength={60} value={n.label} onChange={(e) => setNumber(i, "label", e.target.value)} />
                  </div>
                  <div className="flex flex-1 flex-col gap-1">
                    <label htmlFor={`en-p-${i}`} className="font-bold">Emergency number {i + 1} phone</label>
                    <input id={`en-p-${i}`} type="tel" className={input} maxLength={40} value={n.phone} onChange={(e) => setNumber(i, "phone", e.target.value)} />
                  </div>
                  <button type="button" className={btn} onClick={() => setSettings((s) => ({ ...s, emergencyNumbers: s.emergencyNumbers.filter((_, j) => j !== i) }))}>
                    Remove<span className="sr-only"> emergency number {i + 1}</span>
                  </button>
                </div>
              ))}
              <button type="button" className={`${btn} w-fit`} disabled={settings.emergencyNumbers.length >= 10} onClick={() => setSettings((s) => ({ ...s, emergencyNumbers: [...s.emergencyNumbers, { label: "", phone: "" }] }))}>
                Add emergency number
              </button>
            </fieldset>
            <button type="submit" className={`${primary} w-fit`} disabled={busy}>Update settings</button>
          </form>

          <section aria-labelledby="list" className="flex flex-col gap-3">
            <h2 id="list" className="text-2xl font-black uppercase">All chemicals</h2>
            <ul className="flex flex-col gap-2">
              {chemicals.map((c) => (
                <li key={c.id} data-testid={`row-${c.id}`} className="flex flex-wrap items-center justify-between gap-2 border-4 border-[#5b78b0] p-3">
                  <span className="font-black">
                    {c.name} {c.status === "archived" && <span className="ml-2 border-2 border-[#5b78b0] px-2 text-sm uppercase">Archived</span>}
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
