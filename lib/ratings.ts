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

/**
 * Places where as-sold ratings may sit (AC-3). Each "as sold" heading opens a region that ends at the next use-dilution
 * heading, so those words in an earlier section only cut their own region. If the ratings labels have no as-sold heading
 * in front of them, the whole sheet is used, cut at a use-dilution heading that follows the first label.
 */
function asSoldRegions(text: string): string[] {
  const out: string[] = [];
  for (const sold of text.matchAll(new RegExp(AS_SOLD.source, "gi"))) {
    const rest = text.slice((sold.index ?? 0) + sold[0].length);
    const use = AT_USE.exec(rest);
    out.push(use ? rest.slice(0, use.index) : rest);
  }
  const idx = text.search(/\b(?:HMIS|NFPA)\b/i);
  const at = idx < 0 ? text.length : idx;
  // Only words in the same section as the first ratings label count; an earlier section's headings do not.
  let before = text.slice(Math.max(0, at - 200), at);
  const sections = [...before.matchAll(/\bsection\s+\d+/gi)];
  if (sections.length) before = before.slice((sections[sections.length - 1].index ?? 0));
  const lastUse = [...before.matchAll(new RegExp(AT_USE.source, "gi"))].pop();
  const lastSold = [...before.matchAll(new RegExp(AS_SOLD.source, "gi"))].pop();
  const belongsToUse = !!lastUse && (!lastSold || (lastUse.index ?? 0) > (lastSold.index ?? 0));
  if (!belongsToUse) {
    const after = text.slice(at);
    const use = AT_USE.exec(after);
    out.push(use ? text.slice(0, at + use.index) : text);
  }
  return out;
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

// Grouped charts: some sheets print the labels first and the numbers together afterwards, e.g.
// "Flammability Health Instability 2 0 0" (NFPA) and "FLAMMABILITY PHYSICAL HAZARD HEALTH 0 0 2*" (HMIS).
const G_LABEL = String.raw`(flammability|health|instability|physical(?:\s+hazards?)?)`;
const G_VAL = String.raw`([0-4]\*?)(?![\d.])`;
const SPECIAL_CODE = String.raw`(?:\s+(OX|OXY|W|SA|COR|ACID|ALK))(?![A-Za-z])`;

/** First grouped chart of the given system, in the order it appears. The first one is the as-sold chart. */
function groupedChart(text: string, system: "NFPA" | "HMIS"): Record<string, string> | null {
  const re = new RegExp(`\\b${G_LABEL}\\s+${G_LABEL}\\s+${G_LABEL}\\s+${G_VAL}\\s+${G_VAL}\\s+${G_VAL}(${SPECIAL_CODE})?`, "gi");
  for (const m of text.matchAll(re)) {
    const labels = [m[1], m[2], m[3]].map((l) => l.toLowerCase().replace(/\s+.*/, ""));
    if (new Set(labels).size !== 3) continue;
    const isHmis = labels.includes("physical");
    if (isHmis !== (system === "HMIS") || (!isHmis && !labels.includes("instability"))) continue;
    const vals = [m[4], m[5], m[6]];
    const out: Record<string, string> = {};
    if (system === "NFPA") {
      // The printed NFPA labels read "Flammability Health Instability", but the numbers follow as health, flammability, instability.
      out.health = vals[0].replace(/\*/g, "");
      out.flammability = vals[1].replace(/\*/g, "");
      out.instability = vals[2].replace(/\*/g, "");
      out.special = m[8] && m[8] === m[8].toUpperCase() ? m[8] : "";
    } else {
      labels.forEach((l, i) => {
        out[l] = l !== "health" ? vals[i].replace(/\*/g, "") : vals[i];
      });
    }
    return out;
  }
  return null;
}

/** AC-2 to AC-7: as-sold NFPA and HMIS ratings from text. Missing, unreadable or unsure values stay "". */
export function ratingsFromText(rawText: string): Ratings {
  const out = emptyRatings();
  try {
    const flat = rawText.replace(/\s+/g, " ");
    const gn = groupedChart(flat, "NFPA");
    if (gn) out.nfpa = { health: gn.health, flammability: gn.flammability, instability: gn.instability, special: gn.special };
    const gh = groupedChart(flat, "HMIS");
    if (gh) out.hmis = { health: gh.health, flammability: gh.flammability, physical: gh.physical, ppe: "" };
    if (gn && gh) return out;
    const regions = asSoldRegions(flat);
    for (const w of gn ? [] : regions.flatMap((r) => windows(r, "NFPA"))) {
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
    for (const w of gh ? [] : regions.flatMap((r) => windows(r, "HMIS"))) {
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
