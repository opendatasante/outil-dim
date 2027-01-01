import {
  CM_LABELS,
  HC_INTENSITY_LABELS,
  HTP_INTENSITY_LABELS,
} from "./rhsAnalytics";
import { getIsoWeekdayIndex } from "./rhsClinicalFilters";
import type {
  AvqItemDistribution,
  AvqItemKey,
  DiagRankRow,
  DistributionRow,
  RhsCodeRefMap,
  RhsRecord,
  RhsStay,
  WeekdayStat,
} from "./rhsTypes";

export type TemporalGranularity = "week" | "month" | "year";

export type TemporalUnit = "pts" | "j" | "séj." | "nb" | "pts/j" | "€" | "ans" | "actes/j";

export type TemporalMetricId =
  | "conformity"
  | "dms"
  | "cm"
  | "gn"
  | "gme"
  | "gl"
  | "gs"
  | "weekdayHc"
  | "weekdayHtp"
  | "avq"
  | "intensityHc"
  | "intensityHtp"
  | "topMmp"
  | "topAe"
  | "topDas"
  | "kpiStays"
  | "kpiDays"
  | "kpiQuality"
  | "kpiCsar"
  | "kpiValorisation"
  | "kpiAge"
  | "kpiEntriesExits"
  | "kpiDmsIqr"
  | "kpiCsarActs"
  | "kpiNoCsar"
  | "kpiJpMismatch"
  | "kpiHtpWeekend";

export interface TemporalBucket {
  key: string;
  label: string;
  shortLabel: string;
  stayCount: number;
  rhsCount: number;
}

export interface TemporalMetricMeta {
  id: TemporalMetricId;
  title: string;
  subtitle: string;
  unit: TemporalUnit;
  /** Indique si la base temporelle correspond aux séjours actifs ou aux RHS de la période */
  basis: "stay" | "rhs";
}

export interface TemporalMountainPoint {
  bucketKey: string;
  label: string;
  shortLabel: string;
  value: number;
  baseline: number;
  delta: number;
  count: number;
}

export interface TemporalMountainSeries {
  key: string;
  label: string;
  stroke: string; // Tailwind stroke/CSS hex for crisp SVG rendering
  fill: string;
  /** "higher-better" | "lower-better" | "neutral" — colore l'écart vs moyenne */
  polarity: "higher-better" | "lower-better" | "neutral";
  baseline: number;
  points: TemporalMountainPoint[];
}

export interface TemporalConformityData {
  clean: number;
  infoOnly: number;
  alertOnly: number;
  critical: number;
  total: number;
}

export interface TemporalDmsData {
  bins: { label: string; hc: number; htp: number; total: number }[];
  overallMean: number;
  overallMedian: number;
  hcMean: number;
  htpMean: number;
  total: number;
}

export interface TemporalAvqData {
  items: AvqItemDistribution[];
  avgPhy: number | null;
  avgCog: number | null;
  heavyPhyPct: number | null;
  heavyCogPct: number | null;
  rhsCount: number;
}

export interface TemporalDistributionData {
  rows: DistributionRow[];
  total: number;
}

export interface TemporalWeekdayData {
  days: WeekdayStat[];
  hcEntriesTotal: number;
  hcExitsTotal: number;
  htpVenuesTotal: number;
  htpWeekendTotal: number;
}

export interface TemporalDiagData {
  rows: DiagRankRow[];
  totalRhs: number;
  avgPerRhs?: number;
}

export interface TemporalKpiBarItem {
  bucketKey: string;
  shortLabel: string;
  label: string;
  total: number;
  segments: { key: string; label: string; value: number; colorClass: string }[];
}

export interface TemporalKpiTimelineData {
  items: TemporalKpiBarItem[];
  baseline: number;
  baselineLabel: string;
  unit: TemporalUnit;
  legend: { key: string; label: string; colorClass: string }[];
  summaryText: string;
}

export type TemporalSliceData =
  | { kind: "conformity"; current: TemporalConformityData; global: TemporalConformityData }
  | { kind: "dms"; current: TemporalDmsData; global: TemporalDmsData }
  | { kind: "cm"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "gn"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "gme"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "gl"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "gs"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "weekdayHc"; current: TemporalWeekdayData; global: TemporalWeekdayData }
  | { kind: "weekdayHtp"; current: TemporalWeekdayData; global: TemporalWeekdayData }
  | { kind: "avq"; current: TemporalAvqData; global: TemporalAvqData }
  | { kind: "intensityHc"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "intensityHtp"; current: TemporalDistributionData; global: TemporalDistributionData }
  | { kind: "topMmp"; current: TemporalDiagData; global: TemporalDiagData }
  | { kind: "topAe"; current: TemporalDiagData; global: TemporalDiagData }
  | { kind: "topDas"; current: TemporalDiagData; global: TemporalDiagData }
  | {
      kind:
        | "kpiStays"
        | "kpiDays"
        | "kpiQuality"
        | "kpiCsar"
        | "kpiValorisation"
        | "kpiAge"
        | "kpiEntriesExits"
        | "kpiDmsIqr"
        | "kpiCsarActs"
        | "kpiNoCsar"
        | "kpiJpMismatch"
        | "kpiHtpWeekend";
      current: TemporalKpiTimelineData;
      global: TemporalKpiTimelineData;
    };

export interface TemporalModel {
  meta: TemporalMetricMeta;
  granularity: TemporalGranularity;
  buckets: TemporalBucket[];
  series: TemporalMountainSeries[];
  globalData: TemporalSliceData;
  slicesByBucket: Record<string, TemporalSliceData>;
}

export const TEMPORAL_METRIC_META: Record<TemporalMetricId, TemporalMetricMeta> = {
  conformity: {
    id: "conformity",
    title: "Conformité des séjours",
    subtitle: "Part des séjours actifs par niveau de gravité maximale",
    unit: "pts",
    basis: "stay",
  },
  dms: {
    id: "dms",
    title: "Distribution de la durée de séjour (DMS)",
    subtitle: "DMS moyenne des séjours terminés (sorties sur la période) vs moyenne globale",
    unit: "j",
    basis: "stay",
  },
  cm: {
    id: "cm",
    title: "Principales catégories majeures (CM)",
    subtitle: "Part des séjours actifs par CM (top 4 global) vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  gn: {
    id: "gn",
    title: "Top Groupes Nosologiques (GN)",
    subtitle: "Part des séjours actifs par GN (top 4 global) vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  gme: {
    id: "gme",
    title: "Top Groupes Médico-Économiques (GME)",
    subtitle: "Part des séjours actifs par GME (top 4 global) vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  gl: {
    id: "gl",
    title: "Lourdeur (GL)",
    subtitle: "Part des séjours actifs par niveau de lourdeur vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  gs: {
    id: "gs",
    title: "Sévérité (GS)",
    subtitle: "Part des séjours actifs par niveau de sévérité vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  weekdayHc: {
    id: "weekdayHc",
    title: "Entrées & sorties HC par jour de la semaine",
    subtitle: "Répartition hebdomadaire des entrées/sorties HC survenant sur la période",
    unit: "pts",
    basis: "stay",
  },
  weekdayHtp: {
    id: "weekdayHtp",
    title: "Venues HTP / HDJ par jour de la semaine",
    subtitle: "Part des venues HTP par bloc de jours (lun–mer, jeu–ven, sam–dim)",
    unit: "pts",
    basis: "rhs",
  },
  avq: {
    id: "avq",
    title: "Dépendance AVQ (6 items)",
    subtitle: "Part des RHS cotés en dépendance marquée (scores 3–4) vs moyenne globale",
    unit: "pts",
    basis: "rhs",
  },
  intensityHc: {
    id: "intensityHc",
    title: "Intensité de réadaptation — HC",
    subtitle: "Part des séjours HC actifs par intensité (S / T / U / P) vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  intensityHtp: {
    id: "intensityHtp",
    title: "Intensité de réadaptation — HTP",
    subtitle: "Part des séjours HTP actifs par intensité (I / J / K / L / H) vs moyenne globale",
    unit: "pts",
    basis: "stay",
  },
  topMmp: {
    id: "topMmp",
    title: "Top MMP",
    subtitle: "Part des RHS par manifestation morbide principale (top 4) vs moyenne globale",
    unit: "pts",
    basis: "rhs",
  },
  topAe: {
    id: "topAe",
    title: "Top AE",
    subtitle: "Part des RHS par affection étiologique (top 4) vs moyenne globale",
    unit: "pts",
    basis: "rhs",
  },
  topDas: {
    id: "topDas",
    title: "Top DAS",
    subtitle: "Part des RHS mentionnant chaque DAS (top 4) vs moyenne globale",
    unit: "pts",
    basis: "rhs",
  },
  kpiStays: {
    id: "kpiStays",
    title: "Séjours actifs",
    subtitle: "Volume de séjours actifs par période (HC vs HTP) vs moyenne par période",
    unit: "séj.",
    basis: "stay",
  },
  kpiDays: {
    id: "kpiDays",
    title: "RHS & Journées de présence",
    subtitle: "Volume de journées de présence, jours lun–ven et RHS par période vs moyenne",
    unit: "nb",
    basis: "rhs",
  },
  kpiQuality: {
    id: "kpiQuality",
    title: "Qualité du codage",
    subtitle: "Anomalies des séjours actifs (critiques, alertes, info) vs moyenne par période",
    unit: "nb",
    basis: "stay",
  },
  kpiCsar: {
    id: "kpiCsar",
    title: "Points CSAR / j",
    subtitle: "Intensité moyenne en points CSAR par jour lun–ven (HC) vs moyenne globale",
    unit: "pts/j",
    basis: "rhs",
  },
  kpiValorisation: {
    id: "kpiValorisation",
    title: "Valorisation indicative (DAF / OQN)",
    subtitle: "Valorisation proratisée selon les journées de présence de la période vs moyenne",
    unit: "€",
    basis: "stay",
  },
  kpiAge: {
    id: "kpiAge",
    title: "Âge moyen des patients",
    subtitle: "Âge moyen des séjours actifs sur la période (total, F, H) vs moyenne globale",
    unit: "ans",
    basis: "stay",
  },
  kpiEntriesExits: {
    id: "kpiEntriesExits",
    title: "Entrées / Sorties",
    subtitle: "Mouvements d'entrée et de sortie survenant sur la période vs moyenne par période",
    unit: "nb",
    basis: "stay",
  },
  kpiDmsIqr: {
    id: "kpiDmsIqr",
    title: "DMS P25–P75 (IQR)",
    subtitle: "Évolution de la médiane et de l'écart interquartile des séjours terminés (sorties) vs global",
    unit: "j",
    basis: "stay",
  },
  kpiCsarActs: {
    id: "kpiCsarActs",
    title: "Actes CSAR / j",
    subtitle: "Nombre moyen d'actes CSAR par jour lun–ven (HC) et par venue (HTP) vs moyenne globale",
    unit: "actes/j",
    basis: "rhs",
  },
  kpiNoCsar: {
    id: "kpiNoCsar",
    title: "Semaines sans CSAR",
    subtitle: "Part des RHS HC/HTP sans aucun acte CSAR vs moyenne globale",
    unit: "pts",
    basis: "rhs",
  },
  kpiJpMismatch: {
    id: "kpiJpMismatch",
    title: "Écarts JP / nuitées",
    subtitle: "Séjours HC complets actifs présentant un écart entre JP et nuitées vs moyenne",
    unit: "nb",
    basis: "stay",
  },
  kpiHtpWeekend: {
    id: "kpiHtpWeekend",
    title: "HTP le week-end",
    subtitle: "RHS HTP avec présence le samedi ou le dimanche vs moyenne par période",
    unit: "nb",
    basis: "rhs",
  },
};

