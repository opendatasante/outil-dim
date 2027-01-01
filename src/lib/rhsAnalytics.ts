import { calcAgeYears, diffDaysIso } from "./rhsParser";
import { computeGmtValuation, type GmtRow } from "./smrCalc";
import type {
  AvqBreakdownSummary,
  AvqItemDistribution,
  AvqItemKey,
  DiagRankRow,
  DistributionRow,
  DmsStats,
  IssueSeverity,
  RhsCodeRefMap,
  RhsDashboardSummary,
  RhsIssue,
  RhsParseResult,
  RhsRecord,
  RhsStay,
  RuleSummaryRow,
  WeekdayStat,
  WeeklyActivityPoint,
} from "./rhsTypes";

export interface TarifsLookup {
  dafByGmt: Record<string, GmtRow>;
  oqnByGmt: Record<string, GmtRow>;
}

const RULE_META: Record<
  string,
  { label: string; category: RhsIssue["category"]; severity: IssueSeverity; description: string }
> = {
  FORMAT_LINE: {
    label: "Ligne RHS mal formée",
    category: "Format",
    severity: "critique",
    description: "Longueur de ligne inférieure à l'en-tête minimal SMR fixe (119 caractères).",
  },
  INVALID_DATES: {
    label: "Dates incohérentes ou invalides",
    category: "Format",
    severity: "critique",
    description: "Date d'entrée absente/invalide ou date de sortie antérieure à la date d'entrée.",
  },
  DUPLICATE_WEEK: {
    label: "Doublon de semaine RHS",
    category: "Format",
    severity: "critique",
    description: "Deux enregistrements RHS portent le même couple (numéro de séjour, semaine ISO).",
  },
  MISSING_MMP: {
    label: "MMP absente",
    category: "Exhaustivité",
    severity: "critique",
    description: "La manifestation morbide principale (MMP) est obligatoire dans chaque RHS SMR.",
  },
  MISSING_FPPC: {
    label: "FPPC absente",
    category: "Exhaustivité",
    severity: "alerte",
    description: "La finalité principale de prise en charge (FPPC, ex. Z50.1) doit être renseignée.",
  },
  PRESENCE_EMPTY: {
    label: "Indicateurs de présence vides / invalides",
    category: "Exhaustivité",
    severity: "alerte",
    description: "Aucun jour de présence (lundi–dimanche) valide détecté sur la semaine.",
  },
  AVQ_INVALID: {
    label: "Scores AVQ incomplets ou hors bornes",
    category: "Actes & AVQ",
    severity: "alerte",
    description: "En hospitalisation complète, les 6 items AVQ doivent être cotés de 1 à 4.",
  },
  ERROR_GME: {
    label: "Erreur de groupage FG / GME 90xx",
    category: "Cohérence GME",
    severity: "critique",
    description: "Code retour d'erreur de fonction groupage présent ou groupage en anomalie (CM 90).",
  },
  GN2303_SEV2: {
    label: "GN 2303 avec sévérité 2 impossible",
    category: "Cohérence GME",
    severity: "critique",
    description: "En soins palliatifs (GN 2303 / Z51.5), la classification GME ne comporte pas de niveau 2.",
  },
  HTP_GME_FORMAT: {
    label: "GME HTP non conforme (attendu : A0)",
    category: "Cohérence GME",
    severity: "critique",
    description: "En hospitalisation à temps partiel (HTP), le GME doit se terminer par A0 (niveau 0).",
  },
  Z966_NO_AE: {
    label: "Z96.6 sans affection étiologique (AE)",
    category: "CIM-10 / Profil",
    severity: "alerte",
    description: "En SMR, la MMP Z96.6 (implant articulaire) impose de coder l'AE précisant la pathologie initiale.",
  },
  CIM_UNKNOWN: {
    label: "Code CIM-10 inconnu du référentiel",
    category: "CIM-10 / Profil",
    severity: "critique",
    description: "Code absent du dictionnaire CIM-10 ATIH 2027 embarqué dans l'application.",
  },
  CIM_PROFILE_MISMATCH: {
    label: "Position incompatible avec le profil SMR",
    category: "CIM-10 / Profil",
    severity: "critique",
    description: "Code utilisé en MMP, AE ou DAS alors que son profil SMR (O/N) interdit cette position ou qu'il s'agit d'un code père (NNN).",
  },
  PEDIATRIC_CHECK: {
    label: "Âge pédiatrique avec GR non pédiatrique",
    category: "Cohérence GME",
    severity: "alerte",
    description: "Patient de moins de 18 ans regroupé hors lettre P : vérifier le groupage pédiatrique.",
  },
  NO_REHAB_ACTS: {
    label: "Séjour sans acte CSAR(R)",
    category: "Actes & AVQ",
    severity: "alerte",
    description: "Aucun acte de rééducation/réadaptation (CSAR/CSARR) n'est présent sur l'ensemble du séjour.",
  },
  SHORT_STAY_CHECK: {
    label: "Séjour HC court (< 8 jours)",
    category: "Valorisation",
    severity: "info",
    description: "Séjour d'hospitalisation complète inférieur à 8 jours : vérifier la zone basse / GMT 8xxx.",
  },
  LONG_STAY_CHECK: {
    label: "Séjour HC long (> 90 jours)",
    category: "Valorisation",
    severity: "info",
    description: "Séjour d'hospitalisation complète supérieur à 90 jours : vérifier la bascule vers les GMT hebdomadaires (7xxx).",
  },
  MMP_DISCONTINUITY: {
    label: "Changement de MMP intra-séjour",
    category: "CIM-10 / Profil",
    severity: "info",
    description: "Plusieurs codes MMP différents apparaissent au cours des semaines d'un même séjour.",
  },
  AVQ_MISSING_PROG: {
    label: "Scores AVQ figés sur ≥ 3 semaines",
    category: "Actes & AVQ",
    severity: "info",
    description: "Les 6 items AVQ sont strictement identiques sur 3 semaines ou plus en HC : vérifier la réévaluation clinique.",
  },
  CMA_POTENTIAL: {
    label: "CMA potentielle sur séjour niveau 1",
    category: "Valorisation",
    severity: "info",
    description: "Un DAS (ou acte CCAM liste 9100) est classé CMA sur un séjour HC groupé en niveau 1 : vérifier l'absence d'exclusion.",
  },
  HDJ_WEEKEND: {
    label: "Venue HTP/HDJ le week-end",
    category: "Cohérence GME",
    severity: "critique",
    description: "Présence HTP/HDJ déclarée un samedi ou un dimanche (ouverture habituelle du lundi au vendredi).",
  },
  HTP_ZERO_VENUE: {
    label: "RHS HTP sans aucune venue",
    category: "Exhaustivité",
    severity: "alerte",
    description: "Enregistrement HTP/HDJ dont les 7 indicateurs de présence sont à 0.",
  },
  HC_JP_MISMATCH: {
    label: "Écart JP vs nuitées calendaires (HC)",
    category: "Cohérence GME",
    severity: "alerte",
    description: "Pour un séjour HC complet couvert par l'export, le cumul de JP diffère du nombre de nuitées (permission, transfert ou semaine manquante).",
  },
  GME_HETEROGENEOUS: {
    label: "GME hétérogènes intra-séjour (HC)",
    category: "Cohérence GME",
    severity: "info",
    description: "Plusieurs GME distincts apparaissent sur les RHS hebdomadaires d'un même séjour d'hospitalisation complète.",
  },
  INTENSITY_OUT_OF_RANGE: {
    label: "Intensité ou lourdeur GME hors grille",
    category: "Cohérence GME",
    severity: "critique",
    description: "5e caractère hors S/T/U/P (HC) ou I/J/K/L/H (HTP), ou 6e caractère lourdeur hors A/B/C en HC.",
  },
  CCAM_UNKNOWN: {
    label: "Acte CCAM inconnu du référentiel 2026",
    category: "CIM-10 / Profil",
    severity: "alerte",
    description: "Code acte CCAM absent du référentiel officiel CCAM descriptive 2026 (8 888 actes).",
  },
};

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  const val = sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
  return Math.round(val * 10) / 10;
}

