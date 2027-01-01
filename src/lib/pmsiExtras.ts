import fs from "node:fs";
import path from "node:path";
import type { CimSubdivisionRule } from "./cimSubdivisions";
import { normSearch } from "./normalize";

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
import type { GnThresholdRef } from "./rhsTypes";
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
  hcComment?: string;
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

export interface CsarHistoryVersion {
  id: string;
  family: "csar" | "csarr";
  label: string;
  date: string;
  format: string;
  count: number;
}

export interface CsarHistoryNote {
  title: string;
  items: string[];
}

export interface CsarHistoryCodeItem {
  code: string;
  chapter: string;
  label: string;
}

export interface CsarHistoryLabelDiff {
  code: string;
  chapter: string;
  before: string;
  after: string;
}

export interface CsarHistoryIntervenantDiff {
  code: string;
  chapter: string;
  label: string;
  added: { code: string; label: string }[];
  removed: { code: string; label: string }[];
}

export interface CsarHistoryTagDiff {
  code: string;
  chapter: string;
  label: string;
  added: string[];
  removed: string[];
}

export interface CsarHistoryValidityOrExcl {
  code: string;
  chapter: string;
  label: string;
  before?: string;
  after: string;
  kind: "exclusion" | "fin_validite";
}

export interface CsarHistoryTranscodeMod {
  code: string;
  chapter: string;
  label: string;
  detail: string;
}

export interface CsarHistoryTransition {
  id: string;
  family: "csar" | "csarr";
  fromLabel: string;
  toLabel: string;
  sourceComparison: string;
  methodNote: string;
  summary: {
    added: number;
    removed: number;
    labelChanged: number;
    intervenantChanged: number;
    modChanged: number;
    relatedChanged: number;
    validityOrExclusion: number;
    transcodageModAdded: number;
    transcodagePairsDelta: number;
  };
  officialNotes: CsarHistoryNote[];
  added: CsarHistoryCodeItem[];
  removed: CsarHistoryCodeItem[];
  labelChanged: CsarHistoryLabelDiff[];
  intervenantChanged: CsarHistoryIntervenantDiff[];
  modChanged: CsarHistoryTagDiff[];
  relatedChanged: CsarHistoryTagDiff[];
  validityOrExclusion: CsarHistoryValidityOrExcl[];
  transcodageModAdded: CsarHistoryTranscodeMod[];
}

export interface CsarHistoryData {
  generatedAt: string;
  directory: string;
  versions: CsarHistoryVersion[];
  transitions: CsarHistoryTransition[];
}

let cachedCsarHistory: CsarHistoryData | null = null;

export function getCsarHistory(): CsarHistoryData {
  if (cachedCsarHistory) return cachedCsarHistory;
  const p = path.join(DATA_DIR, "csar_history.json");
  if (!fs.existsSync(p)) {
    return { generatedAt: "", directory: "data/input/CSARR-CSAR/", versions: [], transitions: [] };
  }
  cachedCsarHistory = JSON.parse(fs.readFileSync(p, "utf8")) as CsarHistoryData;
  return cachedCsarHistory;
}

export function getGmeRefBundle(): GmeRefBundle {
  if (cachedGme) return cachedGme;
  cachedGme = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "gme_ref.json"), "utf8"),
  ) as GmeRefBundle;
  return cachedGme;
}

const REF_DIR = path.join(process.cwd(), "data", "referentiels");

export interface CcamSearchEntry {
  code: string;
  code7: string;
  phase: string;
  label: string;
  isCma: boolean;
}

interface CcamIndexedEntry extends CcamSearchEntry {
  normLabel: string;
  normCode: string;
}

export interface OfficialGmeMeta {
  cm: Record<string, string>;
  hcCommentsByGn: Record<string, string>;
}

let cachedSubdivisions: CimSubdivisionRule[] | null = null;
let cachedCcamMap: Map<string, CcamIndexedEntry> | null = null;
let cachedCcamList: CcamIndexedEntry[] | null = null;
let cachedOfficialGmeMeta: OfficialGmeMeta | null = null;

