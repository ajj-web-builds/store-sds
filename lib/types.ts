import type { Ratings } from "@/lib/ratings";

export type SignalWord = "DANGER" | "WARNING" | "NONE" | null;

export type Chemical = {
  id: string;
  name: string;
  synonyms: string[];
  manufacturer: string;
  revisionDate: string;
  category: string;
  location: string;
  signalWord: SignalWord;
  pictograms: string[];
  hazardStatements: string[];
  firstAid: string;
  emergencyPhone: string;
  ppe: string;
  /** NFPA and HMIS ratings as sold. Absent on records saved before issue #12. */
  ratings?: Ratings;
  pdfKey: string;
  pdfSha256: string;
  source: "sample" | "upload" | "web";
  sourceUrl: string | null;
  status: "active" | "archived";
  createdAt: string;
  updatedAt: string;
  updatedBy: string;
};

export type EmergencyNumber = { label: string; phone: string };

export type Catalog = {
  version: number;
  settings: { siteName: string; emergencyNumbers: EmergencyNumber[] };
  chemicals: Chemical[];
  changeLog: { at: string; by: string; chemicalId: string; action: string }[];
};