function computeDmsStats(values: number[]): DmsStats {
  if (values.length === 0) {
    return { count: 0, mean: 0, median: 0, min: 0, max: 0, p90: 0, p25: 0, p75: 0 };
  }
  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((acc, v) => acc + v, 0);
  const median = percentileSorted(sorted, 50);
  return {
    count: sorted.length,
    mean: Math.round((sum / sorted.length) * 10) / 10,
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    p90: percentileSorted(sorted, 90),
    p25: percentileSorted(sorted, 25),
    p75: percentileSorted(sorted, 75),
  };
}

function isoWeekBounds(weekSortKey: string): { monday: string; sunday: string } | null {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekSortKey);
  if (!m) return null;
  const year = Number(m[1]);
  const week = Number(m[2]);
  if (!year || week < 1 || week > 53) return null;
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Dow = jan4.getUTCDay() || 7; // 1=Lun .. 7=Dim
  const monMs = jan4.getTime() + ((week - 1) * 7 - (jan4Dow - 1)) * 86_400_000;
  const monday = new Date(monMs).toISOString().slice(0, 10);
  const sunday = new Date(monMs + 6 * 86_400_000).toISOString().slice(0, 10);
  return { monday, sunday };
}

function isoWeekdayIndex(isoDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  const jsDay = d.getUTCDay();
  return jsDay === 0 ? 6 : jsDay - 1; // 0=Lun .. 6=Dim
}

const WEEKDAY_META: { label: string; short: string; isWeekend: boolean }[] = [
  { label: "Lundi", short: "Lun", isWeekend: false },
  { label: "Mardi", short: "Mar", isWeekend: false },
  { label: "Mercredi", short: "Mer", isWeekend: false },
  { label: "Jeudi", short: "Jeu", isWeekend: false },
  { label: "Vendredi", short: "Ven", isWeekend: false },
  { label: "Samedi", short: "Sam", isWeekend: true },
  { label: "Dimanche", short: "Dim", isWeekend: true },
];

const AVQ_ITEM_META: { key: AvqItemKey; label: string; group: "physique" | "cognitif" }[] = [
  { key: "habillage", label: "Habillage", group: "physique" },
  { key: "deplacement", label: "Déplacement", group: "physique" },
  { key: "alimentation", label: "Alimentation", group: "physique" },
  { key: "continence", label: "Continence", group: "physique" },
  { key: "comportement", label: "Comportement", group: "cognitif" },
  { key: "relation", label: "Relation", group: "cognitif" },
];

export const HC_INTENSITY_LABELS: Record<string, string> = {
  S: "S — Réadaptation standard",
  T: "T — Réadaptation intensive",
  U: "U — Sans réadaptation / très faible",
  P: "P — Pédiatrique",
};

export const HTP_INTENSITY_LABELS: Record<string, string> = {
  I: "I — Intensité faible / évaluation",
  J: "J — Intensité modérée",
  K: "K — Intensité soutenue",
  L: "L — Intensité lourde",
  H: "H — Téléréadaptation",
};

const VALID_HC_INTENSITY = new Set(["S", "T", "U", "P"]);
const VALID_HC_LOURDEUR = new Set(["A", "B", "C"]);
const VALID_HTP_INTENSITY = new Set(["I", "J", "K", "L", "H"]);

function worstOf(issues: RhsIssue[]): IssueSeverity | "ok" {
  if (issues.some((i) => i.severity === "critique")) return "critique";
  if (issues.some((i) => i.severity === "alerte")) return "alerte";
  if (issues.some((i) => i.severity === "info")) return "info";
  return "ok";
}

function formatWeekLabel(weekSortKey: string): string {
  const m = /^(\d{4})-W(\d{2})$/.exec(weekSortKey);
  return m ? `S${m[2]} ${m[1].slice(2)}` : weekSortKey;
}

function buildDistribution(
  map: Map<string, { count: number; days: number; dmsList: number[]; label?: string }>,
  total: number,
  limit?: number,
): DistributionRow[] {
  const rows: DistributionRow[] = Array.from(map.entries()).map(([key, v]) => ({
    key,
    label: v.label || key,
    count: v.count,
    pct: total > 0 ? Math.round((v.count / total) * 1000) / 10 : 0,
    days: v.days,
    meanDms:
      v.dmsList.length > 0
        ? Math.round((v.dmsList.reduce((a, b) => a + b, 0) / v.dmsList.length) * 10) / 10
        : undefined,
  }));
  rows.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  return limit ? rows.slice(0, limit) : rows;
}

export const CM_LABELS: Record<string, string> = {
  "01": "Affections du système nerveux",
  "02": "Affections de l’œil",
  "03": "Affections des oreilles, du nez, de la gorge, de la bouche et des dents",
  "04": "Affections de l'appareil respiratoire",
  "05": "Affections de l'appareil circulatoire",
  "06": "Affections des organes digestifs",
  "08": "Affections et traumatismes du système ostéoarticulaire",
  "09": "Affections de la peau, des tissus sous-cutanés et des seins",
  "10": "Affections endocriniennes, métaboliques et nutritionnelles",
  "11": "Affections de l’appareil génito-urinaire",
  "16": "Affections du sang, des organes hématopoïétiques, du système immunitaire et tumeurs malignes de siège imprécis ou diffus",
  "18": "Certaines maladies infectieuses, virales ou parasitaires",
  "19": "Troubles mentaux et du comportement",
  "23": "Autres motifs de recours aux services de santé",
  "27": "Post-transplantation d'organe",
  "90": "Erreurs et recueils inclassables",
};

/**
 * Regroupe les lignes RHS en séjours, exécute le moteur de contrôle qualité DIM SMR
 * et calcule les indicateurs analytiques du dashboard (DMS, GME, AVQ, CSAR, valorisation).
 */