export function getCimSubdivisions(): CimSubdivisionRule[] {
  if (cachedSubdivisions) return cachedSubdivisions;
  const p = path.join(REF_DIR, "ref_cim10_2027_subdivisions.json");
  if (!fs.existsSync(p)) return [];
  cachedSubdivisions = JSON.parse(fs.readFileSync(p, "utf8")) as CimSubdivisionRule[];
  return cachedSubdivisions;
}

function loadCcam2026(): { map: Map<string, CcamIndexedEntry>; list: CcamIndexedEntry[] } {
  if (cachedCcamMap && cachedCcamList) return { map: cachedCcamMap, list: cachedCcamList };
  const p = path.join(REF_DIR, "ref_ccam_2026.json");
  if (!fs.existsSync(p)) {
    cachedCcamMap = new Map();
    cachedCcamList = [];
    return { map: cachedCcamMap, list: cachedCcamList };
  }
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as Record<string, string>;
  const cmaSet = new Set(getCmaCcamList().map((i) => i.code7));
  const map = new Map<string, CcamIndexedEntry>();
  const list: CcamIndexedEntry[] = [];
  for (const [code, label] of Object.entries(raw)) {
    const cleanCode = code.trim().toUpperCase();
    const dashIdx = cleanCode.indexOf("-");
    const code7 = dashIdx >= 0 ? cleanCode.slice(0, dashIdx) : cleanCode;
    const phase = dashIdx >= 0 ? cleanCode.slice(dashIdx + 1) : "";
    const entry: CcamIndexedEntry = {
      code: cleanCode,
      code7,
      phase,
      label: String(label || "").trim(),
      isCma: cmaSet.has(code7),
      normCode: cleanCode.toLowerCase(),
      normLabel: normSearch(String(label || "")),
    };
    map.set(cleanCode, entry);
    list.push(entry);
  }
  list.sort((a, b) => a.code.localeCompare(b.code));
  cachedCcamMap = map;
  cachedCcamList = list;
  return { map, list };
}

export function getCcam2026Map(): Map<string, CcamIndexedEntry> {
  return loadCcam2026().map;
}

export function searchCcam2026(params: {
  q?: string;
  includePhases?: boolean;
  cmaOnly?: boolean;
  limit?: number;
  offset?: number;
}): {
  total: number;
  totalCatalog: number;
  baseCount: number;
  phaseCount: number;
  cmaCount: number;
  results: CcamSearchEntry[];
} {
  const { list } = loadCcam2026();
  const qRaw = (params.q || "").trim();
  const qNorm = normSearch(qRaw);
  const qCode = qRaw.replace(/\s+/g, "").toLowerCase();
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const includePhases = Boolean(params.includePhases);
  const cmaOnly = Boolean(params.cmaOnly);
  const limit = Math.min(Math.max(params.limit || 50, 1), 150);
  const offset = Math.max(params.offset || 0, 0);

  let baseCount = 0;
  let phaseCount = 0;
  let cmaCount = 0;
  const matched: { item: CcamIndexedEntry; score: number }[] = [];

  for (const item of list) {
    if (item.phase) phaseCount += 1;
    else baseCount += 1;
    if (!item.phase && item.isCma) cmaCount += 1;

    if (!includePhases && item.phase) continue;
    if (cmaOnly && !item.isCma) continue;

    if (!qRaw) {
      matched.push({ item, score: 1 });
      continue;
    }

    let score = 0;
    if (item.normCode === qCode || item.code7.toLowerCase() === qCode) {
      score = item.phase ? 950 : 1000;
    } else if (item.normCode.startsWith(qCode)) {
      score = item.phase ? 750 : 800;
    } else if (tokens.length > 0 && tokens.every((t) => item.normLabel.includes(t) || item.normCode.includes(t))) {
      score = item.normLabel.startsWith(qNorm) ? 400 : 200;
    } else {
      continue;
    }
    matched.push({ item, score });
  }

  if (qRaw) {
    matched.sort((a, b) => b.score - a.score || a.item.code.localeCompare(b.item.code));
  }

  return {
    total: matched.length,
    totalCatalog: list.length,
    baseCount,
    phaseCount,
    cmaCount,
    results: matched.slice(offset, offset + limit).map(({ item }) => ({
      code: item.code,
      code7: item.code7,
      phase: item.phase,
      label: item.label,
      isCma: item.isCma,
    })),
  };
}

