/** NFPA 704 diamond and HMIS III ratings. Values are kept as written ("2*", "OX", "None"); "" means not listed. */
export type NfpaRatings = { health: string; flammability: string; instability: string; special: string };
export type HmisRatings = { health: string; flammability: string; physical: string; ppe: string };
export type Ratings = { nfpa: NfpaRatings; hmis: HmisRatings };

export const emptyRatings = (): Ratings => ({
  nfpa: { health: "", flammability: "", instability: "", special: "" },
  hmis: { health: "", flammability: "", physical: "", ppe: "" },
});

/** Cleans one value from the client: letters, digits, "*", "-", "/" and spaces only, at most 24 characters. */
const cleanValue = (v: unknown): string =>
  typeof v === "string" ? v.replace(/[^\p{L}\p{N}*\-/ ]/gu, "").replace(/\s+/g, " ").trim().slice(0, 24) : "";

/** Server-side validation. Anything missing or odd becomes "" (never throws). */
export function parseRatings(raw: unknown): Ratings {
  const out = emptyRatings();
  if (!raw || typeof raw !== "object") return out;
  const r = raw as Record<string, unknown>;
  for (const group of ["nfpa", "hmis"] as const) {
    const g = r[group];
    if (!g || typeof g !== "object") continue;
    for (const key of Object.keys(out[group]) as (keyof Ratings[typeof group])[]) {
      (out[group] as Record<string, string>)[key as string] = cleanValue((g as Record<string, unknown>)[key as string]);
    }
  }
  return out;
}

/** Existing catalog records have no `ratings`; they read as all empty. */
export const ratingsOf = (c: { ratings?: Ratings }): Ratings => parseRatings(c.ratings);

export const hasRatings = (r: Ratings | undefined): boolean =>
  !!r && [...Object.values(r.nfpa ?? {}), ...Object.values(r.hmis ?? {})].some((v) => typeof v === "string" && v.trim() !== "");

// ---- Extraction from SDS text ----

const WORD = String.raw`none|non[- ]?flammable|not\s+flammable|non[- ]?combustible|stable|unstable|slight|minimal|low|moderate|serious|severe|high|extreme`;
const SEP = String.raw`\s*(?:[:\-–=]|\bis\b)?\s*[-–]?\s*`;

/** Value after a label: a number 0-4 (optionally with a chronic "*"), else a printed word. Words are kept as written. */
function valueAfter(win: string, labels: string, opts: { chronic?: boolean } = {}): string {
  const num = new RegExp(String.raw`(?:${labels})(?:\s+hazard)?${SEP}\(?(?:(\*)\s?)?([0-4])(?!\d)(\s?\*)?`, "i").exec(win);
  if (num) return num[2] + (opts.chronic && (num[1] || num[3]) ? "*" : "");
  const word = new RegExp(String.raw`(?:${labels})(?:\s+hazard)?${SEP}(${WORD})(?![A-Za-z])`, "i").exec(win);
  return word ? word[1] : "";
}

/** Special hazard: a code such as OX or W printed in capitals, or a word like "None". */
function specialAfter(win: string): string {
  const re = new RegExp(String.raw`(?:special(?:\s+hazards?)?|specific\s+hazard)${SEP}([A-Za-z/]{1,12})(?![A-Za-z])`, "gi");
  for (const m of win.matchAll(re)) {
    const v = m[1];
    if (/^(?:OX|OXY|W|SA|COR|ACID|ALK|W\/OX)$/.test(v)) return v;
    if (/^none$/i.test(v)) return v;
  }
  return "";
}

function ppeAfter(win: string): string {
  const m = new RegExp(String.raw`(?:PPE|personal\s+protection(?:\s+index)?)${SEP}([A-Za-z])(?![A-Za-z])`, "i").exec(win);
  return m && /^[A-KX]$/.test(m[1]) ? m[1] : "";
}

const AS_SOLD = /as[- ]sold/i;
const AT_USE = /at[- ]use[- ]dilution|use[- ]dilution|product\s+at[- ]use|diluted\s+product|as\s+diluted/i;

/** The part of the sheet that holds as-sold ratings: cut the use-dilution part away (AC-3). */
function asSoldRegion(text: string): string {
  const sold = AS_SOLD.exec(text);
  const from = sold ? sold.index : 0;
  const rest = text.slice(from + (sold ? sold[0].length : 0));
  const use = AT_USE.exec(rest);
  if (!sold && use) return text.slice(0, from + use.index);
  return use ? rest.slice(0, use.index) : rest;
}

const LABEL = /\b(HMIS|NFPA)\b/gi;

/** Reads each chart label's own window (up to the next HMIS/NFPA label or 300 characters), first one with values wins. */
function windows(region: string, system: "HMIS" | "NFPA"): string[] {
  const marks = [...region.matchAll(LABEL)].map((m) => ({ i: m.index ?? 0, s: m[1].toUpperCase() }));
  const out: string[] = [];
  marks.forEach((m, k) => {
    if (m.s !== system) return;
    const next = marks.slice(k + 1).find((n) => n.s !== system);
    out.push(region.slice(m.i, Math.min(m.i + 300, next ? next.i : region.length)));
  });
  return out;
}

/** AC-2 to AC-7: as-sold NFPA and HMIS ratings from text. Missing, unreadable or unsure values stay "". */
export function ratingsFromText(rawText: string): Ratings {
  const out = emptyRatings();
  try {
    const region = asSoldRegion(rawText.replace(/\s+/g, " "));
    for (const w of windows(region, "NFPA")) {
      const v: NfpaRatings = {
        health: valueAfter(w, "health"),
        flammability: valueAfter(w, "flammability|fire"),
        instability: valueAfter(w, "instability|reactivity|stability"),
        special: specialAfter(w),
      };
      if (Object.values(v).some(Boolean)) {
        out.nfpa = v;
        break;
      }
    }
    for (const w of windows(region, "HMIS")) {
      const v: HmisRatings = {
        health: valueAfter(w, "health", { chronic: true }),
        flammability: valueAfter(w, "flammability"),
        physical: valueAfter(w, "physical(?:\\s+hazard)?"),
        ppe: ppeAfter(w),
      };
      if (Object.values(v).some(Boolean)) {
        out.hmis = v;
        break;
      }
    }
  } catch {
    /* keep whatever was filled in */
  }
  return out;
}
