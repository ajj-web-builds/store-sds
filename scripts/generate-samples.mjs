// Generates the generic sample catalog and sample SDS PDFs (AC-9).
// Run: npm run samples. Output is committed under data/samples/.
// Every PDF carries a visible "SAMPLE - NOT A REAL SDS" banner. No real store data.
import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "data", "samples");
const FIXED = "2026-01-01T00:00:00.000Z";
const PHONE = "1-800-555-0100";

const chemicals = [
  { id: "sample-all-purpose-cleaner", name: "Sample All-Purpose Cleaner", synonyms: ["multi surface spray", "counter cleaner"], manufacturer: "Example Cleaning Co.", revisionDate: "2025-03-14", category: "Cleaning", location: "Back room shelf A", signalWord: "WARNING", pictograms: ["GHS07"], hazardStatements: ["H319 Causes serious eye irritation."], firstAid: "Eyes: rinse with water for several minutes. Remove contact lenses if easy to do. Get medical advice if irritation continues.", ppe: "Safety glasses, gloves", pages: 2 },
  { id: "sample-bleach-sanitizer", name: "Sample Bleach Sanitizer", synonyms: ["sodium hypochlorite", "chlorine bleach"], manufacturer: "Example Chemical Supply", revisionDate: "2025-06-02", category: "Sanitizer", location: "Back room shelf B", signalWord: "DANGER", pictograms: ["GHS05", "GHS09"], hazardStatements: ["H314 Causes severe skin burns and eye damage.", "H400 Very toxic to aquatic life."], firstAid: "Skin: remove contaminated clothing and rinse with water for 15 minutes. Eyes: rinse for 15 minutes and call a poison center. Never mix with acids or ammonia.", ppe: "Splash goggles, chemical-resistant gloves, apron", ratings: {"nfpa": {"health": "3", "flammability": "0", "instability": "1", "special": "OX"}, "hmis": {"health": "3*", "flammability": "0", "physical": "1", "ppe": "B"}}, pages: 3 },
  { id: "sample-oven-degreaser", name: "Sample Oven Degreaser", synonyms: ["grill cleaner", "caustic degreaser"], manufacturer: "Example Kitchen Products", revisionDate: "2024-11-20", category: "Kitchen", location: "Kitchen cabinet", signalWord: "DANGER", pictograms: ["GHS05"], hazardStatements: ["H290 May be corrosive to metals.", "H314 Causes severe skin burns and eye damage."], firstAid: "Rinse skin and eyes with water for at least 15 minutes. Do not induce vomiting if swallowed. Call a poison center right away.", ppe: "Face shield, long gloves, apron", pages: 2 },
  { id: "sample-glass-cleaner", name: "Sample Glass Cleaner", synonyms: ["window spray"], manufacturer: "Example Cleaning Co.", revisionDate: "2025-01-09", category: "Cleaning", location: "Front counter cabinet", signalWord: "WARNING", pictograms: ["GHS07"], hazardStatements: ["H319 Causes serious eye irritation."], firstAid: "Eyes: rinse with water for several minutes. Get medical advice if irritation continues.", ppe: "Safety glasses", pages: 1 },
  { id: "sample-floor-degreaser", name: "Sample Floor Degreaser", synonyms: ["floor cleaner concentrate"], manufacturer: "Example Facility Care", revisionDate: "2025-08-18", category: "Floor care", location: "Janitor closet", signalWord: "DANGER", pictograms: ["GHS05", "GHS07"], hazardStatements: ["H318 Causes serious eye damage.", "H315 Causes skin irritation."], firstAid: "Eyes: rinse cautiously with water for several minutes and call a poison center. Skin: wash with soap and water.", ppe: "Goggles, gloves, non-slip shoes", pages: 2 },
  { id: "sample-propane-cylinder", name: "Sample Propane Cylinder", synonyms: ["LPG", "fuel gas"], manufacturer: "Example Gas Works", revisionDate: "2024-09-30", category: "Fuel and gas", location: "Outdoor cage", signalWord: "DANGER", pictograms: ["GHS02", "GHS04"], hazardStatements: ["H220 Extremely flammable gas.", "H280 Contains gas under pressure; may explode if heated."], firstAid: "Inhalation: move to fresh air. Frostbite: warm the area with lukewarm water and get medical help. Keep away from ignition sources.", ppe: "Safety glasses, leather gloves", pages: 3 },
  { id: "sample-drain-opener", name: "Sample Drain Opener", synonyms: ["drain cleaner", "lye"], manufacturer: "Example Plumbing Supply", revisionDate: "2025-04-11", category: "Maintenance", location: "Maintenance closet", signalWord: "DANGER", pictograms: ["GHS05", "GHS06"], hazardStatements: ["H301 Toxic if swallowed.", "H314 Causes severe skin burns and eye damage."], firstAid: "Swallowed: rinse mouth, do not induce vomiting, call a poison center. Skin and eyes: rinse with water for 15 minutes.", ppe: "Goggles, face shield, heavy gloves", pages: 2 },
  { id: "sample-hand-soap", name: "Sample Hand Soap", synonyms: ["liquid soap"], manufacturer: "Example Hygiene Co.", revisionDate: "2025-02-27", category: "Hygiene", location: "Restroom supply shelf", signalWord: null, pictograms: [], hazardStatements: ["Not classified as hazardous under GHS."], firstAid: "Eyes: rinse with water. If swallowed, rinse mouth and drink water.", ppe: "None required", ratings: {"nfpa": {"health": "None", "flammability": "Non-flammable", "instability": "Stable", "special": "None"}, "hmis": {"health": "", "flammability": "", "physical": "", "ppe": ""}}, pages: 1 },
].map((c) => ({
  ...c,
  pdfKey: `${c.id}.pdf`,
  emergencyPhone: PHONE,
  source: "sample",
  sourceUrl: null,
  status: "active",
  createdAt: FIXED,
  updatedAt: FIXED,
  updatedBy: "sample-generator",
}));

