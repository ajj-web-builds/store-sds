import { hasRatings, ratingsOf } from "@/lib/ratings";
import type { Ratings } from "@/lib/ratings";

const NAVY = "#0B1B3A";
const short = (v: string) => (v && v.length <= 3 ? v : v ? "–" : "");
const level = (v: string) => (/^[0-4]/.test(v) ? Number(v[0]) : null);

/** NFPA 704 diamond: health (blue, left), flammability (red, top), instability (yellow, right), special (white, bottom). */
function Diamond({ nfpa }: { nfpa: Ratings["nfpa"] }) {
  const cells: { points: string; fill: string; text: string; x: number; y: number; v: string }[] = [
    { points: "100,4 148,52 100,100 52,52", fill: "#d62718", text: "#ffffff", x: 100, y: 52, v: nfpa.flammability },
    { points: "4,100 52,52 100,100 52,148", fill: "#0057b8", text: "#ffffff", x: 52, y: 100, v: nfpa.health },
    { points: "196,100 148,52 100,100 148,148", fill: "#FFD500", text: NAVY, x: 148, y: 100, v: nfpa.instability },
    { points: "100,196 52,148 100,100 148,148", fill: "#ffffff", text: NAVY, x: 100, y: 148, v: nfpa.special },
  ];
  return (
    <svg viewBox="0 0 200 200" className="size-40 shrink-0" aria-hidden="true" focusable="false">
      {cells.map((c) => (
        <g key={c.points}>
          <polygon points={c.points} fill={c.fill} stroke={NAVY} strokeWidth="3" />
          <text x={c.x} y={c.y} textAnchor="middle" dominantBaseline="central" fontSize="26" fontWeight="900" fill={c.text}>{short(c.v)}</text>
        </g>
      ))}
    </svg>
  );
}

const NFPA_ROWS: [keyof Ratings["nfpa"], string, string][] = [
  ["health", "Health", "#0057b8"],
  ["flammability", "Flammability", "#d62718"],
  ["instability", "Instability", "#FFD500"],
  ["special", "Special hazard", "#ffffff"],
];
const HMIS_ROWS: [keyof Ratings["hmis"], string, string][] = [
  ["health", "Health", "#0057b8"],
  ["flammability", "Flammability", "#d62718"],
  ["physical", "Physical hazard", "#c2410c"],
  ["ppe", "PPE", "#ffffff"],
];

function Swatch({ color }: { color: string }) {
  return <span aria-hidden="true" style={{ backgroundColor: color }} className="inline-block size-4 shrink-0 border-2 border-[#0B1B3A]" />;
}

/** AC-8: NFPA diamond and HMIS III bars with the numbers also as text. Renders nothing when no rating is saved. */
export function RatingsBlock({ ratings }: { ratings?: Ratings }) {
  if (!hasRatings(ratings)) return null;
  const { nfpa, hmis } = ratingsOf({ ratings });
  return (
    <section aria-labelledby="ratings-h" data-testid="ratings" className="mt-4 min-w-0">
      <h3 id="ratings-h" className="text-xl font-black uppercase">NFPA and HMIS III ratings</h3>
      <p className="text-sm">As sold, from the safety data sheet. 0 is least hazard, 4 is most.</p>
      <div className="mt-3 flex min-w-0 flex-col gap-6 sm:flex-row sm:flex-wrap">
        <div className="flex w-full min-w-0 flex-col items-start gap-3 min-[480px]:w-auto min-[480px]:flex-row min-[480px]:items-center min-[480px]:gap-4">
          <Diamond nfpa={nfpa} />
          <div className="w-full min-w-0">
            <h4 className="font-black uppercase">NFPA 704</h4>
            <dl className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
              {NFPA_ROWS.map(([k, label, color]) => (
                <div key={k} className="contents">
                  <dt className="flex items-center gap-2"><Swatch color={color} />{label}</dt>
                  <dd className="min-w-0 break-words font-black">{nfpa[k] || "Not listed"}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        <div className="min-w-0 flex-1 sm:min-w-64">
          <h4 className="font-black uppercase">HMIS III</h4>
          <dl className="flex flex-col gap-2">
            {HMIS_ROWS.map(([k, label, color]) => {
              const v = hmis[k];
              const n = k === "ppe" ? null : level(v);
              return (
                <div key={k} className="flex min-w-0 items-center gap-3">
                  <dt className="w-32 shrink-0 font-bold">{label}</dt>
                  <dd className="flex min-w-0 flex-1 items-center gap-2">
                    {k !== "ppe" && (
                      <span aria-hidden="true" className="relative h-6 min-w-0 flex-1 border-2 border-[#0B1B3A] bg-[#e5e9f2]">
                        <span style={{ width: `${((n ?? 0) / 4) * 100}%`, backgroundColor: color }} className="absolute inset-y-0 left-0" />
                      </span>
                    )}
                    <span className="min-w-8 break-words font-black">{v || "Not listed"}</span>
                  </dd>
                </div>
              );
            })}
          </dl>
        </div>
      </div>
    </section>
  );
}