const MONTH_SHORT_FR = [
  "Janv.",
  "Févr.",
  "Mars",
  "Avr.",
  "Mai",
  "Juin",
  "Juil.",
  "Août",
  "Sept.",
  "Oct.",
  "Nov.",
  "Déc.",
] as const;

const MONTH_LONG_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
] as const;

const AVQ_ITEMS_META: { key: AvqItemKey; label: string; group: "physique" | "cognitif" }[] = [
  { key: "habillage", label: "Habillage", group: "physique" },
  { key: "deplacement", label: "Déplacement", group: "physique" },
  { key: "alimentation", label: "Alimentation", group: "physique" },
  { key: "continence", label: "Continence", group: "physique" },
  { key: "comportement", label: "Comportement", group: "cognitif" },
  { key: "relation", label: "Relation", group: "cognitif" },
];

const DMS_BIN_DEFS = [
  { label: "1 j", min: 0, max: 1 },
  { label: "2–7 j", min: 2, max: 7 },
  { label: "8–14 j", min: 8, max: 14 },
  { label: "15–28 j", min: 15, max: 28 },
  { label: "29–60 j", min: 29, max: 60 },
  { label: "61–90 j", min: 61, max: 90 },
  { label: "> 90 j", min: 91, max: 99999 },
] as const;

const SERIES_PALETTE = [
  { stroke: "#0d9488", fill: "rgba(13, 148, 136, 0.24)" }, // teal-600
  { stroke: "#d97706", fill: "rgba(217, 119, 6, 0.22)" },  // amber-600
  { stroke: "#4f46e5", fill: "rgba(79, 70, 229, 0.20)" },  // indigo-600
  { stroke: "#64748b", fill: "rgba(100, 116, 139, 0.20)" }, // slate-500
] as const;

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pct1(part: number, total: number): number {
  return total > 0 ? round1((part / total) * 100) : 0;
}

function medianOf(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : round1((sorted[mid - 1] + sorted[mid]) / 2);
}

function meanOf(values: number[]): number {
  if (values.length === 0) return 0;
  return round1(values.reduce((a, b) => a + b, 0) / values.length);
}

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return round1(sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo));
}

/**
 * Convertit une semaine ISO (`"2026-W04"` ou `"042026"`) en date UTC du jeudi
 * de la semaine (référence ISO 8601 pour rattacher la semaine à son mois et année).
 */
export function isoWeekToDate(weekKey: string, dayOffsetFromMonday = 3): Date | null {
  let year = 0;
  let week = 0;
  const m1 = /^(\d{4})-W(\d{2})$/.exec(weekKey);
  if (m1) {
    year = Number(m1[1]);
    week = Number(m1[2]);
  } else {
    const m2 = /^(\d{2})(\d{4})$/.exec(weekKey);
    if (m2) {
      week = Number(m2[1]);
      year = Number(m2[2]);
    }
  }
  if (!year || week < 1 || week > 53) return null;
  // 4 janvier est toujours dans la semaine ISO 1
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const jan4Day = jan4.getUTCDay() === 0 ? 7 : jan4.getUTCDay(); // 1=lun .. 7=dim
  const mondayW1 = new Date(Date.UTC(year, 0, 4 - (jan4Day - 1)));
  return new Date(mondayW1.getTime() + ((week - 1) * 7 + dayOffsetFromMonday) * 86400000);
}

function getRecordWeekKey(rec: RhsRecord): string | null {
  if (rec.weekSortKey && /^\d{4}-W\d{2}$/.test(rec.weekSortKey)) return rec.weekSortKey;
  if (rec.numSemaine && /^\d{6}$/.test(rec.numSemaine)) {
    const ww = rec.numSemaine.slice(0, 2);
    const yyyy = rec.numSemaine.slice(2, 6);
    return `${yyyy}-W${ww}`;
  }
  return null;
}

export function getRecordBucketKey(rec: RhsRecord, granularity: TemporalGranularity): string | null {
  const weekKey = getRecordWeekKey(rec);
  if (!weekKey) {
    const fallbackIso = rec.dateEntree || rec.dateSortie;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fallbackIso)) return null;
    if (granularity === "year") return fallbackIso.slice(0, 4);
    if (granularity === "month") return fallbackIso.slice(0, 7);
    return null;
  }
  if (granularity === "week") return weekKey;
  const thu = isoWeekToDate(weekKey, 3);
  if (!thu) return null;
  const y = String(thu.getUTCFullYear());
  if (granularity === "year") return y;
  const m = String(thu.getUTCMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function formatBucketLabels(
  key: string,
  granularity: TemporalGranularity,
): { label: string; shortLabel: string } {
  if (granularity === "week") {
    const m = /^(\d{4})-W(\d{2})$/.exec(key);
    if (!m) return { label: key, shortLabel: key };
    return {
      label: `Semaine ${Number(m[2])} · ${m[1]}`,
      shortLabel: `S${m[2]} ${m[1].slice(2)}`,
    };
  }
  if (granularity === "month") {
    const m = /^(\d{4})-(\d{2})$/.exec(key);
    if (!m) return { label: key, shortLabel: key };
    const idx = Math.max(0, Math.min(11, Number(m[2]) - 1));
    return {
      label: `${MONTH_LONG_FR[idx]} ${m[1]}`,
      shortLabel: `${MONTH_SHORT_FR[idx]} ${m[1].slice(2)}`,
    };
  }
  return { label: `Année ${key}`, shortLabel: key };
}

export function extractTemporalBuckets(
  stays: RhsStay[],
  granularity: TemporalGranularity,
): TemporalBucket[] {
  const map = new Map<string, { stayIds: Set<string>; rhsCount: number }>();
  for (const s of stays) {
    for (const r of s.records) {
      const key = getRecordBucketKey(r, granularity);
      if (!key) continue;
      let entry = map.get(key);
      if (!entry) {
        entry = { stayIds: new Set(), rhsCount: 0 };
        map.set(key, entry);
      }
      entry.stayIds.add(s.numSejour);
      entry.rhsCount += 1;
    }
  }
  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => {
      const { label, shortLabel } = formatBucketLabels(key, granularity);
      return {
        key,
        label,
        shortLabel,
        stayCount: val.stayIds.size,
        rhsCount: val.rhsCount,
      };
    });
}

function groupActiveDataByBucket(
  stays: RhsStay[],
  granularity: TemporalGranularity,
): Map<string, { stays: RhsStay[]; records: RhsRecord[] }> {
  const map = new Map<string, { stayMap: Map<string, RhsStay>; records: RhsRecord[] }>();
  for (const s of stays) {
    for (const r of s.records) {
      const key = getRecordBucketKey(r, granularity);
      if (!key) continue;
      let entry = map.get(key);
      if (!entry) {
        entry = { stayMap: new Map(), records: [] };
        map.set(key, entry);
      }
      entry.stayMap.set(s.numSejour, s);
      entry.records.push(r);
    }
  }
  const out = new Map<string, { stays: RhsStay[]; records: RhsRecord[] }>();
  for (const [key, v] of map.entries()) {
    out.set(key, { stays: Array.from(v.stayMap.values()), records: v.records });
  }
  return out;
}

function groupCompletedByExitBucket(
  stays: RhsStay[],
  granularity: TemporalGranularity,
): Map<string, RhsStay[]> {
  const map = new Map<string, RhsStay[]>();
  for (const s of stays) {
    if (s.inProgress || !s.exitDate) continue;
    const key = isoDateToBucketKey(s.exitDate, granularity);
    if (!key) continue;
    const list = map.get(key);
    if (list) list.push(s);
    else map.set(key, [s]);
  }
  return map;
}

function computeConformity(stays: RhsStay[]): TemporalConformityData {
  let clean = 0;
  let infoOnly = 0;
  let alertOnly = 0;
  let critical = 0;
  for (const s of stays) {
    if (s.worstSeverity === "ok") clean += 1;
    else if (s.worstSeverity === "info") infoOnly += 1;
    else if (s.worstSeverity === "alerte") alertOnly += 1;
    else critical += 1;
  }
  return { clean, infoOnly, alertOnly, critical, total: stays.length };
}

function computeDms(stays: RhsStay[]): TemporalDmsData {
  const bins = DMS_BIN_DEFS.map((b) => ({ label: b.label, hc: 0, htp: 0, total: 0 }));
  const overallVals: number[] = [];
  const hcVals: number[] = [];
  const htpVals: number[] = [];
  for (const s of stays) {
    if (s.calendarDays <= 0) continue;
    overallVals.push(s.calendarDays);
    if (s.typeHosp === "HC") hcVals.push(s.calendarDays);
    else if (s.typeHosp === "HTP") htpVals.push(s.calendarDays);
    const idx = DMS_BIN_DEFS.findIndex(
      (b) => s.calendarDays >= b.min && s.calendarDays <= b.max,
    );
    if (idx >= 0) {
      bins[idx].total += 1;
      if (s.typeHosp === "HC") bins[idx].hc += 1;
      else if (s.typeHosp === "HTP") bins[idx].htp += 1;
    }
  }
  return {
    bins,
    overallMean: meanOf(overallVals),
    overallMedian: medianOf(overallVals),
    hcMean: meanOf(hcVals),
    htpMean: meanOf(htpVals),
    total: overallVals.length,
  };
}

function buildRowsFromCounts(
  counts: Map<string, { count: number; dmsList: number[]; label: string }>,
  total: number,
  orderedKeys?: string[],
): DistributionRow[] {
  const keys = orderedKeys
    ? [
        ...orderedKeys.filter((k) => counts.has(k)),
        ...Array.from(counts.keys()).filter((k) => !orderedKeys.includes(k)),
      ]
    : Array.from(counts.keys());

  const rows: DistributionRow[] = keys.map((key) => {
    const v = counts.get(key)!;
    return {
      key,
      label: v.label,
      count: v.count,
      pct: pct1(v.count, total),
      meanDms: v.dmsList.length > 0 ? meanOf(v.dmsList) : undefined,
    };
  });
  if (!orderedKeys) {
    rows.sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
  }
  return rows;
}