function wrap(text, font, size, width) {
  const lines = [];
  let line = "";
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(next, size) > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

async function makePdf(c) {
  const doc = await PDFDocument.create();
  doc.setTitle(`SAMPLE SDS - ${c.name}`);
  doc.setProducer("store-sds sample generator");
  doc.setCreationDate(new Date(FIXED));
  doc.setModificationDate(new Date(FIXED));
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const sections = [
    ["Section 1. Identification", `Product name: ${c.name}. Manufacturer: ${c.manufacturer}. Emergency phone: ${c.emergencyPhone}. Recommended use: ${c.category}.`],
    ["Section 2. Hazard identification", `Signal word: ${c.signalWord ?? "none"}. ${c.hazardStatements.join(" ")} Pictograms: ${c.pictograms.join(", ") || "none"}.`],
    ["Section 3. Composition", "Generic sample composition. Water and generic active ingredients. This is invented data for software testing."],
    ["Section 4. First-aid measures", c.firstAid],
    ["Section 5. Fire-fighting measures", "Use water spray, foam, dry chemical or carbon dioxide as suitable. Wear self-contained breathing apparatus."],
    ["Section 6. Accidental release", "Wear protective equipment. Contain the spill, absorb with inert material and place in a suitable container."],
    ["Section 7. Handling and storage", "Keep container closed. Store in a cool, dry, ventilated area away from incompatible materials."],
    ["Section 8. Exposure controls and PPE", c.ppe],
    ["Section 9. Physical properties", "Appearance and odor vary. Sample values only."],
    ["Section 10. Stability and reactivity", "Stable under normal conditions. Do not mix with other chemicals."],
    ["Section 11. Toxicology", "Sample text. No real test data."],
    ["Section 12. Ecology", "Sample text. Avoid release to the environment."],
    ["Section 13. Disposal", "Dispose of according to local, state and federal rules."],
    ["Section 14. Transport", "Sample text. Check current shipping rules."],
    ["Section 15. Regulatory", "Sample text. OSHA Hazard Communication Standard (29 CFR 1910.1200) format."],
    ["Section 16. Other", `Revision date: ${c.revisionDate}. SAMPLE - NOT A REAL SDS.`],
  ];
  const W = 612, H = 792, M = 50;
  const perPage = Math.ceil(sections.length / c.pages);
  for (let p = 0; p < c.pages; p++) {
    const page = doc.addPage([W, H]);
    page.drawRectangle({ x: 0, y: H - 40, width: W, height: 40, color: rgb(1, 0.84, 0) });
    page.drawText("SAMPLE - NOT A REAL SDS", { x: M, y: H - 27, size: 16, font: bold, color: rgb(0, 0, 0) });
    let y = H - 80;
    page.drawText(`Safety Data Sheet: ${c.name}`, { x: M, y, size: 18, font: bold });
    y -= 18;
    page.drawText(`${c.manufacturer}  |  Revision ${c.revisionDate}  |  Page ${p + 1} of ${c.pages}`, { x: M, y, size: 10, font });
    y -= 30;
    for (const [title, body] of sections.slice(p * perPage, (p + 1) * perPage)) {
      page.drawText(title, { x: M, y, size: 12, font: bold });
      y -= 16;
      for (const line of wrap(body, font, 10, W - 2 * M)) {
        page.drawText(line, { x: M, y, size: 10, font });
        y -= 14;
      }
      y -= 14;
    }
  }
  return doc.save({ useObjectStreams: false });
}

await mkdir(path.join(outDir, "pdfs"), { recursive: true });
for (const c of chemicals) {
  const bytes = await makePdf(c);
  c.pdfSha256 = createHash("sha256").update(bytes).digest("hex");
  await writeFile(path.join(outDir, "pdfs", c.pdfKey), bytes);
}
const catalog = {
  version: 1,
  settings: { siteName: "Sample Store", emergencyNumbers: [{ label: "Poison Control", phone: "1-800-222-1222" }, { label: "Sample emergency line", phone: PHONE }] },
  chemicals,
  changeLog: [],
};
await writeFile(path.join(outDir, "catalog.json"), JSON.stringify(catalog, null, 2) + "\n");
console.log(`Wrote ${chemicals.length} sample chemicals to data/samples`);