export function auditAndAnalyzeRhs(
  parsed: RhsParseResult,
  options?: {
    codeRefs?: RhsCodeRefMap | null;
    tarifs?: TarifsLookup | null;
  },
): RhsDashboardSummary {
  const codeRefs = options?.codeRefs || null;
  const tarifs = options?.tarifs || null;
  const allIssues: RhsIssue[] = [];
  let issueSeq = 0;

  const pushIssue = (
    target: RhsIssue[],
    ruleId: keyof typeof RULE_META,
    params: {
      numSejour: string;
      numSemaine?: string;
      lineNumber?: number;
      code?: string;
      message: string;
      recommendation: string;
      severityOverride?: IssueSeverity;
    },
  ) => {
    issueSeq += 1;
    const meta = RULE_META[ruleId];
    const issue: RhsIssue = {
      id: `ISS-${issueSeq}`,
      ruleId,
      ruleLabel: meta.label,
      severity: params.severityOverride || meta.severity,
      category: meta.category,
      numSejour: params.numSejour,
      numSemaine: params.numSemaine,
      lineNumber: params.lineNumber,
      code: params.code,
      message: params.message,
      recommendation: params.recommendation,
    };
    target.push(issue);
    allIssues.push(issue);
  };

  // Lignes mal formées avant regroupement
  for (const rec of parsed.records) {
    if (rec.parseError) {
      pushIssue([], "FORMAT_LINE", {
        numSejour: rec.numSejour || `Ligne ${rec.lineNumber}`,
        lineNumber: rec.lineNumber,
        message: rec.parseError,
        recommendation: "Vérifiez la longueur de la ligne et la version de format (M0C/M0D) ou importez un CSV.",
      });
    }
  }

  const validRecords = parsed.records.filter((r) => !r.parseError);

  // Regroupement par numéro de séjour
  const stayMap = new Map<string, RhsRecord[]>();
  for (const r of validRecords) {
    const key = r.numSejour || `LIGNE-${r.lineNumber}`;
    const list = stayMap.get(key) || [];
    list.push(r);
    stayMap.set(key, list);
  }

  const stays: RhsStay[] = [];
  const weeklyMap = new Map<string, WeeklyActivityPoint>();

  for (const [numSejour, recsRaw] of stayMap.entries()) {
    const recs = [...recsRaw].sort((a, b) => a.weekSortKey.localeCompare(b.weekSortKey));
    const first = recs[0];
    const last = recs[recs.length - 1];
    const stayIssues: RhsIssue[] = [];

    // Activité hebdomadaire
    for (const r of recs) {
      const wk = r.weekSortKey || "INCONNU";
      const cur = weeklyMap.get(wk) || {
        weekKey: wk,
        label: formatWeekLabel(wk),
        rhsCount: 0,
        presenceDays: 0,
        hcDays: 0,
        htpDays: 0,
      };
      cur.rhsCount += 1;
      cur.presenceDays += r.presenceDays;
      if (r.typeHosp === "HC") cur.hcDays += r.presenceDays;
      if (r.typeHosp === "HTP") cur.htpDays += r.presenceDays;
      weeklyMap.set(wk, cur);
    }

    // Détection doublon de semaine
    const seenWeeks = new Set<string>();
    for (const r of recs) {
      if (r.numSemaine && seenWeeks.has(r.numSemaine)) {
        pushIssue(stayIssues, "DUPLICATE_WEEK", {
          numSejour,
          numSemaine: r.numSemaine,
          lineNumber: r.lineNumber,
          message: `Semaine ${r.numSemaine} présente en double pour le séjour ${numSejour}.`,
          recommendation: "Supprimez ou fusionnez le RHS en doublon avant transmission Genrha / DRUIDES.",
        });
      }
      if (r.numSemaine) seenWeeks.add(r.numSemaine);
    }

    const modeSet = new Set(recs.map((r) => r.typeHosp).filter((m) => m !== "INCONNU"));
    const mixedModes = modeSet.size > 1;
    const typeHosp = first.typeHosp !== "INCONNU" ? first.typeHosp : (Array.from(modeSet)[0] || "INCONNU");

    const entryDate = recs.find((r) => r.dateEntree)?.dateEntree || "";
    const exitDate = [...recs].reverse().find((r) => r.dateSortie)?.dateSortie || "";
    const inProgress = !exitDate;

    const presenceDays = recs.reduce((acc, r) => acc + r.presenceDays, 0);
    const monFriDays = recs.reduce((acc, r) => acc + r.monFriDays, 0);

    let calendarDays = presenceDays;
    if (entryDate && exitDate) {
      const diff = diffDaysIso(entryDate, exitDate);
      if (diff === null || diff < 0) {
        pushIssue(stayIssues, "INVALID_DATES", {
          numSejour,
          lineNumber: first.lineNumber,
          message: `Date de sortie (${exitDate}) antérieure à la date d'entrée (${entryDate}).`,
          recommendation: "Corrigez les dates d'entrée/sortie dans le GAM/DPI avant regroupement.",
        });
        calendarDays = Math.max(0, presenceDays);
      } else {
        calendarDays = typeHosp === "HTP" ? Math.max(1, presenceDays) : Math.max(1, diff + 1);
      }
    } else if (!entryDate) {
      pushIssue(stayIssues, "INVALID_DATES", {
        numSejour,
        lineNumber: first.lineNumber,
        message: "Date d'entrée absente ou invalide.",
        recommendation: "Renseignez la date d'entrée au format JJMMAAAA.",
      });
    }

    const refAgeDate = entryDate || `${first.weekSortKey.slice(0, 4)}-01-01`;
    const age = calcAgeYears(first.dateNaissance, refAgeDate);

    // MMP, AE, FPPC, DAS agrégés
    const mmpValues = Array.from(new Set(recs.map((r) => r.mmp).filter(Boolean)));
    const mmp = last.mmp || mmpValues[0] || "";
    const mmpChanges = mmpValues.length > 1;
    const ae = [...recs].reverse().find((r) => r.ae)?.ae || "";
    const fppc = [...recs].reverse().find((r) => r.fppc)?.fppc || "";
    const das = Array.from(new Set(recs.flatMap((r) => r.das)));

    const gme = [...recs].reverse().find((r) => r.gme)?.gme || "";
    const gmt = [...recs].reverse().find((r) => r.gmt)?.gmt || "";
    const codeErreurFg = recs.find((r) => r.codeErreurFg && r.codeErreurFg !== "000")?.codeErreurFg || "";
    const postChir = recs.some((r) => r.postChir);

    const cm = gme.length >= 2 ? gme.slice(0, 2) : "";
    const gn = gme.length >= 4 ? gme.slice(0, 4) : "";
    const gr = gme.length >= 5 ? gme.slice(0, 5) : "";
    const gl = gme.length >= 6 ? gme[5] : "";
    const gs = gme.length >= 7 ? gme[6] : "";

    // Actes
    let csarCount = 0;
    let csarPointsTotal = 0;
    let ccamCount = 0;
    let weeksWithoutCsarCount = 0;
    const ccamSet = new Set<string>();
    for (const r of recs) {
      let weekCsar = 0;
      for (const a of r.csarActs) {
        weekCsar += a.count || 1;
        csarPointsTotal += a.points || 0;
      }
      csarCount += weekCsar;
      if (weekCsar === 0 && (r.typeHosp === "HC" || r.typeHosp === "HTP")) {
        weeksWithoutCsarCount += 1;
      }
      ccamCount += r.ccamActs.length;
      for (const c of r.ccamActs) ccamSet.add(c.code);
    }
    csarPointsTotal = Math.round(csarPointsTotal * 10) / 10;
    const csarPointsPerMonFriDay =
      typeHosp === "HC" && monFriDays > 0
        ? Math.round((csarPointsTotal / monFriDays) * 10) / 10
        : typeHosp === "HTP" && presenceDays > 0
          ? Math.round((csarPointsTotal / presenceDays) * 10) / 10
          : null;
    const csarActsPerDay =
      typeHosp === "HC" && monFriDays > 0
        ? Math.round((csarCount / monFriDays) * 10) / 10
        : typeHosp === "HTP" && presenceDays > 0
          ? Math.round((csarCount / presenceDays) * 10) / 10
          : null;

    // AVQ
    const phyList = recs.map((r) => r.avqPhy).filter((v): v is number => v !== null);
    const cogList = recs.map((r) => r.avqCog).filter((v): v is number => v !== null);
    const avqPhyFirst = phyList.length > 0 ? phyList[0] : null;
    const avqPhyLast = phyList.length > 0 ? phyList[phyList.length - 1] : null;
    const avqPhyDelta =
      avqPhyFirst !== null && avqPhyLast !== null ? avqPhyLast - avqPhyFirst : null;
    const avqCogFirst = cogList.length > 0 ? cogList[0] : null;
    const avqCogLast = cogList.length > 0 ? cogList[cogList.length - 1] : null;
    const avqTotals = recs
      .filter((r) => r.avqPhy !== null && r.avqCog !== null)
      .map((r) => (r.avqPhy as number) + (r.avqCog as number));
    const avqTotalFirst = avqTotals.length > 0 ? avqTotals[0] : null;
    const avqTotalLast = avqTotals.length > 0 ? avqTotals[avqTotals.length - 1] : null;

    // GME hétérogènes intra-séjour (détail par GME distinct et semaines)
    const gmeMap = new Map<string, string[]>();
    for (const r of recs) {
      const code = (r.gme || "").trim();
      if (!code) continue;
      const list = gmeMap.get(code) || [];
      if (r.numSemaine) list.push(r.numSemaine);
      else list.push(r.weekSortKey);
      gmeMap.set(code, list);
    }
    const gmeBreakdown = Array.from(gmeMap.entries())
      .map(([code, weeks]) => ({ gme: code, count: weeks.length, weeks }))
      .sort((a, b) => b.count - a.count || a.gme.localeCompare(b.gme));
    const distinctGmeCount = gmeBreakdown.length;
    const gmeHeterogeneous = typeHosp === "HC" && distinctGmeCount > 1;

    // Cohérence JP vs nuitées calendaires (séjours HC complets couverts par l'export)
    let expectedNights: number | null = null;
    let jpMatchesNights: boolean | null = null;
    if (typeHosp === "HC" && !inProgress && entryDate && exitDate) {
      const rawDiff = diffDaysIso(entryDate, exitDate);
      if (rawDiff !== null && rawDiff >= 0) {
        expectedNights = rawDiff;
        const firstBounds = isoWeekBounds(recs[0].weekSortKey);
        const lastBounds = isoWeekBounds(recs[recs.length - 1].weekSortKey);
        const fullyCovered =
          firstBounds !== null &&
          lastBounds !== null &&
          firstBounds.monday <= entryDate &&
          lastBounds.sunday >= exitDate;
        if (fullyCovered) {
          // Tolérance convention ATIH jour de sortie à 0 (nuitées) ou à 1 (inclus)
          jpMatchesNights = presenceDays === rawDiff || presenceDays === rawDiff + 1;
        }
      }
    }

    // === Contrôles de qualité ===
    if (!mmp) {
      pushIssue(stayIssues, "MISSING_MMP", {
        numSejour,
        lineNumber: first.lineNumber,
        message: "Aucun code MMP renseigné sur le séjour.",
        recommendation: "Renseignez la manifestation morbide principale justifiant le séjour SMR.",
      });
    }

    const isOfficialAtihM0M1 =
      parsed.encodingHint.startsWith("ATIH RHS ") ||
      parsed.detectedVersion === "M1D";
    if (!fppc && !isOfficialAtihM0M1) {
      pushIssue(stayIssues, "MISSING_FPPC", {
        numSejour,
        lineNumber: first.lineNumber,
        message: "Aucune FPPC renseignée sur le séjour.",
        recommendation: "Renseignez la finalité principale (ex. Z50.1, Z51.5, Z75.3…).",
      });
    }

    const emptyPresWeeks = recs.filter((r) => r.presenceDays === 0);
    if (emptyPresWeeks.length > 0) {
      if (typeHosp === "HTP") {
        pushIssue(stayIssues, "HTP_ZERO_VENUE", {
          numSejour,
          numSemaine: emptyPresWeeks[0].numSemaine,
          lineNumber: emptyPresWeeks[0].lineNumber,
          message: `${emptyPresWeeks.length} semaine(s) HTP avec 0 venue déclarée.`,
          recommendation: "Supprimez le RHS vide ou complétez les jours de venue HTP.",
        });
      } else {
        pushIssue(stayIssues, "PRESENCE_EMPTY", {
          numSejour,
          numSemaine: emptyPresWeeks[0].numSemaine,
          lineNumber: emptyPresWeeks[0].lineNumber,
          message: `${emptyPresWeeks.length} semaine(s) sans aucun jour de présence valide (lun–dim).`,
          recommendation: "Vérifiez les 7 indicateurs de présence (0/1) du lundi au dimanche.",
        });
      }
    }

    // Venue HTP/HDJ le samedi ou dimanche
    const hdjWeWeeks = recs.filter(
      (r) => r.typeHosp === "HTP" && r.presence.length === 7 && (r.presence[5] === "1" || r.presence[6] === "1"),
    );
    if (hdjWeWeeks.length > 0) {
      pushIssue(stayIssues, "HDJ_WEEKEND", {
        numSejour,
        numSemaine: hdjWeWeeks[0].numSemaine,
        lineNumber: hdjWeWeeks[0].lineNumber,
        message: `Présence HTP/HDJ déclarée le week-end sur ${hdjWeWeeks.length} semaine(s) (${hdjWeWeeks.map((w) => w.numSemaine || w.weekSortKey).join(", ")}).`,
        recommendation: "Vérifiez les indicateurs samedi/dimanche : l'activité HDJ est normalement limitée du lundi au vendredi.",
      });
    }

    // Écart JP vs nuitées calendaires (HC)
    if (jpMatchesNights === false && expectedNights !== null) {
      pushIssue(stayIssues, "HC_JP_MISMATCH", {
        numSejour,
        message: `Cumul JP = ${presenceDays} j vs ${expectedNights} nuitées calendaires (${entryDate} → ${exitDate}).`,
        recommendation: "Vérifiez l'existence d'une permission, d'un transfert provisoire ou d'une semaine RHS manquante.",
      });
    }

    // GME hétérogènes intra-séjour (HC)
    if (gmeHeterogeneous) {
      const detail = gmeBreakdown
        .map((g) => `${g.gme} (${g.count} RHS)`)
        .join(" · ");
      pushIssue(stayIssues, "GME_HETEROGENEOUS", {
        numSejour,
        code: gmeBreakdown.map((g) => g.gme).join(" / "),
        message: `${distinctGmeCount} GME distincts sur le séjour HC : ${detail}.`,
        recommendation: "Vérifiez si la variation de GME reflète une évolution clinique / rééducation ou une incohérence de codage.",
      });
    }

    // Intensité / lourdeur GME hors grille
    if (gme && gme.length >= 6 && cm !== "90") {
      const intensityChar = gme[4];
      const lourdeurChar = gme[5];
      if (
        typeHosp === "HC" &&
        (!VALID_HC_INTENSITY.has(intensityChar) || !VALID_HC_LOURDEUR.has(lourdeurChar))
      ) {
        pushIssue(stayIssues, "INTENSITY_OUT_OF_RANGE", {
          numSejour,
          code: gme,
          message: `GME HC ${gme} hors grille (intensité « ${intensityChar} » attendue S/T/U/P, lourdeur « ${lourdeurChar} » attendue A/B/C).`,
          recommendation: "Contrôlez le retour de groupage GME et la version de classification SMR.",
        });
      } else if (typeHosp === "HTP" && !VALID_HTP_INTENSITY.has(intensityChar)) {
        pushIssue(stayIssues, "INTENSITY_OUT_OF_RANGE", {
          numSejour,
          code: gme,
          message: `GME HTP ${gme} hors grille (intensité « ${intensityChar} » attendue I/J/K/L/H).`,
          recommendation: "Vérifiez le mode d'hospitalisation (HTP vs HC) et le GME attribué.",
        });
      }
    }

    if (typeHosp === "HC") {
      const badAvq = recs.filter((r) => r.avqPhy === null || r.avqCog === null);
      if (badAvq.length > 0) {
        pushIssue(stayIssues, "AVQ_INVALID", {
          numSejour,
          numSemaine: badAvq[0].numSemaine,
          lineNumber: badAvq[0].lineNumber,
          message: `Scores AVQ incomplets ou hors [1–4] sur ${badAvq.length} RHS en hospitalisation complète.`,
          recommendation: "Cotez les 6 items AVQ (habillage, déplacement, alimentation, continence, comportement, relation) de 1 à 4.",
        });
      }
    }

    if (codeErreurFg || cm === "90") {
      pushIssue(stayIssues, "ERROR_GME", {
        numSejour,
        code: gme || codeErreurFg,
        message: `Erreur de groupage détectée (${gme ? `GME ${gme}` : ""}${codeErreurFg ? ` · code FG ${codeErreurFg}` : ""}).`,
        recommendation: "Consultez la table des erreurs FG (onglet CSAR(R) → Erreurs FG) et corrigez le codage.",
      });
    }

    if ((gn === "2303" || mmp === "Z515" || fppc === "Z515") && gs === "2") {
      pushIssue(stayIssues, "GN2303_SEV2", {
        numSejour,
        code: gme,
        message: `Le séjour palliatif (${gn || "Z51.5"}) est associé à un GME de sévérité 2 (${gme}).`,
        recommendation: "Vérifiez la sortie de groupage : le GN 2303 n'a pas de niveau de sévérité 2.",
      });
    }

    if (typeHosp === "HTP" && gme && !gme.endsWith("A0") && cm !== "90") {
      pushIssue(stayIssues, "HTP_GME_FORMAT", {
        numSejour,
        code: gme,
        message: `Séjour HTP associé au GME ${gme} qui ne se termine pas par « A0 ».`,
        recommendation: "En HTP, la classification GME doit comporter le suffixe A0 (pas de sévérité 2).",
      });
    }

    if (mmp.startsWith("Z966") && !ae) {
      pushIssue(stayIssues, "Z966_NO_AE", {
        numSejour,
        code: mmp,
        message: "MMP Z96.6 renseignée sans affection étiologique (AE).",
        recommendation: "Renseignez une AE (ex. M16.1, M17.1 ou S72.0) précisant la pathologie initiale.",
      });
    }

    if (age !== null && age < 18 && gr.length === 5 && !gr.endsWith("P") && cm !== "90") {
      pushIssue(stayIssues, "PEDIATRIC_CHECK", {
        numSejour,
        code: gr,
        message: `Patient âgé de ${age} ans regroupé sur un GR non pédiatrique (${gr}).`,
        recommendation: "Vérifiez si le GN dispose d'une racine pédiatrique « P » et la date de naissance.",
      });
    }

    if (csarCount === 0 && (typeHosp === "HC" || typeHosp === "HTP")) {
      pushIssue(stayIssues, "NO_REHAB_ACTS", {
        numSejour,
        message: "Aucun acte CSAR(R) codé sur l'ensemble du séjour.",
        recommendation: "Vérifiez la récupération des actes des rééducateurs (impact direct sur le score RR / GR).",
      });
    }

    if (typeHosp === "HC" && !inProgress && calendarDays > 0 && calendarDays < 8) {
      pushIssue(stayIssues, "SHORT_STAY_CHECK", {
        numSejour,
        code: gmt,
        message: `Séjour HC court (${calendarDays} j) : zone basse / tarif séjour court applicable.`,
        recommendation: gmt && !gmt.startsWith("8")
          ? `Vérifiez si un GMT 8xxx s'applique (actuellement ${gmt || "absent"}).`
          : "Confirmez la date de sortie et la valorisation séjour court.",
      });
    }

    if (typeHosp === "HC" && calendarDays > 90) {
      pushIssue(stayIssues, "LONG_STAY_CHECK", {
        numSejour,
        code: gmt,
        message: `Séjour HC long (${calendarDays} j > 90 j).`,
        recommendation: gmt && !gmt.startsWith("7")
          ? `Au-delà de 90 j, vérifiez la bascule vers les GMT hebdomadaires (7xxx ; actuel : ${gmt || "absent"}).`
          : "Vérifiez la continuité des RHS et le plafond J90.",
      });
    }

    if (mmpChanges) {
      pushIssue(stayIssues, "MMP_DISCONTINUITY", {
        numSejour,
        code: mmpValues.join(" → "),
        message: `Plusieurs MMP sur le même séjour : ${mmpValues.join(" → ")}.`,
        recommendation: "Confirmez qu'un changement de MMP traduit une évolution clinique réelle (sinon harmoniser).",
      });
    }

    if (typeHosp === "HC" && recs.length >= 3) {
      const avqStrings = new Set(
        recs
          .filter((r) => r.avqPhy !== null && r.avqCog !== null)
          .map(
            (r) =>
              `${r.avq.habillage}${r.avq.deplacement}${r.avq.alimentation}${r.avq.continence}${r.avq.comportement}${r.avq.relation}`,
          ),
      );
      if (avqStrings.size === 1 && recs.every((r) => r.avqPhy !== null)) {
        pushIssue(stayIssues, "AVQ_MISSING_PROG", {
          numSejour,
          message: `Scores AVQ strictement identiques sur les ${recs.length} semaines du séjour.`,
          recommendation: "Vérifiez que la dépendance a bien été réévaluée chaque semaine et non simplement dupliquée.",
        });
      }
    }

    // Contrôles enrichis par le référentiel CIM-10 / CCAM (codeRefs uniquement sur codes dédupliqués)
    if (codeRefs) {
      const checkPosition = (code: string, role: "FPPC" | "MMP" | "AE" | "DAS") => {
        if (!code) return;
        const ref = codeRefs.cim[code];
        if (!ref) {
          pushIssue(stayIssues, "CIM_UNKNOWN", {
            numSejour,
            code,
            message: `Code ${role} « ${code} » inconnu du référentiel CIM-10 2027.`,
            recommendation: "Corrigez la saisie (extension ATIH manquante ou erreur de frappe).",
          });
          return;
        }
        const prof = (ref.ssr || "").toUpperCase();
        if (prof.length >= 3) {
          if (prof === "NNN") {
            pushIssue(stayIssues, "CIM_PROFILE_MISMATCH", {
              numSejour,
              code: ref.displayCode,
              message: `Code ${role} ${ref.displayCode} non utilisable en SMR (profil ${prof}).`,
              recommendation: "Utilisez un code fils plus précis (cf. onglet CIM-10 → Arborescence).",
            });
          } else if (role === "MMP" && prof[0] === "N") {
            pushIssue(stayIssues, "CIM_PROFILE_MISMATCH", {
              numSejour,
              code: ref.displayCode,
              message: `Code ${ref.displayCode} interdit en position MMP (profil SMR : ${prof}).`,
              recommendation: "Déplacez ce code en AE/DAS ou remplacez-le par un code autorisé en MMP (Oxx).",
            });
          } else if (role === "AE" && prof[1] === "N") {
            pushIssue(stayIssues, "CIM_PROFILE_MISMATCH", {
              numSejour,
              code: ref.displayCode,
              message: `Code ${ref.displayCode} interdit en position AE (profil SMR : ${prof}).`,
              recommendation: "Choisissez un code autorisé en affection étiologique (xOx).",
            });
          } else if (role === "DAS" && prof[2] === "N") {
            pushIssue(stayIssues, "CIM_PROFILE_MISMATCH", {
              numSejour,
              code: ref.displayCode,
              severityOverride: "alerte",
              message: `Code ${ref.displayCode} interdit en position DAS (profil SMR : ${prof}).`,
              recommendation: "Vérifiez la position ou remplacez par un code autorisé en diagnostic associé.",
            });
          }
        }
      };

      checkPosition(fppc, "FPPC");
      for (const m of mmpValues) checkPosition(m, "MMP");
      checkPosition(ae, "AE");
      for (const d of das) checkPosition(d, "DAS");

      // Opportunité CMA potentielle sur séjour HC niveau 1
      if (typeHosp === "HC" && gs === "1" && gn !== "2303") {
        const cmaDas = das.filter((d) => codeRefs.cim[d]?.cma);
        const cmaCcam = Array.from(ccamSet).filter((c) => Boolean(codeRefs.cmaCcam[c.slice(0, 7)]));
        if (cmaDas.length > 0 || cmaCcam.length > 0) {
          const hits = [
            ...cmaDas.map((d) => codeRefs.cim[d]?.displayCode || d),
            ...cmaCcam.map((c) => `CCAM ${c}`),
          ];
          pushIssue(stayIssues, "CMA_POTENTIAL", {
            numSejour,
            code: hits.join(", "),
            message: `Séjour niveau 1 avec code(s) classé(s) CMA : ${hits.join(", ")}.`,
            recommendation: "Testez ces codes dans CIM-10 → Vérificateur CMA pour confirmer l'absence d'exclusion.",
          });
        }
      }

      // Contrôle référentiel officiel CCAM 2026
      if (codeRefs.ccamLabels && ccamSet.size > 0) {
        const checked7 = new Set<string>();
        for (const c of ccamSet) {
          const code7 = c.slice(0, 7).toUpperCase();
          if (!code7 || checked7.has(code7)) continue;
          checked7.add(code7);
          if (!codeRefs.ccamLabels[code7]) {
            pushIssue(stayIssues, "CCAM_UNKNOWN", {
              numSejour,
              code: code7,
              message: `Code CCAM ${code7} absent du référentiel CCAM 2026.`,
              recommendation: "Vérifiez la saisie de l'acte dans l'onglet CCAM (code radié ou faute de frappe).",
            });
          }
        }
      }
    }

    // Valorisation indicative officielle ATIH (si GMT renseigné et tarifs chargés)
    let estimatedDaf: number | null = null;
    let estimatedOqn: number | null = null;
    if (tarifs && gmt) {
      const units = typeHosp === "HTP" ? Math.max(1, presenceDays) : Math.max(0, calendarDays);
      const d = tarifs.dafByGmt[gmt];
      const o = tarifs.oqnByGmt[gmt];
      if (d) {
        estimatedDaf = Math.round(computeGmtValuation(d, units, 1).adjustedAmount * 100) / 100;
      }
      if (o) {
        estimatedOqn = Math.round(computeGmtValuation(o, units, 1).adjustedAmount * 100) / 100;
      }
    }

    stays.push({
      numSejour,
      finess: first.finess,
      um: first.um,
      typeHosp,
      mixedModes,
      entryDate,
      exitDate,
      inProgress,
      sexe: first.sexe,
      age,
      modeEntree: first.modeEntree,
      modeSortie: last.modeSortie,
      calendarDays,
      presenceDays,
      monFriDays,
      weekCount: recs.length,
      weeks: recs.map((r) => r.numSemaine).filter(Boolean),
      mmp,
      mmpChanges,
      ae,
      fppc,
      das,
      csarCount,
      csarPointsTotal,
      csarPointsPerMonFriDay,
      ccamCount,
      ccamCodes: Array.from(ccamSet),
      avqPhyFirst,
      avqPhyLast,
      avqPhyDelta,
      avqCogFirst,
      avqCogLast,
      gme,
      gmt,
      cm,
      gn,
      gr,
      gl,
      gs,
      codeErreurFg,
      postChir,
      gmeHeterogeneous,
      distinctGmeCount,
      gmeBreakdown,
      jpMatchesNights,
      expectedNights,
      csarActsPerDay,
      weeksWithoutCsarCount,
      avqTotalFirst,
      avqTotalLast,
      records: recs,
      issues: stayIssues,
      worstSeverity: worstOf(stayIssues),
      estimatedDaf,
      estimatedOqn,
    });
  }

  // Tri par gravité puis numéro de séjour
  const sevRank: Record<string, number> = { critique: 0, alerte: 1, info: 2, ok: 3 };
  stays.sort((a, b) => sevRank[a.worstSeverity] - sevRank[b.worstSeverity] || a.numSejour.localeCompare(b.numSejour));

  const hcStaysList = stays.filter((s) => s.typeHosp === "HC");
  const htpStaysList = stays.filter((s) => s.typeHosp === "HTP");
  const seancesStaysList = stays.filter((s) => s.typeHosp === "SEANCES");

  const completedStays = stays.filter((s) => !s.inProgress && Boolean(s.exitDate));
  const completedHcStays = completedStays.filter((s) => s.typeHosp === "HC");
  const completedHtpStays = completedStays.filter((s) => s.typeHosp === "HTP");

  const dmsOverallVals = completedStays.filter((s) => s.calendarDays > 0).map((s) => s.calendarDays);
  const dmsHcVals = completedHcStays.filter((s) => s.calendarDays > 0).map((s) => s.calendarDays);
  const dmsHtpVals = completedHtpStays.filter((s) => s.calendarDays > 0).map((s) => s.calendarDays);

  // Histogramme DMS (séjours terminés uniquement)
  const bins = [
    { label: "1 j", min: 0, max: 1, hc: 0, htp: 0, total: 0 },
    { label: "2–7 j", min: 2, max: 7, hc: 0, htp: 0, total: 0 },
    { label: "8–14 j", min: 8, max: 14, hc: 0, htp: 0, total: 0 },
    { label: "15–28 j", min: 15, max: 28, hc: 0, htp: 0, total: 0 },
    { label: "29–60 j", min: 29, max: 60, hc: 0, htp: 0, total: 0 },
    { label: "61–90 j", min: 61, max: 90, hc: 0, htp: 0, total: 0 },
    { label: "> 90 j", min: 91, max: 99999, hc: 0, htp: 0, total: 0 },
  ];
  for (const s of completedStays) {
    if (s.calendarDays <= 0) continue;
    const bin = bins.find((b) => s.calendarDays >= b.min && s.calendarDays <= b.max);
    if (!bin) continue;
    bin.total += 1;
    if (s.typeHosp === "HC") bin.hc += 1;
    else if (s.typeHosp === "HTP") bin.htp += 1;
  }

  // Distributions CM, GN, GR, GL, GS
  const cmMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  const gnMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  const grMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  const glMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  const gsMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  const gmeMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();

  const bump = (
    m: Map<string, { count: number; days: number; dmsList: number[]; label?: string }>,
    key: string,
    s: RhsStay,
    label?: string,
  ) => {
    if (!key) return;
    const cur = m.get(key) || { count: 0, days: 0, dmsList: [], label };
    cur.count += 1;
    cur.days += s.presenceDays;
    if (!s.inProgress && s.exitDate && s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    m.set(key, cur);
  };

  for (const s of stays) {
    if (s.cm) bump(cmMap, s.cm, s, `CM ${s.cm} · ${CM_LABELS[s.cm] || "Autre"}`);
    if (s.gn) bump(gnMap, s.gn, s, `GN ${s.gn}`);
    if (s.gr) bump(grMap, s.gr, s, s.gr);
    if (s.gl) bump(glMap, s.gl, s, `Niveau ${s.gl}`);
    if (s.gs) {
      bump(
        gsMap,
        s.gs,
        s,
        s.gs === "0" ? "Niv. 0 (HTP / sans sev.)" : `Sévérité ${s.gs}`,
      );
    }
    if (s.gme) bump(gmeMap, s.gme, s, s.gme);
  }

  // Démographie & AVQ
  const ages = stays.map((s) => s.age).filter((v): v is number => v !== null);
  const avgAge = ages.length > 0 ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : null;
  const knownSex = stays.filter((s) => s.sexe === "1" || s.sexe === "2");
  const femalePct =
    knownSex.length > 0
      ? Math.round((knownSex.filter((s) => s.sexe === "2").length / knownSex.length) * 1000) / 10
      : null;
  const malePct = femalePct !== null ? Math.round((100 - femalePct) * 10) / 10 : null;

  const phyVals = validRecords.map((r) => r.avqPhy).filter((v): v is number => v !== null);
  const cogVals = validRecords.map((r) => r.avqCog).filter((v): v is number => v !== null);
  const avgAvqPhy =
    phyVals.length > 0 ? Math.round((phyVals.reduce((a, b) => a + b, 0) / phyVals.length) * 10) / 10 : null;
  const avgAvqCog =
    cogVals.length > 0 ? Math.round((cogVals.reduce((a, b) => a + b, 0) / cogVals.length) * 10) / 10 : null;

  const totalDas = validRecords.reduce((acc, r) => acc + r.das.length, 0);
  const avgDasPerRhs = validRecords.length > 0 ? Math.round((totalDas / validRecords.length) * 10) / 10 : 0;

  const totalCsarActs = stays.reduce((acc, s) => acc + s.csarCount, 0);
  const totalCcamActs = stays.reduce((acc, s) => acc + s.ccamCount, 0);
  const totalCsarPoints = stays.reduce((acc, s) => acc + s.csarPointsTotal, 0);
  const hcMonFriTotal = hcStaysList.reduce((acc, s) => acc + s.monFriDays, 0);
  const hcCsarPoints = hcStaysList.reduce((acc, s) => acc + s.csarPointsTotal, 0);
  const avgCsarActsPerStay = stays.length > 0 ? Math.round((totalCsarActs / stays.length) * 10) / 10 : 0;
  const avgCsarPointsPerMonFriDay =
    hcMonFriTotal > 0
      ? Math.round((hcCsarPoints / hcMonFriTotal) * 10) / 10
      : stays.reduce((acc, s) => acc + s.presenceDays, 0) > 0
        ? Math.round((totalCsarPoints / stays.reduce((acc, s) => acc + s.presenceDays, 0)) * 10) / 10
        : null;

  // Synthèse des règles
  const byRuleMap = new Map<string, { rule: RuleSummaryRow; staysSet: Set<string> }>();
  for (const iss of allIssues) {
    const meta = RULE_META[iss.ruleId];
    const existing = byRuleMap.get(iss.ruleId);
    if (existing) {
      existing.rule.count += 1;
      existing.staysSet.add(iss.numSejour);
    } else {
      byRuleMap.set(iss.ruleId, {
        rule: {
          ruleId: iss.ruleId,
          label: meta?.label || iss.ruleLabel,
          category: meta?.category || iss.category,
          severity: iss.severity,
          count: 1,
          stayCount: 0,
          description: meta?.description || iss.message,
        },
        staysSet: new Set([iss.numSejour]),
      });
    }
  }
  const byRule: RuleSummaryRow[] = Array.from(byRuleMap.values())
    .map(({ rule, staysSet }) => ({ ...rule, stayCount: staysSet.size }))
    .sort((a, b) => sevRank[a.severity] - sevRank[b.severity] || b.count - a.count);

  const pricedStays = stays.filter((s) => s.estimatedDaf !== null || s.estimatedOqn !== null);
  const valorisation =
    pricedStays.length > 0
      ? {
          pricedStays: pricedStays.length,
          totalDaf: Math.round(pricedStays.reduce((acc, s) => acc + (s.estimatedDaf || 0), 0)),
          totalOqn: Math.round(pricedStays.reduce((acc, s) => acc + (s.estimatedOqn || 0), 0)),
        }
      : null;

  const weeklyActivity = Array.from(weeklyMap.values()).sort((a, b) =>
    a.weekKey.localeCompare(b.weekKey),
  );

  // Intensités séparées HC (S/T/U/P) vs HTP (I/J/K/L/H)
  const hcIntMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  const htpIntMap = new Map<string, { count: number; days: number; dmsList: number[]; label?: string }>();
  for (const s of stays) {
    if (!s.gr || s.gr.length < 5 || s.cm === "90") continue;
    const ch = s.gr[4];
    if (s.typeHosp === "HC") {
      bump(hcIntMap, ch, s, HC_INTENSITY_LABELS[ch] || `${ch} (hors grille)`);
    } else if (s.typeHosp === "HTP") {
      bump(htpIntMap, ch, s, HTP_INTENSITY_LABELS[ch] || `${ch} (hors grille)`);
    }
  }

  // Activité par jour de la semaine (lundi–dimanche)
  const weekdayActivity: WeekdayStat[] = WEEKDAY_META.map((m, idx) => ({
    dayIndex: idx,
    label: m.label,
    short: m.short,
    isWeekend: m.isWeekend,
    hcEntries: 0,
    hcExits: 0,
    htpVenues: 0,
  }));
  let hdjWeekendRhsCount = 0;
  for (const s of hcStaysList) {
    if (s.entryDate) {
      const idx = isoWeekdayIndex(s.entryDate);
      if (idx !== null) weekdayActivity[idx].hcEntries += 1;
    }
    if (s.exitDate) {
      const idx = isoWeekdayIndex(s.exitDate);
      if (idx !== null) weekdayActivity[idx].hcExits += 1;
    }
  }
  for (const r of validRecords) {
    if (r.typeHosp === "HTP" && r.presence.length === 7) {
      let hasWe = false;
      for (let i = 0; i < 7; i++) {
        if (r.presence[i] === "1") {
          weekdayActivity[i].htpVenues += 1;
          if (i >= 5) hasWe = true;
        }
      }
      if (hasWe) hdjWeekendRhsCount += 1;
    }
  }

  // Dépendance AVQ détaillée (6 items × scores 1..4) + progression intra-séjour
  const avqItems: AvqItemDistribution[] = AVQ_ITEM_META.map((meta) => {
    const counts: [number, number, number, number] = [0, 0, 0, 0];
    for (const r of validRecords) {
      const v = r.avq[meta.key];
      if (v >= 1 && v <= 4) counts[v - 1] += 1;
    }
    const total = counts[0] + counts[1] + counts[2] + counts[3];
    const pcts: [number, number, number, number] =
      total > 0
        ? [
            Math.round((counts[0] / total) * 1000) / 10,
            Math.round((counts[1] / total) * 1000) / 10,
            Math.round((counts[2] / total) * 1000) / 10,
            Math.round((counts[3] / total) * 1000) / 10,
          ]
        : [0, 0, 0, 0];
    return { key: meta.key, label: meta.label, group: meta.group, total, counts, pcts };
  });

  let avqEvaluatedStays = 0;
  let avqImproved = 0;
  let avqStable = 0;
  let avqWorsened = 0;
  for (const s of stays) {
    const coded = s.records.filter((r) => r.avqPhy !== null && r.avqCog !== null);
    if (coded.length < 2) continue;
    const firstSum = (coded[0].avqPhy as number) + (coded[0].avqCog as number);
    const lastSum =
      (coded[coded.length - 1].avqPhy as number) + (coded[coded.length - 1].avqCog as number);
    avqEvaluatedStays += 1;
    if (lastSum < firstSum) avqImproved += 1;
    else if (lastSum > firstSum) avqWorsened += 1;
    else avqStable += 1;
  }
  const avqBreakdown: AvqBreakdownSummary = {
    items: avqItems,
    evaluatedStays: avqEvaluatedStays,
    improved: avqImproved,
    stable: avqStable,
    worsened: avqWorsened,
  };

  // Top diagnostics MMP, AE, DAS (par nb RHS et nb séjours distincts)
  const buildDiagTop = (
    extractor: (r: RhsRecord) => string[],
    limit = 10,
  ): DiagRankRow[] => {
    const map = new Map<string, { rhsCount: number; staysSet: Set<string> }>();
    for (const r of validRecords) {
      const codes = extractor(r);
      for (const rawCode of codes) {
        const code = rawCode.trim();
        if (!code) continue;
        const entry = map.get(code) || { rhsCount: 0, staysSet: new Set<string>() };
        entry.rhsCount += 1;
        entry.staysSet.add(r.numSejour);
        map.set(code, entry);
      }
    }
    return Array.from(map.entries())
      .map(([code, stat]) => {
        const ref = codeRefs?.cim[code];
        return {
          code,
          displayCode: ref?.displayCode || code,
          short: ref?.short,
          rhsCount: stat.rhsCount,
          stayCount: stat.staysSet.size,
          pctRhs:
            validRecords.length > 0
              ? Math.round((stat.rhsCount / validRecords.length) * 1000) / 10
              : 0,
        };
      })
      .sort((a, b) => b.rhsCount - a.rhsCount || b.stayCount - a.stayCount || a.code.localeCompare(b.code))
      .slice(0, limit);
  };
  const diagTop = {
    mmp: buildDiagTop((r) => (r.mmp ? [r.mmp] : []), 10),
    ae: buildDiagTop((r) => (r.ae ? [r.ae] : []), 10),
    das: buildDiagTop((r) => r.das, 10),
  };

  // Versions de format RHS rencontrées
  const versionMap = new Map<string, number>();
  for (const r of validRecords) {
    const v = r.versionFormat || parsed.detectedVersion || "Inconnu";
    versionMap.set(v, (versionMap.get(v) || 0) + 1);
  }
  const rhsVersions = Array.from(versionMap.entries())
    .map(([version, count]) => ({ version, count }))
    .sort((a, b) => b.count - a.count || a.version.localeCompare(b.version));

  const weeksWithoutCsarCount = stays.reduce((acc, s) => acc + (s.weeksWithoutCsarCount || 0), 0);
  const eligibleCsarRhs = validRecords.filter((r) => r.typeHosp === "HC" || r.typeHosp === "HTP").length;
  const weeksWithoutCsarPct =
    eligibleCsarRhs > 0 ? Math.round((weeksWithoutCsarCount / eligibleCsarRhs) * 1000) / 10 : null;
  const hcCsarCount = hcStaysList.reduce((acc, s) => acc + s.csarCount, 0);
  const avgCsarActsPerDay =
    hcMonFriTotal > 0
      ? Math.round((hcCsarCount / hcMonFriTotal) * 10) / 10
      : stays.reduce((acc, s) => acc + s.presenceDays, 0) > 0
        ? Math.round((totalCsarActs / stays.reduce((acc, s) => acc + s.presenceDays, 0)) * 10) / 10
        : null;
  const htpCsarCount = htpStaysList.reduce((acc, s) => acc + s.csarCount, 0);
  const htpVenueTotal = htpStaysList.reduce((acc, s) => acc + s.presenceDays, 0);
  const avgCsarActsPerHtpVenue =
    htpVenueTotal > 0 ? Math.round((htpCsarCount / htpVenueTotal) * 10) / 10 : null;

  return {
    totalRhs: validRecords.length,
    totalStays: stays.length,
    hcStays: hcStaysList.length,
    htpStays: htpStaysList.length,
    seancesStays: seancesStaysList.length,
    inProgressStays: stays.filter((s) => s.inProgress).length,
    completedStaysCount: completedStays.length,
    totalPresenceDays: stays.reduce((acc, s) => acc + s.presenceDays, 0),
    totalMonFriDays: stays.reduce((acc, s) => acc + s.monFriDays, 0),
    dms: {
      overall: computeDmsStats(dmsOverallVals),
      hc: computeDmsStats(dmsHcVals),
      htp: computeDmsStats(dmsHtpVals),
    },
    dmsHistogram: bins.map(({ label, hc, htp, total }) => ({ label, hc, htp, total })),
    avgAge,
    femalePct,
    malePct,
    avgAvqPhy,
    avgAvqCog,
    avgDasPerRhs,
    totalCsarActs,
    totalCcamActs,
    avgCsarActsPerStay,
    avgCsarPointsPerMonFriDay,
    cmDistribution: buildDistribution(cmMap, stays.length),
    gnDistribution: buildDistribution(gnMap, stays.length, 12),
    grDistribution: buildDistribution(grMap, stays.length, 12),
    glDistribution: buildDistribution(glMap, stays.length),
    gsDistribution: buildDistribution(gsMap, stays.length),
    gmeDistribution: buildDistribution(gmeMap, stays.length, 15),
    weeklyActivity,
    hasGmeData: stays.some((s) => Boolean(s.gme)),
    hasGmtData: stays.some((s) => Boolean(s.gmt)),
    valorisation,
    heterogeneousGmeCount: stays.filter((s) => s.gmeHeterogeneous).length,
    entriesCount: stays.filter((s) => Boolean(s.entryDate)).length,
    exitsCount: stays.filter((s) => Boolean(s.exitDate)).length,
    jpMismatchCount: stays.filter((s) => s.jpMatchesNights === false).length,
    hdjWeekendRhsCount,
    weeksWithoutCsarCount,
    weeksWithoutCsarPct,
    avgCsarActsPerDay,
    avgCsarActsPerHtpVenue,
    intensityHcDistribution: buildDistribution(hcIntMap, hcStaysList.length),
    intensityHtpDistribution: buildDistribution(htpIntMap, htpStaysList.length),
    weekdayActivity,
    avqBreakdown,
    diagTop,
    rhsVersions,
    quality: {
      cleanStays: stays.filter((s) => s.worstSeverity === "ok").length,
      infoOnlyStays: stays.filter((s) => s.worstSeverity === "info").length,
      alertOnlyStays: stays.filter((s) => s.worstSeverity === "alerte").length,
      criticalStays: stays.filter((s) => s.worstSeverity === "critique").length,
      totalIssues: allIssues.length,
      criticalCount: allIssues.filter((i) => i.severity === "critique").length,
      alertCount: allIssues.filter((i) => i.severity === "alerte").length,
      infoCount: allIssues.filter((i) => i.severity === "info").length,
      byRule,
    },
    stays,
    issues: allIssues,
  };
}

function escapeCsvCell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? "" : String(v);
  if (/[;"\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

/** Exporte la synthèse par séjour en CSV français (`;` + BOM UTF-8). */
export function buildStaysCsv(stays: RhsStay[]): string {
  const header = [
    "NumSejour",
    "UM",
    "TypeHosp",
    "DateEntree",
    "DateSortie",
    "NbSemaines",
    "DureeCalendaire_j",
    "JoursPresence",
    "JoursLunVen",
    "Age",
    "Sexe",
    "FPPC",
    "MMP",
    "AE",
    "NbDAS",
    "NbActesCSAR",
    "ActesCSAR_parJ",
    "PtsCSAR_Total",
    "PtsCSAR_parJ",
    "AVQ_Phy_Init",
    "AVQ_Phy_Fin",
    "AVQ_Cog_Fin",
    "GME",
    "NbGmeDistincts",
    "GmeHeterogene",
    "EcartJP_Nuitees",
    "GMT",
    "StatutQualite",
    "NbAnomalies",
    "Anomalies",
  ];
  const rows = stays.map((s) => [
    s.numSejour,
    s.um,
    s.typeHosp,
    s.entryDate,
    s.exitDate,
    s.weekCount,
    s.calendarDays,
    s.presenceDays,
    s.monFriDays,
    s.age ?? "",
    s.sexe,
    s.fppc,
    s.mmp,
    s.ae,
    s.das.length,
    s.csarCount,
    s.csarActsPerDay ?? "",
    s.csarPointsTotal,
    s.csarPointsPerMonFriDay ?? "",
    s.avqPhyFirst ?? "",
    s.avqPhyLast ?? "",
    s.avqCogLast ?? "",
    s.gme,
    s.distinctGmeCount ?? "",
    s.gmeHeterogeneous ? "OUI" : "NON",
    s.jpMatchesNights === false ? "ECART" : s.jpMatchesNights === true ? "OK" : "",
    s.gmt,
    s.worstSeverity,
    s.issues.length,
    s.issues.map((i) => `[${i.severity}] ${i.ruleLabel}`).join(" | "),
  ]);
  return (
    "\uFEFF" +
    [header, ...rows].map((row) => row.map(escapeCsvCell).join(";")).join("\r\n")
  );
}

/** Exporte le détail des anomalies de codage en CSV français. */
export function buildIssuesCsv(issues: RhsIssue[]): string {
  const header = [
    "Gravite",
    "Categorie",
    "Regle",
    "NumSejour",
    "Semaine",
    "Code",
    "Message",
    "Recommandation",
  ];
  const rows = issues.map((i) => [
    i.severity,
    i.category,
    i.ruleLabel,
    i.numSejour,
    i.numSemaine || "",
    i.code || "",
    i.message,
    i.recommendation,
  ]);
  return (
    "\uFEFF" +
    [header, ...rows].map((row) => row.map(escapeCsvCell).join(";")).join("\r\n")
  );
}