function computeCmDist(stays: RhsStay[], orderedKeys?: string[]): TemporalDistributionData {
  const map = new Map<string, { count: number; dmsList: number[]; label: string }>();
  for (const s of stays) {
    if (!s.cm) continue;
    const label = `CM ${s.cm} · ${CM_LABELS[s.cm] || "Autre"}`;
    const cur = map.get(s.cm) || { count: 0, dmsList: [], label };
    cur.count += 1;
    if (s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    map.set(s.cm, cur);
  }
  const rows = buildRowsFromCounts(map, stays.length, orderedKeys);
  return { rows: orderedKeys ? rows.slice(0, 8) : rows.slice(0, 8), total: stays.length };
}

function computeIntensityDist(
  stays: RhsStay[],
  mode: "HC" | "HTP",
  orderedKeys?: string[],
): TemporalDistributionData {
  const modeStays = stays.filter((s) => s.typeHosp === mode);
  const labelMap = mode === "HC" ? HC_INTENSITY_LABELS : HTP_INTENSITY_LABELS;
  const map = new Map<string, { count: number; dmsList: number[]; label: string }>();
  for (const s of modeStays) {
    if (s.cm === "90" || s.gr.length < 5) continue;
    const code = s.gr[4];
    const label = labelMap[code] || `${code} (hors grille)`;
    const cur = map.get(code) || { count: 0, dmsList: [], label };
    cur.count += 1;
    if (s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    map.set(code, cur);
  }
  return {
    rows: buildRowsFromCounts(map, modeStays.length, orderedKeys),
    total: modeStays.length,
  };
}

function computeGnDist(stays: RhsStay[], orderedKeys?: string[]): TemporalDistributionData {
  const map = new Map<string, { count: number; dmsList: number[]; label: string }>();
  for (const s of stays) {
    if (!s.gn) continue;
    const cur = map.get(s.gn) || { count: 0, dmsList: [], label: `GN ${s.gn}` };
    cur.count += 1;
    if (s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    map.set(s.gn, cur);
  }
  const rows = buildRowsFromCounts(map, stays.length, orderedKeys);
  return { rows: rows.slice(0, 8), total: stays.length };
}

function computeGmeDist(stays: RhsStay[], orderedKeys?: string[]): TemporalDistributionData {
  const map = new Map<string, { count: number; dmsList: number[]; label: string }>();
  for (const s of stays) {
    if (!s.gme) continue;
    const cur = map.get(s.gme) || { count: 0, dmsList: [], label: s.gme };
    cur.count += 1;
    if (s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    map.set(s.gme, cur);
  }
  const rows = buildRowsFromCounts(map, stays.length, orderedKeys);
  return { rows: rows.slice(0, 8), total: stays.length };
}

function computeGlDist(stays: RhsStay[], orderedKeys?: string[]): TemporalDistributionData {
  const map = new Map<string, { count: number; dmsList: number[]; label: string }>();
  for (const s of stays) {
    if (!s.gl) continue;
    const cur = map.get(s.gl) || { count: 0, dmsList: [], label: `Niveau ${s.gl}` };
    cur.count += 1;
    if (s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    map.set(s.gl, cur);
  }
  return { rows: buildRowsFromCounts(map, stays.length, orderedKeys), total: stays.length };
}

function computeGsDist(stays: RhsStay[], orderedKeys?: string[]): TemporalDistributionData {
  const map = new Map<string, { count: number; dmsList: number[]; label: string }>();
  for (const s of stays) {
    if (!s.gs) continue;
    const label = s.gs === "0" ? "Niv. 0 (HTP / sans sev.)" : `Sévérité ${s.gs}`;
    const cur = map.get(s.gs) || { count: 0, dmsList: [], label };
    cur.count += 1;
    if (s.calendarDays > 0) cur.dmsList.push(s.calendarDays);
    map.set(s.gs, cur);
  }
  return { rows: buildRowsFromCounts(map, stays.length, orderedKeys), total: stays.length };
}

const WEEKDAY_META: { short: string; label: string; isWeekend: boolean }[] = [
  { short: "Lun", label: "Lundi", isWeekend: false },
  { short: "Mar", label: "Mardi", isWeekend: false },
  { short: "Mer", label: "Mercredi", isWeekend: false },
  { short: "Jeu", label: "Jeudi", isWeekend: false },
  { short: "Ven", label: "Vendredi", isWeekend: false },
  { short: "Sam", label: "Samedi", isWeekend: true },
  { short: "Dim", label: "Dimanche", isWeekend: true },
];

function isoDateToBucketKey(isoDate: string, granularity: TemporalGranularity): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  if (granularity === "year") return m[1];
  if (granularity === "month") return `${m[1]}-${m[2]}`;
  // Compute ISO week key YYYY-WXX
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  const dayNum = d.getUTCDay() === 0 ? 7 : d.getUTCDay();
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function emptyWeekdayStats(): WeekdayStat[] {
  return WEEKDAY_META.map((m, i) => ({
    dayIndex: i,
    short: m.short,
    label: m.label,
    hcEntries: 0,
    hcExits: 0,
    htpVenues: 0,
    isWeekend: m.isWeekend,
  }));
}

function computeWeekdayHc(
  stays: RhsStay[],
  granularity: TemporalGranularity,
  bucketKey: string | null,
): TemporalWeekdayData {
  const days = emptyWeekdayStats();
  let hcEntriesTotal = 0;
  let hcExitsTotal = 0;
  for (const s of stays) {
    if (s.typeHosp !== "HC") continue;
    if (s.entryDate) {
      const match = bucketKey === null || isoDateToBucketKey(s.entryDate, granularity) === bucketKey;
      if (match) {
        const idx = getIsoWeekdayIndex(s.entryDate);
        if (idx !== null) {
          days[idx].hcEntries += 1;
          hcEntriesTotal += 1;
        }
      }
    }
    if (s.exitDate) {
      const match = bucketKey === null || isoDateToBucketKey(s.exitDate, granularity) === bucketKey;
      if (match) {
        const idx = getIsoWeekdayIndex(s.exitDate);
        if (idx !== null) {
          days[idx].hcExits += 1;
          hcExitsTotal += 1;
        }
      }
    }
  }
  return { days, hcEntriesTotal, hcExitsTotal, htpVenuesTotal: 0, htpWeekendTotal: 0 };
}

function computeWeekdayHtp(records: RhsRecord[]): TemporalWeekdayData {
  const days = emptyWeekdayStats();
  let htpVenuesTotal = 0;
  let htpWeekendTotal = 0;
  for (const r of records) {
    if (r.typeHosp !== "HTP" || r.presence.length !== 7) continue;
    for (let i = 0; i < 7; i += 1) {
      if (r.presence[i] === "1") {
        days[i].htpVenues += 1;
        htpVenuesTotal += 1;
        if (i >= 5) htpWeekendTotal += 1;
      }
    }
  }
  return { days, hcEntriesTotal: 0, hcExitsTotal: 0, htpVenuesTotal, htpWeekendTotal };
}

function computeDiagTop(
  records: RhsRecord[],
  field: "mmp" | "ae" | "das",
  codeRefs?: RhsCodeRefMap | null,
  orderedKeys?: string[],
): TemporalDiagData {
  const map = new Map<string, { rhsCount: number; stayIds: Set<string> }>();
  let totalDasSum = 0;
  for (const r of records) {
    if (field === "das") {
      totalDasSum += r.das.length;
      const seenInRhs = new Set<string>();
      for (const raw of r.das) {
        if (!raw || seenInRhs.has(raw)) continue;
        seenInRhs.add(raw);
        let cur = map.get(raw);
        if (!cur) {
          cur = { rhsCount: 0, stayIds: new Set() };
          map.set(raw, cur);
        }
        cur.rhsCount += 1;
        cur.stayIds.add(r.numSejour);
      }
    } else {
      const code = r[field];
      if (!code) continue;
      let cur = map.get(code);
      if (!cur) {
        cur = { rhsCount: 0, stayIds: new Set() };
        map.set(code, cur);
      }
      cur.rhsCount += 1;
      cur.stayIds.add(r.numSejour);
    }
  }
  const totalRhs = records.length;
  const allRows: DiagRankRow[] = Array.from(map.entries()).map(([code, v]) => {
    const ref = codeRefs?.cim?.[code];
    return {
      code,
      displayCode: ref?.displayCode || code,
      short: ref?.short || "",
      rhsCount: v.rhsCount,
      stayCount: v.stayIds.size,
      pctRhs: pct1(v.rhsCount, totalRhs),
    };
  });
  if (orderedKeys) {
    allRows.sort((a, b) => {
      const ia = orderedKeys.indexOf(a.code);
      const ib = orderedKeys.indexOf(b.code);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return b.rhsCount - a.rhsCount || a.code.localeCompare(b.code);
    });
  } else {
    allRows.sort((a, b) => b.rhsCount - a.rhsCount || a.code.localeCompare(b.code));
  }
  return {
    rows: allRows.slice(0, 8),
    totalRhs,
    avgPerRhs: field === "das" && totalRhs > 0 ? round1(totalDasSum / totalRhs) : undefined,
  };
}

function computeAvq(records: RhsRecord[]): TemporalAvqData {
  const counts: Record<AvqItemKey, [number, number, number, number]> = {
    habillage: [0, 0, 0, 0],
    deplacement: [0, 0, 0, 0],
    alimentation: [0, 0, 0, 0],
    continence: [0, 0, 0, 0],
    comportement: [0, 0, 0, 0],
    relation: [0, 0, 0, 0],
  };
  const phyScores: number[] = [];
  const cogScores: number[] = [];
  let heavyPhyCount = 0;
  let totalPhyObs = 0;
  let heavyCogCount = 0;
  let totalCogObs = 0;

  for (const r of records) {
    if (r.avqPhy !== null) phyScores.push(r.avqPhy);
    if (r.avqCog !== null) cogScores.push(r.avqCog);
    for (const meta of AVQ_ITEMS_META) {
      const score = r.avq[meta.key];
      if (score >= 1 && score <= 4) {
        counts[meta.key][score - 1] += 1;
        if (meta.group === "physique") {
          totalPhyObs += 1;
          if (score >= 3) heavyPhyCount += 1;
        } else {
          totalCogObs += 1;
          if (score >= 3) heavyCogCount += 1;
        }
      }
    }
  }

  const items: AvqItemDistribution[] = AVQ_ITEMS_META.map((m) => {
    const c = counts[m.key];
    const total = c[0] + c[1] + c[2] + c[3];
    return {
      key: m.key,
      label: m.label,
      group: m.group,
      counts: c,
      pcts: [
        pct1(c[0], total),
        pct1(c[1], total),
        pct1(c[2], total),
        pct1(c[3], total),
      ],
      total,
    };
  });

  return {
    items,
    avgPhy: phyScores.length > 0 ? meanOf(phyScores) : null,
    avgCog: cogScores.length > 0 ? meanOf(cogScores) : null,
    heavyPhyPct: totalPhyObs > 0 ? pct1(heavyPhyCount, totalPhyObs) : null,
    heavyCogPct: totalCogObs > 0 ? pct1(heavyCogCount, totalCogObs) : null,
    rhsCount: records.filter((r) => r.avqPhy !== null || r.avqCog !== null).length,
  };
}

export function buildTemporalModel(
  stays: RhsStay[],
  granularity: TemporalGranularity,
  metric: TemporalMetricId,
  options?: { codeRefs?: RhsCodeRefMap | null },
): TemporalModel {
  const codeRefs = options?.codeRefs || null;
  const meta = TEMPORAL_METRIC_META[metric];
  const buckets = extractTemporalBuckets(stays, granularity);
  const grouped = groupActiveDataByBucket(stays, granularity);
  const allRecords = stays.flatMap((s) => s.records);
  const slicesByBucket: Record<string, TemporalSliceData> = {};

  if (metric === "conformity") {
    const global = computeConformity(stays);
    const globalData: TemporalSliceData = { kind: "conformity", current: global, global };
    const defs = [
      { key: "clean", label: "Conformes", stroke: "#059669", fill: "rgba(5, 150, 105, 0.24)", polarity: "higher-better" as const },
      { key: "infoOnly", label: "Info", stroke: "#0284c7", fill: "rgba(2, 132, 199, 0.20)", polarity: "neutral" as const },
      { key: "alertOnly", label: "Alertes", stroke: "#d97706", fill: "rgba(217, 119, 6, 0.22)", polarity: "lower-better" as const },
      { key: "critical", label: "Critiques", stroke: "#e11d48", fill: "rgba(225, 29, 72, 0.22)", polarity: "lower-better" as const },
    ];
    const series: TemporalMountainSeries[] = defs.map((d) => ({
      ...d,
      baseline: pct1(global[d.key as "clean" | "infoOnly" | "alertOnly" | "critical"], global.total),
      points: [],
    }));
    for (const b of buckets) {
      const slice = computeConformity(grouped.get(b.key)?.stays || []);
      slicesByBucket[b.key] = { kind: "conformity", current: slice, global };
      for (let i = 0; i < defs.length; i += 1) {
        const k = defs[i].key as "clean" | "infoOnly" | "alertOnly" | "critical";
        const value = pct1(slice[k], slice.total);
        const baseline = series[i].baseline;
        series[i].points.push({
          bucketKey: b.key,
          label: b.label,
          shortLabel: b.shortLabel,
          value,
          baseline,
          delta: round1(value - baseline),
          count: slice.total,
        });
      }
    }
    return { meta, granularity, buckets, series, globalData, slicesByBucket };
  }

  if (metric === "dms") {
    const completedStays = stays.filter((s) => !s.inProgress && Boolean(s.exitDate));
    const completedByExit = groupCompletedByExitBucket(stays, granularity);
    const global = computeDms(completedStays);
    const globalData: TemporalSliceData = { kind: "dms", current: global, global };
    const series: TemporalMountainSeries[] = [
      {
        key: "overall",
        label: "DMS globale (j)",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.22)",
        polarity: "neutral",
        baseline: global.overallMean,
        points: [],
      },
      {
        key: "hc",
        label: "DMS HC (j)",
        stroke: "#0d9488",
        fill: "rgba(13, 148, 136, 0.18)",
        polarity: "neutral",
        baseline: global.hcMean,
        points: [],
      },
      {
        key: "htp",
        label: "DMS HTP (j)",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.20)",
        polarity: "neutral",
        baseline: global.htpMean,
        points: [],
      },
    ];
    for (const b of buckets) {
      const slice = computeDms(completedByExit.get(b.key) || []);
      slicesByBucket[b.key] = { kind: "dms", current: slice, global };
      const vals = [slice.overallMean, slice.hcMean, slice.htpMean];
      const counts = [
        slice.total,
        slice.bins.reduce((a, x) => a + x.hc, 0),
        slice.bins.reduce((a, x) => a + x.htp, 0),
      ];
      for (let i = 0; i < series.length; i += 1) {
        const baseline = series[i].baseline;
        const value = counts[i] > 0 ? vals[i] : baseline;
        series[i].points.push({
          bucketKey: b.key,
          label: b.label,
          shortLabel: b.shortLabel,
          value,
          baseline,
          delta: counts[i] > 0 ? round1(value - baseline) : 0,
          count: counts[i],
        });
      }
    }
    // Ne garder HC/HTP que si présents globalement
    const filteredSeries = series.filter((s) =>
      s.key === "overall" ? true : s.baseline > 0,
    );
    return { meta, granularity, buckets, series: filteredSeries, globalData, slicesByBucket };
  }

  if (metric === "avq") {
    const global = computeAvq(allRecords);
    const globalData: TemporalSliceData = { kind: "avq", current: global, global };
    const series: TemporalMountainSeries[] = [
      {
        key: "phy",
        label: "Dép. physique (scores 3–4)",
        stroke: "#e11d48",
        fill: "rgba(225, 29, 72, 0.20)",
        polarity: "neutral",
        baseline: global.heavyPhyPct ?? 0,
        points: [],
      },
      {
        key: "cog",
        label: "Dép. cognitive (scores 3–4)",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.20)",
        polarity: "neutral",
        baseline: global.heavyCogPct ?? 0,
        points: [],
      },
    ];
    for (const b of buckets) {
      const slice = computeAvq(grouped.get(b.key)?.records || []);
      slicesByBucket[b.key] = { kind: "avq", current: slice, global };
      const phyVal = slice.heavyPhyPct ?? series[0].baseline;
      const cogVal = slice.heavyCogPct ?? series[1].baseline;
      series[0].points.push({
        bucketKey: b.key,
        label: b.label,
        shortLabel: b.shortLabel,
        value: phyVal,
        baseline: series[0].baseline,
        delta: slice.heavyPhyPct !== null ? round1(phyVal - series[0].baseline) : 0,
        count: slice.rhsCount,
      });
      series[1].points.push({
        bucketKey: b.key,
        label: b.label,
        shortLabel: b.shortLabel,
        value: cogVal,
        baseline: series[1].baseline,
        delta: slice.heavyCogPct !== null ? round1(cogVal - series[1].baseline) : 0,
        count: slice.rhsCount,
      });
    }
    return { meta, granularity, buckets, series, globalData, slicesByBucket };
  }

  if (metric === "weekdayHc") {
    const global = computeWeekdayHc(stays, granularity, null);
    const globalData: TemporalSliceData = { kind: "weekdayHc", current: global, global };
    const monPct = (d: TemporalWeekdayData) => pct1(d.days[0].hcEntries, d.hcEntriesTotal);
    const friExitPct = (d: TemporalWeekdayData) => pct1(d.days[4].hcExits, d.hcExitsTotal);
    const weExitPct = (d: TemporalWeekdayData) =>
      pct1(d.days[5].hcExits + d.days[6].hcExits, d.hcExitsTotal);

    const series: TemporalMountainSeries[] = [
      {
        key: "monEntry",
        label: "Entrées lundi",
        stroke: "#0d9488",
        fill: "rgba(13, 148, 136, 0.22)",
        polarity: "neutral",
        baseline: monPct(global),
        points: [],
      },
      {
        key: "friExit",
        label: "Sorties vendredi",
        stroke: "#64748b",
        fill: "rgba(100, 116, 139, 0.20)",
        polarity: "neutral",
        baseline: friExitPct(global),
        points: [],
      },
      {
        key: "weExit",
        label: "Sorties sam–dim",
        stroke: "#e11d48",
        fill: "rgba(225, 29, 72, 0.20)",
        polarity: "neutral",
        baseline: weExitPct(global),
        points: [],
      },
    ];

    for (const b of buckets) {
      const slice = computeWeekdayHc(stays, granularity, b.key);
      slicesByBucket[b.key] = { kind: "weekdayHc", current: slice, global };
      const vals = [monPct(slice), friExitPct(slice), weExitPct(slice)];
      const totals = [slice.hcEntriesTotal, slice.hcExitsTotal, slice.hcExitsTotal];
      for (let i = 0; i < series.length; i += 1) {
        const value = totals[i] > 0 ? vals[i] : series[i].baseline;
        series[i].points.push({
          bucketKey: b.key,
          label: b.label,
          shortLabel: b.shortLabel,
          value,
          baseline: series[i].baseline,
          delta: totals[i] > 0 ? round1(value - series[i].baseline) : 0,
          count: totals[i],
        });
      }
    }
    return { meta, granularity, buckets, series, globalData, slicesByBucket };
  }

  if (metric === "weekdayHtp") {
    const global = computeWeekdayHtp(allRecords);
    const globalData: TemporalSliceData = { kind: "weekdayHtp", current: global, global };
    const earlyPct = (d: TemporalWeekdayData) =>
      pct1(d.days[0].htpVenues + d.days[1].htpVenues + d.days[2].htpVenues, d.htpVenuesTotal);
    const latePct = (d: TemporalWeekdayData) =>
      pct1(d.days[3].htpVenues + d.days[4].htpVenues, d.htpVenuesTotal);
    const wePct = (d: TemporalWeekdayData) => pct1(d.htpWeekendTotal, d.htpVenuesTotal);

    const series: TemporalMountainSeries[] = [
      {
        key: "early",
        label: "Venues lun–mer",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.22)",
        polarity: "neutral",
        baseline: earlyPct(global),
        points: [],
      },
      {
        key: "late",
        label: "Venues jeu–ven",
        stroke: "#64748b",
        fill: "rgba(100, 116, 139, 0.20)",
        polarity: "neutral",
        baseline: latePct(global),
        points: [],
      },
      {
        key: "weekend",
        label: "Venues sam–dim",
        stroke: "#e11d48",
        fill: "rgba(225, 29, 72, 0.22)",
        polarity: "lower-better",
        baseline: wePct(global),
        points: [],
      },
    ];

    for (const b of buckets) {
      const slice = computeWeekdayHtp(grouped.get(b.key)?.records || []);
      slicesByBucket[b.key] = { kind: "weekdayHtp", current: slice, global };
      const vals = [earlyPct(slice), latePct(slice), wePct(slice)];
      for (let i = 0; i < series.length; i += 1) {
        const value = slice.htpVenuesTotal > 0 ? vals[i] : series[i].baseline;
        series[i].points.push({
          bucketKey: b.key,
          label: b.label,
          shortLabel: b.shortLabel,
          value,
          baseline: series[i].baseline,
          delta: slice.htpVenuesTotal > 0 ? round1(value - series[i].baseline) : 0,
          count: slice.htpVenuesTotal,
        });
      }
    }
    return { meta, granularity, buckets, series, globalData, slicesByBucket };
  }

  if (metric === "topMmp" || metric === "topAe" || metric === "topDas") {
    const field = metric === "topMmp" ? "mmp" : metric === "topAe" ? "ae" : "das";
    const global = computeDiagTop(allRecords, field, codeRefs);
    const topKeys = global.rows.map((r) => r.code);
    const seriesKeys = global.rows.slice(0, 4);
    const globalData: TemporalSliceData =
      metric === "topMmp"
        ? { kind: "topMmp", current: global, global }
        : metric === "topAe"
          ? { kind: "topAe", current: global, global }
          : { kind: "topDas", current: global, global };

    const series: TemporalMountainSeries[] = seriesKeys.map((row, idx) => ({
      key: row.code,
      label: row.displayCode,
      stroke: SERIES_PALETTE[idx % SERIES_PALETTE.length].stroke,
      fill: SERIES_PALETTE[idx % SERIES_PALETTE.length].fill,
      polarity: "neutral",
      baseline: row.pctRhs,
      points: [],
    }));

    for (const b of buckets) {
      const slice = computeDiagTop(grouped.get(b.key)?.records || [], field, codeRefs, topKeys);
      slicesByBucket[b.key] =
        metric === "topMmp"
          ? { kind: "topMmp", current: slice, global }
          : metric === "topAe"
            ? { kind: "topAe", current: slice, global }
            : { kind: "topDas", current: slice, global };

      for (let i = 0; i < seriesKeys.length; i += 1) {
        const k = seriesKeys[i].code;
        const found = slice.rows.find((r) => r.code === k);
        const value = slice.totalRhs > 0 ? (found?.pctRhs ?? 0) : series[i].baseline;
        series[i].points.push({
          bucketKey: b.key,
          label: b.label,
          shortLabel: b.shortLabel,
          value,
          baseline: series[i].baseline,
          delta: slice.totalRhs > 0 ? round1(value - series[i].baseline) : 0,
          count: slice.totalRhs,
        });
      }
    }
    return { meta, granularity, buckets, series, globalData, slicesByBucket };
  }

  if (metric === "kpiStays") {
    const items: TemporalKpiBarItem[] = [];
    const perBucket = buckets.map((b) => {
      const st = grouped.get(b.key)?.stays || [];
      const hc = st.filter((s) => s.typeHosp === "HC").length;
      const htp = st.filter((s) => s.typeHosp === "HTP").length;
      const other = Math.max(0, st.length - hc - htp);
      const inProg = st.filter((s) => s.inProgress).length;
      items.push({
        bucketKey: b.key,
        shortLabel: b.shortLabel,
        label: b.label,
        total: st.length,
        segments: [
          { key: "hc", label: "HC", value: hc, colorClass: "bg-teal-600 dark:bg-teal-500" },
          { key: "htp", label: "HTP", value: htp, colorClass: "bg-amber-500 dark:bg-amber-400" },
          ...(other > 0
            ? [{ key: "other", label: "Autre", value: other, colorClass: "bg-slate-400 dark:bg-slate-500" }]
            : []),
        ],
      });
      return { b, total: st.length, hc, htp, inProg };
    });

    const n = Math.max(1, perBucket.length);
    const avgTotal = round1(perBucket.reduce((a, x) => a + x.total, 0) / n);
    const avgHc = round1(perBucket.reduce((a, x) => a + x.hc, 0) / n);
    const avgHtp = round1(perBucket.reduce((a, x) => a + x.htp, 0) / n);
    const legend = [
      { key: "hc", label: "HC", colorClass: "bg-teal-600 dark:bg-teal-500" },
      { key: "htp", label: "HTP", colorClass: "bg-amber-500 dark:bg-amber-400" },
    ];
    const totalHc = stays.filter((s) => s.typeHosp === "HC").length;
    const totalHtp = stays.filter((s) => s.typeHosp === "HTP").length;
    const totalInProg = stays.filter((s) => s.inProgress).length;
    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgTotal,
      baselineLabel: "Moy. / période",
      unit: "séj.",
      legend,
      summaryText: `${stays.length} séj. au total · ${totalHc} HC · ${totalHtp} HTP${
        totalInProg > 0 ? ` · ${totalInProg} en cours` : ""
      }`,
    };
    const series: TemporalMountainSeries[] = [
      {
        key: "total",
        label: "Séjours actifs",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.22)",
        polarity: "neutral",
        baseline: avgTotal,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.total,
          baseline: avgTotal,
          delta: round1(x.total - avgTotal),
          count: x.total,
        })),
      },
      {
        key: "hc",
        label: "Séjours HC",
        stroke: "#0284c7",
        fill: "rgba(2, 132, 199, 0.18)",
        polarity: "neutral",
        baseline: avgHc,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.hc,
          baseline: avgHc,
          delta: round1(x.hc - avgHc),
          count: x.total,
        })),
      },
      {
        key: "htp",
        label: "Séjours HTP",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.20)",
        polarity: "neutral",
        baseline: avgHtp,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.htp,
          baseline: avgHtp,
          delta: round1(x.htp - avgHtp),
          count: x.total,
        })),
      },
    ];
    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiStays",
        global,
        current: {
          ...global,
          summaryText: `${x.total} séj. actifs · ${x.hc} HC · ${x.htp} HTP${
            x.inProg > 0 ? ` · ${x.inProg} en cours` : ""
          }`,
        },
      };
    }
    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiStays", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiDays") {
    const items: TemporalKpiBarItem[] = [];
    const perBucket = buckets.map((b) => {
      const recs = grouped.get(b.key)?.records || [];
      let hcDays = 0;
      let htpDays = 0;
      let monFriDays = 0;
      for (const r of recs) {
        if (r.typeHosp === "HTP" || r.typeHosp === "SEANCES") htpDays += r.presenceDays;
        else hcDays += r.presenceDays;
        monFriDays += r.monFriDays;
      }
      const totalDays = hcDays + htpDays;
      items.push({
        bucketKey: b.key,
        shortLabel: b.shortLabel,
        label: b.label,
        total: totalDays,
        segments: [
          { key: "hcDays", label: "Jours HC", value: hcDays, colorClass: "bg-teal-600 dark:bg-teal-500" },
          { key: "htpDays", label: "Jours HTP", value: htpDays, colorClass: "bg-amber-500 dark:bg-amber-400" },
        ],
      });
      return { b, totalDays, hcDays, htpDays, monFriDays, rhsCount: recs.length };
    });

    const n = Math.max(1, perBucket.length);
    const avgDays = round1(perBucket.reduce((a, x) => a + x.totalDays, 0) / n);
    const avgMonFri = round1(perBucket.reduce((a, x) => a + x.monFriDays, 0) / n);
    const avgRhs = round1(perBucket.reduce((a, x) => a + x.rhsCount, 0) / n);
    const sumDays = perBucket.reduce((a, x) => a + x.totalDays, 0);
    const sumMonFri = perBucket.reduce((a, x) => a + x.monFriDays, 0);
    const sumRhs = perBucket.reduce((a, x) => a + x.rhsCount, 0);
    const legend = [
      { key: "hcDays", label: "Jours HC", colorClass: "bg-teal-600 dark:bg-teal-500" },
      { key: "htpDays", label: "Jours HTP", colorClass: "bg-amber-500 dark:bg-amber-400" },
    ];
    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgDays,
      baselineLabel: "Moy. journées / période",
      unit: "nb",
      legend,
      summaryText: `${sumDays.toLocaleString("fr-FR")} j au total · ${sumRhs} RHS · ${sumMonFri.toLocaleString("fr-FR")} j lun–ven`,
    };
    const series: TemporalMountainSeries[] = [
      {
        key: "days",
        label: "Journées",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.22)",
        polarity: "neutral",
        baseline: avgDays,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.totalDays,
          baseline: avgDays,
          delta: round1(x.totalDays - avgDays),
          count: x.rhsCount,
        })),
      },
      {
        key: "monFri",
        label: "Jours lun–ven",
        stroke: "#0284c7",
        fill: "rgba(2, 132, 199, 0.18)",
        polarity: "neutral",
        baseline: avgMonFri,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.monFriDays,
          baseline: avgMonFri,
          delta: round1(x.monFriDays - avgMonFri),
          count: x.rhsCount,
        })),
      },
      {
        key: "rhs",
        label: "RHS",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.20)",
        polarity: "neutral",
        baseline: avgRhs,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.rhsCount,
          baseline: avgRhs,
          delta: round1(x.rhsCount - avgRhs),
          count: x.rhsCount,
        })),
      },
    ];
    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiDays",
        global,
        current: {
          ...global,
          summaryText: `${x.totalDays.toLocaleString("fr-FR")} j · ${x.rhsCount} RHS · ${x.monFriDays.toLocaleString("fr-FR")} j lun–ven`,
        },
      };
    }
    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiDays", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiQuality") {
    const items: TemporalKpiBarItem[] = [];
    const perBucket = buckets.map((b) => {
      const st = grouped.get(b.key)?.stays || [];
      const seen = new Set<string>();
      let critical = 0;
      let alert = 0;
      let info = 0;
      let cleanStays = 0;
      for (const s of st) {
        if (s.worstSeverity === "ok") cleanStays += 1;
        for (const iss of s.issues) {
          if (seen.has(iss.id)) continue;
          seen.add(iss.id);
          if (iss.severity === "critique") critical += 1;
          else if (iss.severity === "alerte") alert += 1;
          else info += 1;
        }
      }
      const total = critical + alert + info;
      items.push({
        bucketKey: b.key,
        shortLabel: b.shortLabel,
        label: b.label,
        total,
        segments: [
          { key: "critical", label: "Critiques", value: critical, colorClass: "bg-rose-600 dark:bg-rose-500" },
          { key: "alert", label: "Alertes", value: alert, colorClass: "bg-amber-500 dark:bg-amber-400" },
          { key: "info", label: "Info", value: info, colorClass: "bg-sky-500 dark:bg-sky-400" },
        ],
      });
      return { b, critical, alert, info, total, stayCount: st.length, cleanPct: pct1(cleanStays, st.length) };
    });

    const n = Math.max(1, perBucket.length);
    const avgCrit = round1(perBucket.reduce((a, x) => a + x.critical, 0) / n);
    const avgAlert = round1(perBucket.reduce((a, x) => a + x.alert, 0) / n);
    const avgInfo = round1(perBucket.reduce((a, x) => a + x.info, 0) / n);
    const avgTotal = round1(perBucket.reduce((a, x) => a + x.total, 0) / n);

    const gSeen = new Set<string>();
    let gCrit = 0;
    let gAlert = 0;
    let gInfo = 0;
    let gClean = 0;
    for (const s of stays) {
      if (s.worstSeverity === "ok") gClean += 1;
      for (const iss of s.issues) {
        if (gSeen.has(iss.id)) continue;
        gSeen.add(iss.id);
        if (iss.severity === "critique") gCrit += 1;
        else if (iss.severity === "alerte") gAlert += 1;
        else gInfo += 1;
      }
    }

    const legend = [
      { key: "critical", label: "Critiques", colorClass: "bg-rose-600 dark:bg-rose-500" },
      { key: "alert", label: "Alertes", colorClass: "bg-amber-500 dark:bg-amber-400" },
      { key: "info", label: "Info", colorClass: "bg-sky-500 dark:bg-sky-400" },
    ];
    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgTotal,
      baselineLabel: "Moy. anomalies / période",
      unit: "nb",
      legend,
      summaryText: `${gCrit} critiques · ${gAlert} alertes · ${gInfo} info · ${pct1(gClean, stays.length).toLocaleString("fr-FR")}% conformes`,
    };
    const series: TemporalMountainSeries[] = [
      {
        key: "critical",
        label: "Critiques",
        stroke: "#e11d48",
        fill: "rgba(225, 29, 72, 0.22)",
        polarity: "lower-better",
        baseline: avgCrit,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.critical,
          baseline: avgCrit,
          delta: round1(x.critical - avgCrit),
          count: x.stayCount,
        })),
      },
      {
        key: "alert",
        label: "Alertes",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.20)",
        polarity: "lower-better",
        baseline: avgAlert,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.alert,
          baseline: avgAlert,
          delta: round1(x.alert - avgAlert),
          count: x.stayCount,
        })),
      },
      {
        key: "info",
        label: "Info",
        stroke: "#0284c7",
        fill: "rgba(2, 132, 199, 0.18)",
        polarity: "neutral",
        baseline: avgInfo,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.info,
          baseline: avgInfo,
          delta: round1(x.info - avgInfo),
          count: x.stayCount,
        })),
      },
    ];
    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiQuality",
        global,
        current: {
          ...global,
          summaryText: `${x.critical} critiques · ${x.alert} alertes · ${x.info} info · ${x.cleanPct.toLocaleString("fr-FR")}% conformes`,
        },
      };
    }
    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiQuality", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiCsar") {
    const calcCsar = (recs: RhsRecord[]) => {
      let hcPts = 0;
      let hcMonFri = 0;
      let htpPts = 0;
      let htpVenues = 0;
      let allPts = 0;
      let allDays = 0;
      let actCount = 0;
      for (const r of recs) {
        let rPts = 0;
        for (const a of r.csarActs) {
          rPts += a.points || 0;
          actCount += a.count || 1;
        }
        allPts += rPts;
        allDays += r.presenceDays;
        if (r.typeHosp === "HC") {
          hcPts += rPts;
          hcMonFri += r.monFriDays;
        } else if (r.typeHosp === "HTP") {
          htpPts += rPts;
          htpVenues += r.presenceDays;
        }
      }
      const overall =
        hcMonFri > 0
          ? round1(hcPts / hcMonFri)
          : allDays > 0
            ? round1(allPts / allDays)
            : 0;
      const htpAvg = htpVenues > 0 ? round1(htpPts / htpVenues) : null;
      return { overall, htpAvg, hcPts, hcMonFri, htpPts, htpVenues, actCount, hasObs: hcMonFri > 0 || allDays > 0 };
    };

    const gStats = calcCsar(allRecords);
    const perBucket = buckets.map((b) => ({
      b,
      ...calcCsar(grouped.get(b.key)?.records || []),
    }));

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.overall,
      segments: [
        {
          key: "csar",
          label: "Points CSAR / j (HC)",
          value: x.overall,
          colorClass: "bg-teal-600 dark:bg-teal-500",
        },
      ],
    }));

    const legend = [
      { key: "csar", label: "Points CSAR / j (HC lun–ven)", colorClass: "bg-teal-600 dark:bg-teal-500" },
    ];
    const global: TemporalKpiTimelineData = {
      items,
      baseline: gStats.overall,
      baselineLabel: "Moy. globale",
      unit: "pts/j",
      legend,
      summaryText: `${gStats.overall.toLocaleString("fr-FR")} pts/j · ${gStats.actCount} actes${
        gStats.htpAvg !== null ? ` · HTP ${gStats.htpAvg.toLocaleString("fr-FR")} pts/venue` : ""
      }`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "hc",
        label: "CSAR pts / j (HC)",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.24)",
        polarity: "neutral",
        baseline: gStats.overall,
        points: perBucket.map((x) => {
          const val = x.hasObs ? x.overall : gStats.overall;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: gStats.overall,
            delta: x.hasObs ? round1(val - gStats.overall) : 0,
            count: x.actCount,
          };
        }),
      },
      ...(gStats.htpAvg !== null
        ? [
            {
              key: "htp",
              label: "CSAR pts / venue (HTP)",
              stroke: "#d97706",
              fill: "rgba(217, 119, 6, 0.20)",
              polarity: "neutral" as const,
              baseline: gStats.htpAvg,
              points: perBucket.map((x) => {
                const val = x.htpAvg !== null ? x.htpAvg : gStats.htpAvg!;
                return {
                  bucketKey: x.b.key,
                  label: x.b.label,
                  shortLabel: x.b.shortLabel,
                  value: val,
                  baseline: gStats.htpAvg!,
                  delta: x.htpAvg !== null ? round1(val - gStats.htpAvg!) : 0,
                  count: x.htpVenues,
                };
              }),
            },
          ]
        : []),
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiCsar",
        global,
        current: {
          ...global,
          summaryText: `${x.overall.toLocaleString("fr-FR")} pts/j · ${x.actCount} actes${
            x.htpAvg !== null ? ` · HTP ${x.htpAvg.toLocaleString("fr-FR")} pts/venue` : ""
          }`,
        },
      };
    }
    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiCsar", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiValorisation") {
    const stayById = new Map(stays.map((s) => [s.numSejour, s]));
    const perBucket = buckets.map((b) => {
      const recs = grouped.get(b.key)?.records || [];
      const stayDays = new Map<string, { days: number; rhs: number }>();
      for (const r of recs) {
        const cur = stayDays.get(r.numSejour) || { days: 0, rhs: 0 };
        cur.days += r.presenceDays;
        cur.rhs += 1;
        stayDays.set(r.numSejour, cur);
      }
      let daf = 0;
      let oqn = 0;
      let pricedStays = 0;
      for (const [id, share] of stayDays.entries()) {
        const s = stayById.get(id);
        if (!s || (s.estimatedDaf === null && s.estimatedOqn === null)) continue;
        const frac =
          s.presenceDays > 0
            ? share.days / s.presenceDays
            : s.records.length > 0
              ? share.rhs / s.records.length
              : 0;
        if (s.estimatedDaf !== null) daf += s.estimatedDaf * frac;
        if (s.estimatedOqn !== null) oqn += s.estimatedOqn * frac;
        pricedStays += 1;
      }
      return { b, daf: Math.round(daf), oqn: Math.round(oqn), pricedStays };
    });

    const n = Math.max(1, perBucket.length);
    const totalDaf = Math.round(stays.reduce((a, s) => a + (s.estimatedDaf || 0), 0));
    const totalOqn = Math.round(stays.reduce((a, s) => a + (s.estimatedOqn || 0), 0));
    const totalPriced = stays.filter((s) => s.estimatedDaf !== null || s.estimatedOqn !== null).length;
    const avgDaf = Math.round(totalDaf / n);
    const avgOqn = Math.round(totalOqn / n);
    const fmtEur = (v: number) => `${Math.round(v).toLocaleString("fr-FR")} €`;

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.daf,
      segments: [
        { key: "daf", label: "DAF estimé", value: x.daf, colorClass: "bg-teal-600 dark:bg-teal-500" },
      ],
    }));

    const legend = [
      { key: "daf", label: "DAF estimé (proratisé)", colorClass: "bg-teal-600 dark:bg-teal-500" },
    ];
    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgDaf,
      baselineLabel: "Moy. DAF / période",
      unit: "€",
      legend,
      summaryText: `DAF ${fmtEur(totalDaf)} · OQN ${fmtEur(totalOqn)} · ${totalPriced} séj. valorisés`,
    };
    const series: TemporalMountainSeries[] = [
      {
        key: "daf",
        label: "DAF estimé",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.24)",
        polarity: "neutral",
        baseline: avgDaf,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.daf,
          baseline: avgDaf,
          delta: Math.round(x.daf - avgDaf),
          count: x.pricedStays,
        })),
      },
      {
        key: "oqn",
        label: "OQN estimé",
        stroke: "#0284c7",
        fill: "rgba(2, 132, 199, 0.18)",
        polarity: "neutral",
        baseline: avgOqn,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.oqn,
          baseline: avgOqn,
          delta: Math.round(x.oqn - avgOqn),
          count: x.pricedStays,
        })),
      },
    ];
    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiValorisation",
        global,
        current: {
          ...global,
          summaryText: `DAF ${fmtEur(x.daf)} · OQN ${fmtEur(x.oqn)} · ${x.pricedStays} séj. valorisés`,
        },
      };
    }
    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiValorisation", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiAge") {
    const calcAge = (subset: RhsStay[]) => {
      const all = subset.map((s) => s.age).filter((v): v is number => v !== null);
      const fem = subset.filter((s) => s.sexe === "2" && s.age !== null).map((s) => s.age as number);
      const male = subset.filter((s) => s.sexe === "1" && s.age !== null).map((s) => s.age as number);
      const knownSex = subset.filter((s) => s.sexe === "1" || s.sexe === "2");
      const femalePct =
        knownSex.length > 0
          ? pct1(knownSex.filter((s) => s.sexe === "2").length, knownSex.length)
          : null;
      return {
        avg: all.length > 0 ? meanOf(all) : null,
        avgF: fem.length > 0 ? meanOf(fem) : null,
        avgM: male.length > 0 ? meanOf(male) : null,
        count: all.length,
        fCount: fem.length,
        mCount: male.length,
        femalePct,
        malePct: femalePct !== null ? round1(100 - femalePct) : null,
      };
    };

    const g = calcAge(stays);
    const perBucket = buckets.map((b) => ({
      b,
      ...calcAge(grouped.get(b.key)?.stays || []),
    }));

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.avg ?? 0,
      segments: [
        {
          key: "age",
          label: "Âge moyen (ans)",
          value: x.avg ?? 0,
          colorClass: "bg-teal-600 dark:bg-teal-500",
        },
      ],
    }));

    const baseAll = g.avg ?? 0;
    const fmtSex = (f: number | null, m: number | null) =>
      f !== null && m !== null ? ` · ${Math.round(f)}% F · ${Math.round(m)}% H` : "";

    const global: TemporalKpiTimelineData = {
      items,
      baseline: baseAll,
      baselineLabel: "Moy. globale",
      unit: "ans",
      legend: [{ key: "age", label: "Âge moyen (ans)", colorClass: "bg-teal-600 dark:bg-teal-500" }],
      summaryText:
        g.avg !== null
          ? `${g.avg.toLocaleString("fr-FR")} ans${fmtSex(g.femalePct, g.malePct)} · ${g.count} séj.`
          : "Âge non renseigné",
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "all",
        label: "Âge moyen",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.24)",
        polarity: "neutral",
        baseline: baseAll,
        points: perBucket.map((x) => {
          const val = x.avg !== null ? x.avg : baseAll;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: baseAll,
            delta: x.avg !== null ? round1(val - baseAll) : 0,
            count: x.count,
          };
        }),
      },
      ...(g.avgF !== null
        ? [
            {
              key: "female",
              label: "Âge moyen (F)",
              stroke: "#e11d48",
              fill: "rgba(225, 29, 72, 0.16)",
              polarity: "neutral" as const,
              baseline: g.avgF,
              points: perBucket.map((x) => {
                const val = x.avgF !== null ? x.avgF : g.avgF!;
                return {
                  bucketKey: x.b.key,
                  label: x.b.label,
                  shortLabel: x.b.shortLabel,
                  value: val,
                  baseline: g.avgF!,
                  delta: x.avgF !== null ? round1(val - g.avgF!) : 0,
                  count: x.fCount,
                };
              }),
            },
          ]
        : []),
      ...(g.avgM !== null
        ? [
            {
              key: "male",
              label: "Âge moyen (H)",
              stroke: "#0284c7",
              fill: "rgba(2, 132, 199, 0.16)",
              polarity: "neutral" as const,
              baseline: g.avgM,
              points: perBucket.map((x) => {
                const val = x.avgM !== null ? x.avgM : g.avgM!;
                return {
                  bucketKey: x.b.key,
                  label: x.b.label,
                  shortLabel: x.b.shortLabel,
                  value: val,
                  baseline: g.avgM!,
                  delta: x.avgM !== null ? round1(val - g.avgM!) : 0,
                  count: x.mCount,
                };
              }),
            },
          ]
        : []),
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiAge",
        global,
        current: {
          ...global,
          summaryText:
            x.avg !== null
              ? `${x.avg.toLocaleString("fr-FR")} ans${fmtSex(x.femalePct, x.malePct)} · ${x.count} séj.`
              : "Âge non renseigné sur cette période",
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiAge", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiEntriesExits") {
    const entryByBucket = new Map<string, number>();
    const exitByBucket = new Map<string, number>();
    let totalEntries = 0;
    let totalExits = 0;
    for (const s of stays) {
      if (s.entryDate) {
        totalEntries += 1;
        const bk = isoDateToBucketKey(s.entryDate, granularity);
        if (bk) entryByBucket.set(bk, (entryByBucket.get(bk) || 0) + 1);
      }
      if (s.exitDate) {
        totalExits += 1;
        const bk = isoDateToBucketKey(s.exitDate, granularity);
        if (bk) exitByBucket.set(bk, (exitByBucket.get(bk) || 0) + 1);
      }
    }

    const perBucket = buckets.map((b) => {
      const entries = entryByBucket.get(b.key) || 0;
      const exits = exitByBucket.get(b.key) || 0;
      const inProg = (grouped.get(b.key)?.stays || []).filter((s) => s.inProgress).length;
      return { b, entries, exits, total: entries + exits, inProg };
    });

    const n = Math.max(1, perBucket.length);
    const avgTotal = round1(perBucket.reduce((a, x) => a + x.total, 0) / n);
    const avgEntries = round1(perBucket.reduce((a, x) => a + x.entries, 0) / n);
    const avgExits = round1(perBucket.reduce((a, x) => a + x.exits, 0) / n);
    const avgInProg = round1(perBucket.reduce((a, x) => a + x.inProg, 0) / n);
    const totalInProg = stays.filter((s) => s.inProgress).length;

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.total,
      segments: [
        { key: "entries", label: "Entrées", value: x.entries, colorClass: "bg-teal-600 dark:bg-teal-500" },
        { key: "exits", label: "Sorties", value: x.exits, colorClass: "bg-slate-500 dark:bg-slate-400" },
      ],
    }));

    const legend = [
      { key: "entries", label: "Entrées", colorClass: "bg-teal-600 dark:bg-teal-500" },
      { key: "exits", label: "Sorties", colorClass: "bg-slate-500 dark:bg-slate-400" },
    ];
    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgTotal,
      baselineLabel: "Moy. mouvements / période",
      unit: "nb",
      legend,
      summaryText: `${totalEntries} entrées · ${totalExits} sorties · ${totalInProg} en cours`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "entries",
        label: "Entrées",
        stroke: "#0d9488",
        fill: "rgba(13, 148, 136, 0.24)",
        polarity: "neutral",
        baseline: avgEntries,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.entries,
          baseline: avgEntries,
          delta: round1(x.entries - avgEntries),
          count: x.total,
        })),
      },
      {
        key: "exits",
        label: "Sorties",
        stroke: "#64748b",
        fill: "rgba(100, 116, 139, 0.20)",
        polarity: "neutral",
        baseline: avgExits,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.exits,
          baseline: avgExits,
          delta: round1(x.exits - avgExits),
          count: x.total,
        })),
      },
      ...(totalInProg > 0
        ? [
            {
              key: "inProgress",
              label: "En cours (actifs)",
              stroke: "#d97706",
              fill: "rgba(217, 119, 6, 0.18)",
              polarity: "neutral" as const,
              baseline: avgInProg,
              points: perBucket.map((x) => ({
                bucketKey: x.b.key,
                label: x.b.label,
                shortLabel: x.b.shortLabel,
                value: x.inProg,
                baseline: avgInProg,
                delta: round1(x.inProg - avgInProg),
                count: x.inProg,
              })),
            },
          ]
        : []),
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiEntriesExits",
        global,
        current: {
          ...global,
          summaryText: `${x.entries} entrée(s) · ${x.exits} sortie(s) · ${x.inProg} en cours`,
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiEntriesExits", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiDmsIqr") {
    const calcIqr = (subset: RhsStay[]) => {
      const vals = subset
        .map((s) => s.calendarDays)
        .filter((v) => v > 0)
        .sort((a, b) => a - b);
      if (vals.length === 0) {
        return { count: 0, p25: 0, median: 0, p75: 0, min: 0, max: 0 };
      }
      return {
        count: vals.length,
        p25: percentileSorted(vals, 25),
        median: percentileSorted(vals, 50),
        p75: percentileSorted(vals, 75),
        min: vals[0],
        max: vals[vals.length - 1],
      };
    };

    const completedStays = stays.filter((s) => !s.inProgress && Boolean(s.exitDate));
    const completedByExit = groupCompletedByExitBucket(stays, granularity);
    const g = calcIqr(completedStays);
    const perBucket = buckets.map((b) => ({
      b,
      ...calcIqr(completedByExit.get(b.key) || []),
    }));

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.median,
      segments: [
        {
          key: "median",
          label: "DMS médiane (j)",
          value: x.median,
          colorClass: "bg-teal-600 dark:bg-teal-500",
        },
      ],
    }));

    const global: TemporalKpiTimelineData = {
      items,
      baseline: g.median,
      baselineLabel: "Médiane globale",
      unit: "j",
      legend: [{ key: "median", label: "DMS médiane (j)", colorClass: "bg-teal-600 dark:bg-teal-500" }],
      summaryText: `IQR ${g.p25.toLocaleString("fr-FR")}–${g.p75.toLocaleString("fr-FR")} j · Méd. ${g.median.toLocaleString("fr-FR")} j · Min ${g.min} · Max ${g.max} j`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "p25",
        label: "P25",
        stroke: "#0284c7",
        fill: "rgba(2, 132, 199, 0.16)",
        polarity: "neutral",
        baseline: g.p25,
        points: perBucket.map((x) => {
          const val = x.count > 0 ? x.p25 : g.p25;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: g.p25,
            delta: x.count > 0 ? round1(val - g.p25) : 0,
            count: x.count,
          };
        }),
      },
      {
        key: "median",
        label: "Médiane",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.24)",
        polarity: "neutral",
        baseline: g.median,
        points: perBucket.map((x) => {
          const val = x.count > 0 ? x.median : g.median;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: g.median,
            delta: x.count > 0 ? round1(val - g.median) : 0,
            count: x.count,
          };
        }),
      },
      {
        key: "p75",
        label: "P75",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.18)",
        polarity: "neutral",
        baseline: g.p75,
        points: perBucket.map((x) => {
          const val = x.count > 0 ? x.p75 : g.p75;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: g.p75,
            delta: x.count > 0 ? round1(val - g.p75) : 0,
            count: x.count,
          };
        }),
      },
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiDmsIqr",
        global,
        current: {
          ...global,
          summaryText:
            x.count > 0
              ? `${x.count} sortie(s) · IQR ${x.p25.toLocaleString("fr-FR")}–${x.p75.toLocaleString("fr-FR")} j · Méd. ${x.median.toLocaleString("fr-FR")} j · Min ${x.min} · Max ${x.max} j`
              : "Aucune sortie avec DMS valide sur cette période",
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiDmsIqr", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiCsarActs") {
    const calcActs = (recs: RhsRecord[]) => {
      let hcActs = 0;
      let hcMonFri = 0;
      let htpActs = 0;
      let htpVenues = 0;
      let allActs = 0;
      let allDays = 0;
      for (const r of recs) {
        let rActs = 0;
        for (const a of r.csarActs) rActs += a.count || 1;
        allActs += rActs;
        allDays += r.presenceDays;
        if (r.typeHosp === "HC") {
          hcActs += rActs;
          hcMonFri += r.monFriDays;
        } else if (r.typeHosp === "HTP") {
          htpActs += rActs;
          htpVenues += r.presenceDays;
        }
      }
      const hcRate =
        hcMonFri > 0
          ? round1(hcActs / hcMonFri)
          : allDays > 0
            ? round1(allActs / allDays)
            : 0;
      const htpRate = htpVenues > 0 ? round1(htpActs / htpVenues) : null;
      return {
        hcRate,
        htpRate,
        hcActs,
        hcMonFri,
        htpActs,
        htpVenues,
        allActs,
        hasObs: hcMonFri > 0 || allDays > 0,
      };
    };

    const g = calcActs(allRecords);
    const perBucket = buckets.map((b) => ({
      b,
      ...calcActs(grouped.get(b.key)?.records || []),
    }));

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.hcRate,
      segments: [
        {
          key: "hcActs",
          label: "Actes / j (HC lun–ven)",
          value: x.hcRate,
          colorClass: "bg-teal-600 dark:bg-teal-500",
        },
      ],
    }));

    const global: TemporalKpiTimelineData = {
      items,
      baseline: g.hcRate,
      baselineLabel: "Moy. globale (HC)",
      unit: "actes/j",
      legend: [{ key: "hcActs", label: "Actes CSAR / j (HC lun–ven)", colorClass: "bg-teal-600 dark:bg-teal-500" }],
      summaryText: `HC ${g.hcRate.toLocaleString("fr-FR")} actes/j${
        g.htpRate !== null ? ` · HTP ${g.htpRate.toLocaleString("fr-FR")} / venue` : ""
      } · ${g.allActs} actes`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "hc",
        label: "HC (actes / j)",
        stroke: "#0f766e",
        fill: "rgba(15, 118, 110, 0.24)",
        polarity: "neutral",
        baseline: g.hcRate,
        points: perBucket.map((x) => {
          const val = x.hasObs ? x.hcRate : g.hcRate;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: g.hcRate,
            delta: x.hasObs ? round1(val - g.hcRate) : 0,
            count: x.hcActs,
          };
        }),
      },
      ...(g.htpRate !== null
        ? [
            {
              key: "htp",
              label: "HTP (actes / venue)",
              stroke: "#d97706",
              fill: "rgba(217, 119, 6, 0.20)",
              polarity: "neutral" as const,
              baseline: g.htpRate,
              points: perBucket.map((x) => {
                const val = x.htpRate !== null ? x.htpRate : g.htpRate!;
                return {
                  bucketKey: x.b.key,
                  label: x.b.label,
                  shortLabel: x.b.shortLabel,
                  value: val,
                  baseline: g.htpRate!,
                  delta: x.htpRate !== null ? round1(val - g.htpRate!) : 0,
                  count: x.htpVenues,
                };
              }),
            },
          ]
        : []),
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiCsarActs",
        global,
        current: {
          ...global,
          summaryText: `HC ${x.hcRate.toLocaleString("fr-FR")} actes/j${
            x.htpRate !== null ? ` · HTP ${x.htpRate.toLocaleString("fr-FR")} / venue` : ""
          } · ${x.allActs} actes`,
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiCsarActs", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiNoCsar") {
    const calcNoCsar = (recs: RhsRecord[]) => {
      let eligible = 0;
      let missing = 0;
      let hcElig = 0;
      let hcMiss = 0;
      let htpElig = 0;
      let htpMiss = 0;
      for (const r of recs) {
        if (r.typeHosp !== "HC" && r.typeHosp !== "HTP") continue;
        const acts = r.csarActs.reduce((acc, a) => acc + (a.count || 1), 0);
        eligible += 1;
        if (acts === 0) missing += 1;
        if (r.typeHosp === "HC") {
          hcElig += 1;
          if (acts === 0) hcMiss += 1;
        } else {
          htpElig += 1;
          if (acts === 0) htpMiss += 1;
        }
      }
      return {
        eligible,
        missing,
        pct: pct1(missing, eligible),
        hcElig,
        hcMiss,
        hcPct: hcElig > 0 ? pct1(hcMiss, hcElig) : null,
        htpElig,
        htpMiss,
        htpPct: htpElig > 0 ? pct1(htpMiss, htpElig) : null,
      };
    };

    const g = calcNoCsar(allRecords);
    const perBucket = buckets.map((b) => ({
      b,
      ...calcNoCsar(grouped.get(b.key)?.records || []),
    }));

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.pct,
      segments: [
        {
          key: "noCsar",
          label: "% RHS sans CSAR",
          value: x.pct,
          colorClass: "bg-amber-500 dark:bg-amber-400",
        },
      ],
    }));

    const global: TemporalKpiTimelineData = {
      items,
      baseline: g.pct,
      baselineLabel: "Moy. globale",
      unit: "pts",
      legend: [{ key: "noCsar", label: "Part de RHS sans CSAR (%)", colorClass: "bg-amber-500 dark:bg-amber-400" }],
      summaryText: `${g.pct.toLocaleString("fr-FR")}% (${g.missing} / ${g.eligible} RHS sans CSAR)`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "overall",
        label: "Global sans CSAR",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.24)",
        polarity: "lower-better",
        baseline: g.pct,
        points: perBucket.map((x) => {
          const val = x.eligible > 0 ? x.pct : g.pct;
          return {
            bucketKey: x.b.key,
            label: x.b.label,
            shortLabel: x.b.shortLabel,
            value: val,
            baseline: g.pct,
            delta: x.eligible > 0 ? round1(val - g.pct) : 0,
            count: x.eligible,
          };
        }),
      },
      ...(g.hcPct !== null
        ? [
            {
              key: "hc",
              label: "HC sans CSAR",
              stroke: "#0f766e",
              fill: "rgba(15, 118, 110, 0.16)",
              polarity: "lower-better" as const,
              baseline: g.hcPct,
              points: perBucket.map((x) => {
                const val = x.hcPct !== null ? x.hcPct : g.hcPct!;
                return {
                  bucketKey: x.b.key,
                  label: x.b.label,
                  shortLabel: x.b.shortLabel,
                  value: val,
                  baseline: g.hcPct!,
                  delta: x.hcPct !== null ? round1(val - g.hcPct!) : 0,
                  count: x.hcElig,
                };
              }),
            },
          ]
        : []),
      ...(g.htpPct !== null
        ? [
            {
              key: "htp",
              label: "HTP sans CSAR",
              stroke: "#e11d48",
              fill: "rgba(225, 29, 72, 0.16)",
              polarity: "lower-better" as const,
              baseline: g.htpPct,
              points: perBucket.map((x) => {
                const val = x.htpPct !== null ? x.htpPct : g.htpPct!;
                return {
                  bucketKey: x.b.key,
                  label: x.b.label,
                  shortLabel: x.b.shortLabel,
                  value: val,
                  baseline: g.htpPct!,
                  delta: x.htpPct !== null ? round1(val - g.htpPct!) : 0,
                  count: x.htpElig,
                };
              }),
            },
          ]
        : []),
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiNoCsar",
        global,
        current: {
          ...global,
          summaryText: `${x.pct.toLocaleString("fr-FR")}% (${x.missing} / ${x.eligible} RHS sans CSAR)`,
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiNoCsar", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiJpMismatch") {
    const perBucket = buckets.map((b) => {
      const st = grouped.get(b.key)?.stays || [];
      const mismatches = st.filter((s) => s.jpMatchesNights === false).length;
      const checked = st.filter((s) => s.jpMatchesNights !== null).length;
      return { b, mismatches, checked };
    });

    const n = Math.max(1, perBucket.length);
    const totalMismatch = stays.filter((s) => s.jpMatchesNights === false).length;
    const totalChecked = stays.filter((s) => s.jpMatchesNights !== null).length;
    const avgMismatch = round1(perBucket.reduce((a, x) => a + x.mismatches, 0) / n);

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.mismatches,
      segments: [
        {
          key: "mismatch",
          label: "Écarts JP / nuitées",
          value: x.mismatches,
          colorClass: "bg-amber-500 dark:bg-amber-400",
        },
      ],
    }));

    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgMismatch,
      baselineLabel: "Moy. écarts / période",
      unit: "nb",
      legend: [{ key: "mismatch", label: "Séjours HC avec écart JP / nuitées", colorClass: "bg-amber-500 dark:bg-amber-400" }],
      summaryText: `${totalMismatch} écart(s) sur ${totalChecked} séjour(s) HC vérifiés`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "mismatch",
        label: "Écarts JP / nuitées",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.24)",
        polarity: "lower-better",
        baseline: avgMismatch,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.mismatches,
          baseline: avgMismatch,
          delta: round1(x.mismatches - avgMismatch),
          count: x.checked,
        })),
      },
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiJpMismatch",
        global,
        current: {
          ...global,
          summaryText: `${x.mismatches} écart(s) sur ${x.checked} séjour(s) HC actifs vérifiés`,
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiJpMismatch", current: global, global },
      slicesByBucket,
    };
  }

  if (metric === "kpiHtpWeekend") {
    const calcHtpWe = (recs: RhsRecord[]) => {
      let rhsCount = 0;
      let satVenues = 0;
      let sunVenues = 0;
      for (const r of recs) {
        if (r.typeHosp !== "HTP" || r.presence.length !== 7) continue;
        const sat = r.presence[5] === "1";
        const sun = r.presence[6] === "1";
        if (sat) satVenues += 1;
        if (sun) sunVenues += 1;
        if (sat || sun) rhsCount += 1;
      }
      return { rhsCount, satVenues, sunVenues, venues: satVenues + sunVenues };
    };

    const g = calcHtpWe(allRecords);
    const perBucket = buckets.map((b) => ({
      b,
      ...calcHtpWe(grouped.get(b.key)?.records || []),
    }));

    const n = Math.max(1, perBucket.length);
    const avgRhs = round1(perBucket.reduce((a, x) => a + x.rhsCount, 0) / n);
    const avgVenues = round1(perBucket.reduce((a, x) => a + x.venues, 0) / n);

    const items: TemporalKpiBarItem[] = perBucket.map((x) => ({
      bucketKey: x.b.key,
      shortLabel: x.b.shortLabel,
      label: x.b.label,
      total: x.rhsCount,
      segments: [
        {
          key: "htpWe",
          label: "RHS HTP sam./dim.",
          value: x.rhsCount,
          colorClass: "bg-rose-600 dark:bg-rose-500",
        },
      ],
    }));

    const global: TemporalKpiTimelineData = {
      items,
      baseline: avgRhs,
      baselineLabel: "Moy. RHS / période",
      unit: "nb",
      legend: [{ key: "htpWe", label: "RHS HTP avec présence sam./dim.", colorClass: "bg-rose-600 dark:bg-rose-500" }],
      summaryText: `${g.rhsCount} RHS HTP week-end (${g.satVenues} sam. · ${g.sunVenues} dim.)`,
    };

    const series: TemporalMountainSeries[] = [
      {
        key: "rhs",
        label: "RHS HTP sam./dim.",
        stroke: "#e11d48",
        fill: "rgba(225, 29, 72, 0.24)",
        polarity: "lower-better",
        baseline: avgRhs,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.rhsCount,
          baseline: avgRhs,
          delta: round1(x.rhsCount - avgRhs),
          count: x.rhsCount,
        })),
      },
      {
        key: "venues",
        label: "Venues sam./dim.",
        stroke: "#d97706",
        fill: "rgba(217, 119, 6, 0.18)",
        polarity: "lower-better",
        baseline: avgVenues,
        points: perBucket.map((x) => ({
          bucketKey: x.b.key,
          label: x.b.label,
          shortLabel: x.b.shortLabel,
          value: x.venues,
          baseline: avgVenues,
          delta: round1(x.venues - avgVenues),
          count: x.venues,
        })),
      },
    ];

    for (const x of perBucket) {
      slicesByBucket[x.b.key] = {
        kind: "kpiHtpWeekend",
        global,
        current: {
          ...global,
          summaryText: `${x.rhsCount} RHS HTP week-end (${x.satVenues} sam. · ${x.sunVenues} dim.)`,
        },
      };
    }

    return {
      meta,
      granularity,
      buckets,
      series,
      globalData: { kind: "kpiHtpWeekend", current: global, global },
      slicesByBucket,
    };
  }

  // Distributions: CM, GN, GME, GL, GS, intensityHc, intensityHtp
  const computeDist = (subset: RhsStay[], orderedKeys?: string[]) =>
    metric === "cm"
      ? computeCmDist(subset, orderedKeys)
      : metric === "gn"
        ? computeGnDist(subset, orderedKeys)
        : metric === "gme"
          ? computeGmeDist(subset, orderedKeys)
          : metric === "gl"
            ? computeGlDist(subset, orderedKeys)
            : metric === "gs"
              ? computeGsDist(subset, orderedKeys)
              : metric === "intensityHc"
                ? computeIntensityDist(subset, "HC", orderedKeys)
                : computeIntensityDist(subset, "HTP", orderedKeys);

  const wrapDist = (
    current: TemporalDistributionData,
    global: TemporalDistributionData,
  ): TemporalSliceData => {
    if (metric === "cm") return { kind: "cm", current, global };
    if (metric === "gn") return { kind: "gn", current, global };
    if (metric === "gme") return { kind: "gme", current, global };
    if (metric === "gl") return { kind: "gl", current, global };
    if (metric === "gs") return { kind: "gs", current, global };
    if (metric === "intensityHc") return { kind: "intensityHc", current, global };
    return { kind: "intensityHtp", current, global };
  };

  const global = computeDist(stays);
  const topKeys = global.rows.map((r) => r.key);
  const seriesKeys = global.rows.slice(0, 4);
  const globalData = wrapDist(global, global);

  const series: TemporalMountainSeries[] = seriesKeys.map((row, idx) => ({
    key: row.key,
    label:
      metric === "cm"
        ? `CM ${row.key}`
        : metric === "gn"
          ? `GN ${row.key}`
          : row.label,
    stroke: SERIES_PALETTE[idx % SERIES_PALETTE.length].stroke,
    fill: SERIES_PALETTE[idx % SERIES_PALETTE.length].fill,
    polarity: "neutral",
    baseline: row.pct,
    points: [],
  }));

  for (const b of buckets) {
    const activeStays = grouped.get(b.key)?.stays || [];
    const slice = computeDist(activeStays, topKeys);
    slicesByBucket[b.key] = wrapDist(slice, global);

    for (let i = 0; i < seriesKeys.length; i += 1) {
      const k = seriesKeys[i].key;
      const found = slice.rows.find((r) => r.key === k);
      const value = slice.total > 0 ? (found?.pct ?? 0) : series[i].baseline;
      series[i].points.push({
        bucketKey: b.key,
        label: b.label,
        shortLabel: b.shortLabel,
        value,
        baseline: series[i].baseline,
        delta: slice.total > 0 ? round1(value - series[i].baseline) : 0,
        count: slice.total,
      });
    }
  }

  return { meta, granularity, buckets, series, globalData, slicesByBucket };
}

export function getGranularityOptions(stays: RhsStay[]): {
  key: TemporalGranularity;
  label: string;
  count: number;
}[] {
  return [
    { key: "week", label: "Semaines", count: extractTemporalBuckets(stays, "week").length },
    { key: "month", label: "Mois", count: extractTemporalBuckets(stays, "month").length },
    { key: "year", label: "Années", count: extractTemporalBuckets(stays, "year").length },
  ];
}