export function getOfficialGmeMeta(): OfficialGmeMeta {
  if (cachedOfficialGmeMeta) return cachedOfficialGmeMeta;
  const p = path.join(REF_DIR, "ref_gme_2026.json");
  if (!fs.existsSync(p)) {
    cachedOfficialGmeMeta = { cm: {}, hcCommentsByGn: {} };
    return cachedOfficialGmeMeta;
  }
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
    cm?: Record<string, string>;
    seuils_hc?: Record<string, { commentaire?: string }>;
  };
  const hcCommentsByGn: Record<string, string> = {};
  for (const [gn, row] of Object.entries(raw.seuils_hc || {})) {
    const c = (row?.commentaire || "").trim();
    if (c) hcCommentsByGn[gn] = c;
  }
  cachedOfficialGmeMeta = { cm: raw.cm || {}, hcCommentsByGn };
  return cachedOfficialGmeMeta;
}

let cachedGnThresholds: Record<string, GnThresholdRef> | null = null;

export function getGnThresholdsMap(): Record<string, GnThresholdRef> {
  if (cachedGnThresholds) return cachedGnThresholds;
  const p = path.join(REF_DIR, "ref_gme_2026.json");
  if (!fs.existsSync(p)) {
    cachedGnThresholds = {};
    return cachedGnThresholds;
  }
  const raw = JSON.parse(fs.readFileSync(p, "utf8")) as {
    gn?: Record<string, string>;
    seuils_hc?: Record<
      string,
      {
        P?: boolean;
        S?: boolean;
        T?: boolean;
        U?: boolean;
        seuil_sej_spe?: number | null;
        seuil_jour_spe?: number | null;
        seuil_sej_glob?: number | null;
        seuil_jour_glob?: number | null;
        commentaire?: string;
      }
    >;
    seuils_hdj?: Record<
      string,
      {
        H?: boolean;
        I?: boolean;
        J?: boolean;
        K?: boolean;
        L?: boolean;
        seuil_haut?: number | null;
        seuil_bas?: number | null;
      }
    >;
  };

  const out: Record<string, GnThresholdRef> = {};
  const allGns = new Set([
    ...Object.keys(raw.gn || {}),
    ...Object.keys(raw.seuils_hc || {}),
    ...Object.keys(raw.seuils_hdj || {}),
  ]);
  for (const gn of allGns) {
    const hcRow = raw.seuils_hc?.[gn];
    const hdjRow = raw.seuils_hdj?.[gn];
    out[gn] = {
      gn,
      label: raw.gn?.[gn],
      hc: hcRow
        ? {
            P: Boolean(hcRow.P),
            S: Boolean(hcRow.S),
            T: Boolean(hcRow.T),
            U: Boolean(hcRow.U),
            seuilSejSpe: typeof hcRow.seuil_sej_spe === "number" ? hcRow.seuil_sej_spe : null,
            seuilJourSpe: typeof hcRow.seuil_jour_spe === "number" ? hcRow.seuil_jour_spe : null,
            seuilSejGlob: typeof hcRow.seuil_sej_glob === "number" ? hcRow.seuil_sej_glob : null,
            seuilJourGlob: typeof hcRow.seuil_jour_glob === "number" ? hcRow.seuil_jour_glob : null,
            commentaire: (hcRow.commentaire || "").trim() || undefined,
          }
        : null,
      hdj: hdjRow
        ? {
            H: Boolean(hdjRow.H),
            I: Boolean(hdjRow.I),
            J: Boolean(hdjRow.J),
            K: Boolean(hdjRow.K),
            L: Boolean(hdjRow.L),
            seuilHaut: typeof hdjRow.seuil_haut === "number" ? hdjRow.seuil_haut : null,
            seuilBas: typeof hdjRow.seuil_bas === "number" ? hdjRow.seuil_bas : null,
          }
        : null,
    };
  }
  cachedGnThresholds = out;
  return cachedGnThresholds;
}
