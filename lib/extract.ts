import type { SignalWord } from "@/lib/types";

export type Suggestions = {
  name: string;
  manufacturer: string;
  revisionDate: string;
  signalWord: SignalWord;
  pictograms: string[];
  hazardStatements: string[];
  emergencyPhone: string;
};

const MAX_PAGES = 8;
const TIMEOUT_MS = 15_000;

export function emptySuggestions(): Suggestions {
  return { name: "", manufacturer: "", revisionDate: "", signalWord: null, pictograms: [], hazardStatements: [], emergencyPhone: "" };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number | string) => String(n).padStart(2, "0");

/** Turns common SDS date styles into YYYY-MM-DD. Returns "" when unsure. */
export function normalizeDate(raw: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) return raw;
  const us = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
  if (us && +us[1] >= 1 && +us[1] <= 12 && +us[2] >= 1 && +us[2] <= 31) return `${us[3]}-${pad(us[1])}-${pad(us[2])}`;
  const long = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(raw);
  if (long) {
    const m = MONTHS.indexOf(long[1].slice(0, 3).toLowerCase());
    if (m >= 0) return `${long[3]}-${pad(m + 1)}-${pad(long[2])}`;
  }
  return "";
}

const PICTOGRAM_WORDS: [RegExp, string][] = [
  [/exploding bomb|\bexplosive\b/i, "GHS01"],
  [/flame over circle|\boxidi[sz]ing\b/i, "GHS03"],
  [/\bflame\b|\bflammable\b/i, "GHS02"],
  [/gas cylinder|gas under pressure/i, "GHS04"],
  [/\bcorrosion\b|\bcorrosive\b/i, "GHS05"],
  [/\bskull\b/i, "GHS06"],
  [/exclamation mark/i, "GHS07"],
  [/health hazard/i, "GHS08"],
  [/\benvironment(?:al)?\b.*\bpictogram\b|\bpictogram\b.*\benvironment/i, "GHS09"],
];

const FIELD_END = String.raw`(?=\s{2,}|\.\s|\s(?:Manufacturer|Supplier|Company|Emergency|Recommended|Address|Telephone|Phone|Section|Synonyms|Product|Revision|Signal)\b|$)`;

function field(text: string, labels: string): string {
  const m = new RegExp(String.raw`(?:${labels})\s*[:\-]\s*(.{2,100}?)${FIELD_END}`, "i").exec(text);
  return m ? m[1].replace(/[\s.,;:]+$/, "").trim() : "";
}

/** Pure text-to-suggestions step. Never throws; unknown fields stay empty (AC-19). */
export function suggestFromText(rawText: string, fallbackName = ""): Suggestions {
  const out = emptySuggestions();
  try {
    const text = rawText.replace(/\s+/g, " ").trim();
    out.name = field(text, "Product name|Product identifier|Trade name|Product") || fallbackName;
    out.manufacturer = field(text, "Manufacturer|Supplier|Company name|Company");

    const date = /(?:Revision date|Date of (?:revision|issue|preparation)|Revised|Revision|Issue date)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4})/i.exec(text);
    out.revisionDate = date ? normalizeDate(date[1]) : "";

    const signal = /Signal word\s*[:\-]?\s*(Danger|Warning|None)/i.exec(text);
    if (signal) out.signalWord = signal[1].toUpperCase() as SignalWord;

    const codes = new Set<string>(text.match(/\bGHS0[1-9]\b/g) ?? []);
    if (codes.size === 0) for (const [re, code] of PICTOGRAM_WORDS) if (re.test(text)) codes.add(code);
    out.pictograms = [...codes].sort();

    const statements = new Map<string, string>();
    for (const m of text.matchAll(/\bH([234]\d{2})\b[:\s-]+([A-Z][^.]{3,140}\.?)/g)) {
      if (!statements.has(m[1])) statements.set(m[1], `H${m[1]} ${m[2].trim()}`);
    }
    out.hazardStatements = [...statements.values()].slice(0, 20);

    const phone = /(?:emergency|24[- ]?hour|chemtrec|telephone|phone)[^0-9+(]{0,40}((?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4})/i.exec(text);
    out.emergencyPhone = phone ? phone[1].trim() : "";
  } catch {
    /* keep whatever was filled in */
  }
  return out;
}

/** Reads the text of the first pages with pdfjs. Returns "" for broken, encrypted or odd PDFs. */
export async function extractText(bytes: Uint8Array): Promise<string> {
  let doc: { numPages: number; getPage(n: number): Promise<{ getTextContent(): Promise<{ items: { str?: string }[] }> }>; destroy(): Promise<void> } | null = null;
  try {
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs" as string);
    const task = pdfjs.getDocument({
      data: new Uint8Array(bytes),
      isEvalSupported: false,
      useSystemFonts: false,
      disableFontFace: true,
      verbosity: 0,
    });
    const work = (async () => {
      doc = await task.promise;
      const parts: string[] = [];
      const pages = Math.min(doc!.numPages, MAX_PAGES);
      for (let i = 1; i <= pages; i++) {
        const page = await doc!.getPage(i);
        const content = await page.getTextContent();
        parts.push(content.items.map((it) => it.str ?? "").join(" "));
      }
      return parts.join(" ");
    })();
    const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(""), TIMEOUT_MS).unref?.());
    return await Promise.race([work, timeout]);
  } catch {
    return "";
  } finally {
    try {
      await (doc as { destroy(): Promise<void> } | null)?.destroy();
    } catch {
      /* ignore */
    }
  }
}

export async function extractSuggestions(bytes: Uint8Array, fallbackName = ""): Promise<Suggestions> {
  try {
    return suggestFromText(await extractText(bytes), fallbackName);
  } catch {
    return { ...emptySuggestions(), name: fallbackName };
  }
}
