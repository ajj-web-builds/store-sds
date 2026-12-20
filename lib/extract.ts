import { emptyRatings, ratingsFromText, type Ratings } from "@/lib/ratings";
import type { SignalWord } from "@/lib/types";

export type Suggestions = {
  name: string;
  manufacturer: string;
  revisionDate: string;
  signalWord: SignalWord;
  pictograms: string[];
  hazardStatements: string[];
  emergencyPhone: string;
  ratings: Ratings;
};

const MAX_PAGES = 20; // Section 16 (ratings) can sit past page 8 on 9 to 12 page sheets
const TIMEOUT_MS = 15_000;

export function emptySuggestions(): Suggestions {
  return { name: "", manufacturer: "", revisionDate: "", signalWord: null, pictograms: [], hazardStatements: [], emergencyPhone: "", ratings: emptyRatings() };
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number | string) => String(n).padStart(2, "0");

/** Turns common SDS date styles into YYYY-MM-DD. Returns "" when unsure. */
export function normalizeDate(raw: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (iso) return raw;
  const us = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw);
  if (us && +us[1] >= 1 && +us[1] <= 12 && +us[2] >= 1 && +us[2] <= 31) return `${us[3]}-${pad(us[1])}-${pad(us[2])}`;
  const ymd = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(raw);
  if (ymd) return `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  const dmy = /^(\d{1,2})[\s-]+([A-Za-z]{3,9})\.?,?[\s-]+(\d{4})$/.exec(raw);
  if (dmy) {
    const m = MONTHS.indexOf(dmy[2].slice(0, 3).toLowerCase());
    if (m >= 0) return `${dmy[3]}-${pad(m + 1)}-${pad(dmy[1])}`;
  }
  const long = /^([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(\d{4})$/.exec(raw);
  if (long) {
    const m = MONTHS.indexOf(long[1].slice(0, 3).toLowerCase());
    if (m >= 0) return `${long[3]}-${pad(m + 1)}-${pad(long[2])}`;
  }
  return "";
}

// Words are only searched inside the "Pictogram(s)" label text of Section 2, never the whole PDF (AC-1).
const PICTOGRAM_WORDS: [RegExp, string][] = [
  [/exploding bomb|\bexplosive\b/i, "GHS01"],
  [/flame over circle|\boxidi[sz]ing\b/i, "GHS03"],
  [/\bflame\b|\bflammable\b/i, "GHS02"],
  [/gas cylinder|gas under pressure/i, "GHS04"],
  [/\bcorrosion\b|\bcorrosive\b/i, "GHS05"],
  [/\bskull\b/i, "GHS06"],
  [/exclamation mark/i, "GHS07"],
  [/health hazard/i, "GHS08"],
  [/\benvironment(?:al)?\b/i, "GHS09"],
];

const FIELD_END = String.raw`(?=\s{2,}|\.\s|\s(?:Manufacturer|Supplier|Company name|Company and address|Emergency|Recommended|Relevant|Address|Telephone|Tel|Phone|Fax|E-?mail|Section|Synonyms|Product|Revision|Signal|CAS|Article|Catalog|Details|Use|Uses|Street|Other means|Other names|Additional names?|1\.\d)\b|$)`;

/** Whole-value markers for "no answer" (word-bounded so "Natural Cleaner" or "National Supply" are kept). */
const UNKNOWN_VALUE = /^(?:n\/?a\b|none\b|not\b|see\b|unknown\b|-+$)/i;

type FieldOpts = { max?: number; clean?: (v: string) => string };

function field(text: string, labels: string, opts: FieldOpts = {}): string {
  const re = new RegExp(String.raw`(?:${labels})\s*[:\-–]\s*(.{2,${opts.max ?? 100}}?)${FIELD_END}`, "gi");
  for (const m of text.matchAll(re)) {
    let v = m[1].replace(/[\s.,;:]+$/, "").trim();
    if (opts.clean) v = opts.clean(v).replace(/[\s.,;:]+$/, "").trim();
    if (v && !UNKNOWN_VALUE.test(v)) return v;
  }
  return "";
}

/** Cuts a "Company 1061 Cudahy Place ..." value before the street number, PO box or suite. */
function stripAddress(v: string): string {
  return v.replace(/\s+(?:\d{2,6}\b|P\.?\s?O\.?\s*Box\b|Suite\b|Ste\b).*$/i, "");
}

type Sections = { s1: string; s2: string };

/** "Section N" is a heading unless a word like "see", "in" or "refer to" comes right before it (a cross-reference). */
const HEADING = String.raw`(?<!\b(?:see|also|in|to|under|with|and|of|per|from|at|on)\s+)`;

/** Finds Section 1 and Section 2 by heading. Missing headings give empty text, never a guess. */
function sectionsOf(text: string): Sections {
  const s2m = new RegExp(String.raw`${HEADING}section\s*2\b|\b2\s*[.:)]\s*hazards?\s+identification|hazards?\s+identification`, "i").exec(text);
  const s1m = new RegExp(String.raw`${HEADING}section\s*1\b|\b1\s*[.:)]\s*(?:product\s+)?identification|identification of the substance`, "i").exec(text);
  const s1Start = s1m && (!s2m || s1m.index < s2m.index) ? s1m.index : 0;
  const s1End = s2m ? s2m.index : Math.min(text.length, 3000);
  let s2 = "";
  if (s2m) {
    const rest = text.slice(s2m.index + 8);
    const endM = new RegExp(
      String.raw`${HEADING}section\s*3\b|\b3\s*[.:)]\s*composition|composition\s*(?:\/|,|and)?\s*(?:information|on)\b|${HEADING}section\s*4\b|first[- ]aid measures`,
      "i",
    ).exec(rest);
    s2 = text.slice(s2m.index, s2m.index + 8 + (endM ? endM.index : Math.min(rest.length, 4000)));
  }
  return { s1: text.slice(s1Start, s1End), s2 };
}

type Cat = { n: number; l: string };
type Hit = { term: string; cat: Cat | null; after: string };

const NO_ANSWER = /^[\s:\-–=,|]*(?:not\s+(?:classified|applicable|hazardous|determined)|no\s+data|n\/a|none\b|no\b|non[- ]hazardous)/i;
const NEGATED_BEFORE = /\b(?:not|no|non|without)[\s-]+(?:classified\s+(?:as\s+)?(?:an?\s+)?|considered\s+(?:an?\s+)?)?$/i;

/** Drops a route or exposure word after a class name ("(oral)", "- single exposure") so the category can be read. */
function stripRoute(w: string): string {
  return w
    .replace(/^\s*[:\-–=,]?\s*\((?:oral|dermal|inhalation|inhal\.?|skin|eyes?|single[^)]*|repeated[^)]*|se|re)\)/i, "")
    .replace(/^\s*[:\-–,]?\s*(?:oral|dermal|inhalation|single exposure|repeated exposure|se|re)\b/i, "");
}

/** Reads "Category 1A", "Cat. 2" or a bare "1B" right after a class name. Never reads numbers like "2,500". */
function catOf(after: string): Cat | null {
  const w = stripRoute(after).slice(0, 25);
  const m = /(?:category|cat\.?)\s*(\d)(?![\d,.]*\d)([abc])?\b/i.exec(w) ?? /^[\s:\-–=,]*(\d)(?![\d,.]*\d)([abc])?\b/i.exec(w);
  return m ? { n: +m[1], l: (m[2] ?? "").toLowerCase() } : null;
}

/** Finds a class name in the classification text, skipping "not classified" and "no ..." answers. */
function hits(c: string, re: RegExp): Hit[] {
  const out: Hit[] = [];
  for (const m of c.matchAll(new RegExp(re.source, "gi"))) {
    const i = m.index ?? 0;
    const after = c.slice(i + m[0].length, i + m[0].length + 45).split(";")[0];
    if (NEGATED_BEFORE.test(c.slice(Math.max(0, i - 30), i))) continue;
    if (NO_ANSWER.test(stripRoute(after))) continue;
    out.push({ term: m[0], cat: catOf(after), after });
  }
  return out;
}

/**
 * Pictograms from the Section 2 classification text (OSHA HCS quick card, OSHA 3491-08R).
 * Only Section 2 is read, and the hazard statement and precaution text is left out. Each pictogram appears once.
 */
function pictogramsFromClassification(s2: string): string[] {
  const c = s2
    .replace(/hazard\s+statement(?:\(s\)|s)?[\s\S]*?(?=precaution|signal word|pictogram|$)/gi, " ")
    .split(/precaution/i)[0]
    .toLowerCase();
  const out = new Set<string>();
  let skull = false;
  let exAcute = false; // acute toxicity category 4
  let exIrritation = false; // skin or eye irritation
  let exSkinSens = false;
  let exOther = false; // narcotic effects, respiratory tract irritation, STOT SE 3
  let corrSkinEye = false; // skin corrosion or serious eye damage
  let respSens = false;
  let corrMetals = false; // corrosive to metals

  // Health hazard (GHS08)
  for (const h of hits(c, /carcinogen\w*|\bcarc\./)) if (h.cat && h.cat.n <= 2) out.add("GHS08");
  for (const h of hits(c, /germ\s+cell\s+mutagenicity|mutagenicity|\bmuta\./)) if (h.cat && h.cat.n <= 2) out.add("GHS08");
  for (const h of hits(c, /reproductive\s+tox\w*|\brepr\./)) if (h.cat && h.cat.n <= 2) out.add("GHS08");
  for (const h of hits(c, /aspiration\s+(?:hazard|toxicity)|asp\.?\s*tox\.?/)) if (h.cat?.n === 1) out.add("GHS08");
  for (const h of hits(c, /resp(?:iratory|\.)\s+sens\w*\.?/)) {
    if (!h.cat || h.cat.n === 1) {
      out.add("GHS08");
      respSens = true;
    }
  }
  for (const h of hits(c, /\bstot\b|(?:specific\s+)?target\s+organ\s+(?:systemic\s+)?tox\w*/)) {
    if (h.cat && h.cat.n <= 2) out.add("GHS08");
    else if (h.cat?.n === 3) exOther = true;
  }
  if (/narcotic\s+effects|respiratory\s+tract\s+irritation|respiratory\s+irritation/.test(c)) exOther = true;

  // Acute toxicity: skull for categories 1 to 3, exclamation mark for category 4
  for (const h of hits(c, /acute\s+tox(?:icity|\.)?/)) {
    if (!h.cat) continue;
    if (h.cat.n <= 3) skull = true;
    else if (h.cat.n === 4) exAcute = true;
  }

  // Skin corrosion / irritation
  for (const h of hits(c, /skin\s+(?:corr(?:osion|\.)?(?:\s*\/\s*(?:skin\s+)?irrit(?:ation|\.)?)?|irrit(?:ation|\.)?)/)) {
    const corr = /corr/.test(h.term);
    const irr = /irrit/.test(h.term);
    const n = h.cat?.n;
    if (corr && !irr) {
      if (n === undefined || n === 1) corrSkinEye = true;
    } else if (corr && irr) {
      if (n === 1) corrSkinEye = true;
      else if (n === 2) exIrritation = true;
    } else if (n === undefined || n === 2) exIrritation = true;
  }
  // Serious eye damage / eye irritation (Category 2B gets no pictogram)
  for (const h of hits(c, /(?:serious\s+)?eye\s+(?:dam(?:age|\.)?|irrit(?:ation|\.)?)(?:\s*\/\s*(?:eye\s+)?irrit(?:ation|\.)?)?/)) {
    const dam = /dam/.test(h.term);
    const irr = /irrit/.test(h.term);
    const n = h.cat?.n;
    const b = h.cat?.l === "b";
    if (dam && !irr) {
      if (n === undefined || n === 1) corrSkinEye = true;
      else if (n === 2 && !b) exIrritation = true;
    } else if (dam && irr) {
      if (n === 1) corrSkinEye = true;
      else if (n === 2 && !b) exIrritation = true;
    } else if (n === undefined || (n === 2 && !b)) exIrritation = true;
    else if (n === 1) corrSkinEye = true;
  }
  // Skin sensitizer (includes the combined "respiratory or skin sensitization" heading)
  for (const h of hits(c, /skin\s+sens\w*\.?/)) if (!h.cat || h.cat.n === 1) exSkinSens = true;

  // Corrosive to metals: corrosion pictogram. Like any corrosion pictogram it drops the irritation exclamation mark (OSHA HCS App. C.2.1.3).
  if (hits(c, /corrosive\s+to\s+metals?|\bmet\.\s*corr\.?/).length > 0) corrMetals = true;

  // Physical hazards
  for (const h of hits(c, /flam(?:mable|\.)\s*(?:liquids?|liq\.?|solids?|sol\.?|gas(?:es)?|aerosols?|aer\.?)/)) {
    const n = h.cat?.n;
    if (n === undefined) continue;
    const t = h.term;
    if ((/liq/.test(t) && n <= 3) || (/sol/.test(t) && n <= 2) || (/gas/.test(t) && n === 1) || (/aer/.test(t) && n <= 2)) out.add("GHS02");
  }
  if (hits(c, /pyrophoric\s+(?:liquids?|solids?|gas\w*)|\bpyr\.\s*(?:liq|sol|gas)\w*\.?|self[- ]heating(?:\s+(?:substances?|mixtures?))?|\bself-heat\.|in\s+contact\s+with\s+water\s+emit\w*\s+flammable\s+gas\w*|desensiti[sz]ed\s+explosives?|\bdesens\.\s*expl\.?/).length > 0) out.add("GHS02");
  for (const h of hits(c, /self[- ]reactive(?:\s+(?:substances?|mixtures?))?|\bself-react\.|organic\s+peroxides?|\borg\.\s*perox\.?/)) {
    const type = /\btype\s*([a-g])\b/i.exec(h.after.slice(0, 25))?.[1]?.toLowerCase();
    if (type === "g") continue;
    // Without a printed type only the flame is suggested.
    if (type === "a" || type === "b") out.add("GHS01");
    if (type !== "a") out.add("GHS02");
  }
  for (const h of hits(c, /(?<!desensiti[sz]ed\s)explosives?\b|\bexpl\./)) {
    if (/(?:division\s*)?1\.[1-4]\b|unstable/.test(h.after.slice(0, 30)) || /unstable/.test(h.term)) out.add("GHS01");
  }
  if (hits(c, /gases?\s+under\s+pressure|\bpress\.\s*gas|chemicals?\s+under\s+pressure|(?:compressed|liquefied|dissolved)\s+gas\w*/).length > 0) out.add("GHS04");
  for (const h of hits(c, /oxidi[sz]ing\s+(?:liquids?|solids?|gas(?:es)?)|\box\.\s*(?:liq|sol|gas)\w*\.?/)) {
    if (!h.cat || h.cat.n <= 3) out.add("GHS03");
  }

  // Environment: aquatic toxicity category 1 (acute or chronic) or chronic category 2
  for (const h of hits(c, /aquatic(?:\s+(?:acute|chronic|toxicity|hazard|environment))*/)) {
    const chronic = /chronic/.test(h.term) || /chronic/.test(h.after.slice(0, 40));
    // "Hazardous to the aquatic environment, long-term (chronic) - Category 1" puts the category further away.
    const far = /(?:category|cat\.?)\s*(\d)(?![\d,.]*\d)/i.exec(h.after);
    const n = far ? +far[1] : h.cat?.n;
    if (n === 1 || (n === 2 && chronic)) out.add("GHS09");
  }

  // Precedence: the stricter pictogram wins, so each appears once.
  if (skull) out.add("GHS06");
  const corrosion = corrSkinEye || corrMetals;
  if (corrosion) out.add("GHS05");
  const exclaim = (exAcute && !skull) || (exIrritation && !corrosion && !respSens) || (exSkinSens && !respSens) || exOther;
  if (exclaim) out.add("GHS07");
  return [...out].sort();
}

function pictogramsFrom(s2: string): string[] {
  if (!s2) return [];
  // The sheet's own printed pictogram codes or label words win over the classification.
  const printed = new Set<string>(s2.match(/\bGHS0[1-9]\b/g) ?? []);
  if (printed.size > 0) return [...printed].sort();
  const label = /pictograms?\s*(?:\(s\))?\s*[:\-–]\s*(.{0,120}?)(?=signal word|hazard statements?|precaution|$)/i.exec(s2);
  const seg = label ? label[1].trim() : "";
  if (seg) {
    if (/^(?:none|no\b|not\b|n\/?a)/i.test(seg)) return [];
    const words = new Set<string>();
    for (const [re, code] of PICTOGRAM_WORDS) if (re.test(seg)) words.add(code);
    if (words.size > 0) return [...words].sort();
  }
  // Image-only pictograms: use the Section 2 classification text.
  return pictogramsFromClassification(s2);
}

/** First sentence of a statement body; stops at a period, or at a following label word when no period is printed. */
function firstSentence(t: string): { head: string; rest: string } {
  const s = t.replace(/^[\s:–-]+/, "");
  const stop = /\.(?=\s|$)|\s(?=(?:Pictograms?|Signal word|Precaution\w*|Section)\b)/.exec(s);
  const end = stop ? stop.index + (stop[0] === "." ? 1 : 0) : s.length;
  return { head: s.slice(0, end).replace(/\s+/g, " ").trim(), rest: s.slice(end) };
}

const STATEMENT_START =
  /^(?:may|cause[sd]?|harmful|toxic|very|fatal|highly|extremely|flammable|combustible|heating|explosive|fire|suspected|suspect|can|contact|contains|corrosive|reacts|in contact|risk)\b/i;

function statementsFrom(s2: string): string[] {
  const labelM = /hazard\s+statement(?:\(s\)|s)?/i.exec(s2);
  let hs = labelM ? s2.slice(labelM.index + labelM[0].length) : s2;
  const endM = (labelM ? /precaution|pictogram|signal word|other hazards|hazards not otherwise|supplemental|unknown acute/i : /precaution/i).exec(hs);
  if (endM) hs = hs.slice(0, endM.index);
  hs = hs.replace(/^\s*[:\-–]\s*/, "");

  // Code tokens: "(H304)" after its text, or a bare "H304" before its text. Combined "H302+H312" is skipped.
  const tokens = [...hs.matchAll(/\(\s*H([234]\d{2})\s*\)|(?<![(\w+])H([234]\d{2})\b(?!\s*\)|\s*\+)/g)].map((m) => ({
    code: m[1] ?? m[2],
    paren: m[1] !== undefined,
    start: m.index ?? 0,
    end: (m.index ?? 0) + m[0].length,
  }));
  const found = new Map<string, string>();
  let leftover = ""; // text after a bare code's own sentence, available to a following "(Hxxx)"
  let prevEnd = 0;
  let prevBare = false;
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.paren) {
      const raw = prevBare ? leftover : hs.slice(prevEnd, t.start);
      const chunk = raw.replace(/^[\s.]+/, "").replace(/\s+/g, " ").trim();
      if (chunk.length >= 4 && chunk.length <= 200 && /^[A-Z]/.test(chunk) && !found.has(t.code)) found.set(t.code, `H${t.code} ${chunk}`);
      leftover = "";
      prevBare = false;
    } else {
      const next = tokens[i + 1];
      const body = hs.slice(t.end, next ? next.start : hs.length);
      const { head, rest } = firstSentence(body);
      if (head.length >= 4 && head.length <= 160 && /^[A-Z]/.test(head) && !found.has(t.code)) found.set(t.code, `H${t.code} ${head}`);
      leftover = rest;
      prevBare = true;
    }
    prevEnd = t.end;
  }
  if (found.size > 0) return [...found.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v).slice(0, 20);

  // No H-codes printed: take the sentences after the "Hazard statement(s)" label (Section 2 only).
  if (!labelM) return [];
  const plain: string[] = [];
  for (const raw of hs.split(/(?<=[.!])\s+(?=[A-Z])/)) {
    const sentence = raw.replace(/^[\s•*\-–]+/, "").replace(/\s+/g, " ").trim();
    if (sentence.length < 8 || sentence.length > 160 || !STATEMENT_START.test(sentence)) continue;
    if (!plain.includes(sentence)) plain.push(sentence);
  }
  return plain.slice(0, 20);
}

const PHONE = String.raw`((?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4})`;
const NOT_EMERGENCY = /information|general|customer|inquir|fax|sales|technical/i;

function phoneFrom(text: string): string {
  const tiers = [/(?:emergency|chemtrec)/, /24[- ]?(?:hour|hr)/, /(?:telephone|phone)/];
  for (const strict of [true, false]) {
    for (const t of tiers) {
      const re = new RegExp(String.raw`(.{0,25}?)${t.source}([^0-9+(]{0,60})${PHONE}`, "gi");
      for (const m of text.matchAll(re)) {
        if (strict && (NOT_EMERGENCY.test(m[2]) || (t.source.startsWith("(?:tele") && NOT_EMERGENCY.test(m[1])))) continue;
        return m[3].trim();
      }
    }
    // Only fall back to information numbers when nothing better exists.
  }
  return "";
}

/** Pure text-to-suggestions step. Never throws; unknown fields stay empty (AC-19). */
export function suggestFromText(rawText: string, fallbackName = ""): Suggestions {
  const out = emptySuggestions();
  try {
    const text = rawText.replace(/\s+/g, " ").trim();
    const { s1, s2 } = sectionsOf(text);
    out.name = field(s1, "Product name|Product identifier|Trade name|Product") || fallbackName;
    out.manufacturer = field(
      s1,
      "Manufacturer(?:\\s*/\\s*Supplier)?|Supplier|Company name|Company and address|Name and address of responsible part(?:y|ies)|Company|Distributor",
      { max: 200, clean: stripAddress },
    );

    for (const label of [
      "Revision date|Date of revision|Date revised|Revised|Revision",
      "Issuing date|Date of issue|Issue date|Issued|Preparation date|Date of preparation|Date prepared|SDS date",
    ]) {
      const re = new RegExp(String.raw`(?:${label})\s*(?:\([^)]{0,20}\))?\s*[:\-–]?\s*(\d{4}-\d{2}-\d{2}|\d{4}/\d{2}/\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|[A-Za-z]{3,9}\.? \d{1,2},? \d{4}|\d{1,2}[ -][A-Za-z]{3,9}\.?,?[ -]\d{4})`, "i");
      const d = re.exec(text);
      const iso = d ? normalizeDate(d[1]) : "";
      if (iso) {
        out.revisionDate = iso;
        break;
      }
    }

    const signal = /Signal word\s*[:\-]?\s*(Danger|Warning|None)/i.exec(s2 || text);
    if (signal) out.signalWord = signal[1].toUpperCase() as SignalWord;

    out.pictograms = pictogramsFrom(s2);
    out.hazardStatements = statementsFrom(s2);
    out.emergencyPhone = phoneFrom(text);
    out.ratings = ratingsFromText(text);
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
