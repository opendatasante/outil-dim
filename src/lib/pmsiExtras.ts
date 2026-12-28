import fs from "node:fs";
import path from "node:path";

export interface CmaCcamItem {
  code: string;
  code7: string;
  label: string;
  liste: string;
}

export interface FgErrorItem {
  code: string;
  label: string;
  severity: string;
  blocking: boolean;
}

export interface CsarCsarrMap {
  code: string;
  label: string;
  intervenants: string[];
  comment: string;
}

export interface CsarPonderation {
  coll: string;
  intervenant: string;
  points: number;
  modTps: boolean;
  modL1: boolean;
  modL2: boolean;
  modL3: boolean;
}

export interface CsarModFlags {
  temps: boolean;
  L1: boolean;
  L2: boolean;
  L3: boolean;
  coll: boolean;
  pp: boolean;
  tech: string[];
  nivTech: boolean;
}

export interface CsarChapter {
  code: string;
  label: string;
}

export interface CsarIntervenantRef {
  code: string;
  label: string;
  actsCount: number;
}

export interface CsarModTranscode {
  type: string;
  csarrCode: string;
  csarrLabel: string;
  csarCode: string;
  csarLabel: string;
}

export interface CsarGnRef {
  code: string;
  label: string;
  actsCount: number;
}

export interface CsarModulateurRef {
  type: string;
  variable: string;
  modalite: string;
  niveau: string;
  label: string;
  pond: number | null;
  majInd: number | null;
  majColl: number | null;
}

import type { CsarGnSpeRule } from "./csarLogic";
export type { CsarGnSpeRule };
export { evaluateActGnSpe } from "./csarLogic";

export interface CsarAct {
  code: string;
  chapter: string;
  type: string;
  label: string;
  coll: string;
  comment: string;
  definition: string;
  cif: string;
  description: string;
  related: string[];
  exclusions: string[];
  mods: CsarModFlags;
  intervenants: string[];
  csarr: CsarCsarrMap[];
  ponderations: CsarPonderation[];
  gnSpe: string[];
  gnSpeRules?: CsarGnSpeRule[];
  note2027: string;
}

export interface CsarBundle {
  source: string;
  deadlineCsarr: string;
  actsCount: number;
  chapters: CsarChapter[];
  intervenantsList: CsarIntervenantRef[];
  acts: CsarAct[];
  intervenants: { csar: string; csarr: string }[];
  modulateurs: CsarModulateurRef[];
  modulateursTranscodage: CsarModTranscode[];
}

export interface GnTestRow {
  cm: string;
  order: number;
  test1: string;
  test2: string;
  gnLabel: string;
  gn: string;
}

export interface GrThresholdRow {
  gn: string;
  label: string;
  hcSpe: boolean;
  hcGlob: boolean;
  hcAutres: boolean;
  hcPed: boolean;
  hcSeuilSejourSpe: number | null;
  hcSeuilJourSpe: number | null;
  hcSeuilSejourGlob: number | null;
  hcSeuilJourGlob: number | null;
  htpTresIntense: boolean;
  htpIntense: boolean;
  htpModeree: boolean;
  htpIndiff: boolean;
  htpPed: boolean;
  htpSeuilBas: number | null;
  htpSeuilHaut: number | null;
}

export interface GlRuleRow {
  gr: string;
  age: Record<string, string>;
  cog: Record<string, string>;
  phy: Record<string, string>;
  chir: Record<string, string>;
  combined: boolean;
  nbLevels: number;
}

export interface GmeRefBundle {
  source: string;
  gnTests: GnTestRow[];
  grThresholds: GrThresholdRow[];
  glRules: GlRuleRow[];
  speActsCountByGn: Record<string, number>;
  speActsByGn: Record<string, string[]>;
}

const DATA_DIR = path.join(process.cwd(), "data", "generated");

let cachedCcam: CmaCcamItem[] | null = null;
let cachedFg: FgErrorItem[] | null = null;
let cachedCsar: CsarBundle | null = null;
let cachedGme: GmeRefBundle | null = null;

export function getCmaCcamList(): CmaCcamItem[] {
  if (cachedCcam) return cachedCcam;
  const data = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "cma_ccam.json"), "utf8"),
  ) as { items: CmaCcamItem[] };
  cachedCcam = data.items;
  return cachedCcam;
}

export function getFgErrors(): FgErrorItem[] {
  if (cachedFg) return cachedFg;
  const data = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "fg_errors.json"), "utf8"),
  ) as { items: FgErrorItem[] };
  cachedFg = data.items;
  return cachedFg;
}

export function getCsarBundle(): CsarBundle {
  if (cachedCsar) return cachedCsar;
  cachedCsar = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "csar_ref.json"), "utf8"),
  ) as CsarBundle;
  return cachedCsar;
}

export function getGmeRefBundle(): GmeRefBundle {
  if (cachedGme) return cachedGme;
  cachedGme = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "gme_ref.json"), "utf8"),
  ) as GmeRefBundle;
  return cachedGme;
}
