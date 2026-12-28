import {
  computeGmtValuation,
  getDailyOnlyReason,
  getForfaitPeriods,
  getGmtGn,
  getPalliativeVariant,
  isDailyOnlyGmt,
  isOncEligible,
  isShortStayGmt,
  isSingleDayForfait,
  isWeeklyGmt,
  SHORT_STAY_MAX_DAYS,
  type GmtRow,
  type GmtValuation,
} from "./smrCalc";

export interface ComparableGmtRow extends GmtRow {
  weeklyGmt?: GmtRow | null;
}

export const MAX_COMPARE_ITEMS = 6;
export const COMPARISON_MILESTONES = [0, 7, 14, 21, 30, 45, 60, 90, 120] as const;

export interface SeriesColorSpec {
  id: string;
  tag: string;
  lightStroke: string;
  darkStroke: string;
  dotClass: string;
  softBgClass: string;
  textClass: string;
  ringClass: string;
}

export const SERIES_PALETTE: SeriesColorSpec[] = [
  {
    id: "teal",
    tag: "A",
    lightStroke: "#0d9488",
    darkStroke: "#2dd4bf",
    dotClass: "bg-teal-600 dark:bg-teal-400",
    softBgClass: "bg-teal-50/70 dark:bg-teal-950/35",
    textClass: "text-teal-700 dark:text-teal-300",
    ringClass: "ring-teal-500/40 border-teal-400 dark:border-teal-600",
  },
  {
    id: "indigo",
    tag: "B",
    lightStroke: "#4f46e5",
    darkStroke: "#818cf8",
    dotClass: "bg-indigo-600 dark:bg-indigo-400",
    softBgClass: "bg-indigo-50/70 dark:bg-indigo-950/35",
    textClass: "text-indigo-700 dark:text-indigo-300",
    ringClass: "ring-indigo-500/40 border-indigo-400 dark:border-indigo-600",
  },
  {
    id: "amber",
    tag: "C",
    lightStroke: "#d97706",
    darkStroke: "#fbbf24",
    dotClass: "bg-amber-600 dark:bg-amber-400",
    softBgClass: "bg-amber-50/70 dark:bg-amber-950/35",
    textClass: "text-amber-700 dark:text-amber-300",
    ringClass: "ring-amber-500/40 border-amber-400 dark:border-amber-600",
  },
  {
    id: "rose",
    tag: "D",
    lightStroke: "#e11d48",
    darkStroke: "#fb7185",
    dotClass: "bg-rose-600 dark:bg-rose-400",
    softBgClass: "bg-rose-50/70 dark:bg-rose-950/35",
    textClass: "text-rose-700 dark:text-rose-300",
    ringClass: "ring-rose-500/40 border-rose-400 dark:border-rose-600",
  },
  {
    id: "sky",
    tag: "E",
    lightStroke: "#0284c7",
    darkStroke: "#38bdf8",
    dotClass: "bg-sky-600 dark:bg-sky-400",
    softBgClass: "bg-sky-50/70 dark:bg-sky-950/35",
    textClass: "text-sky-700 dark:text-sky-300",
    ringClass: "ring-sky-500/40 border-sky-400 dark:border-sky-600",
  },
  {
    id: "purple",
    tag: "F",
    lightStroke: "#9333ea",
    darkStroke: "#c084fc",
    dotClass: "bg-purple-600 dark:bg-purple-400",
    softBgClass: "bg-purple-50/70 dark:bg-purple-950/35",
    textClass: "text-purple-700 dark:text-purple-300",
    ringClass: "ring-purple-500/40 border-purple-400 dark:border-purple-600",
  },
];

export function compareRowKey(row: Pick<GmtRow, "gmt" | "gme">): string {
  return `${row.gmt}-${row.gme}`;
}

export function getGmtTypeLabel(row: GmtRow): string {
  if (isSingleDayForfait(row)) return "HTP · Forfait venue";
  if (isWeeklyGmt(row)) {
    return getGmtGn(row) === "2303"
      ? "Hebdo (> J90) · tarif unique"
      : "Hebdo (> J90)";
  }
  if (isShortStayGmt(row)) return "Court < 8 j (plafond 7 j)";
  const pall = getPalliativeVariant(row);
  if (pall) return `Palliatifs · ${pall.shortLabel}`;
  if (isDailyOnlyGmt(row)) {
    const r = getDailyOnlyReason(row);
    if (r?.includes("palliatifs")) return "Palliatifs (sans ZF)";
    if (r?.includes("EVC-EPR")) return "EVC-EPR (sans ZF)";
    if (r?.includes("Pédiatrie")) return "Pédiatrie (sans ZF)";
    return "Journalière (sans ZF)";
  }
  const periods = getForfaitPeriods(row);
  if (periods.length === 3) return "HC · Forfait 21 j (3 sem.)";
  const width = (row.fzf ?? row.dzf ?? 1) - (row.dzf ?? 1) + 1;
  return `HC · Forfait ${width} j`;
}

export function getZfWidth(row: GmtRow): number | null {
  if (isSingleDayForfait(row) || isDailyOnlyGmt(row)) return null;
  if (row.dzf === null || row.fzf === null) return null;
  return Math.max(0, row.fzf - row.dzf + 1);
}

export function parseGmeBreakdown(gme: string): {
  gn: string;
  gr: string;
  gl: string;
  gs: string;
} {
  const s = (gme || "").trim().toUpperCase();
  return {
    gn: s.slice(0, 4) || "—",
    gr: s.slice(4, 5) || "—",
    gl: s.slice(5, 6) || "—",
    gs: s.slice(6, 7) || "—",
  };
}

export interface CrossoverPoint {
  day: number;
  direction: "above" | "below";
}

/**
 * Trouve les jours (J1..maxDay) où la recette totale de `row` croise celle de `refRow`
 * (ex: devient plus rémunératrice ou moins rémunératrice à durée égale).
 */
export function findCrossoverDays(
  row: ComparableGmtRow,
  refRow: ComparableGmtRow,
  factor: number,
  options: { oncSupplement?: boolean; maxDay?: number } = {},
): CrossoverPoint[] {
  if (compareRowKey(row) === compareRowKey(refRow)) return [];
  const baseMaxDay = options.maxDay ?? 150;
  const maxDay =
    isShortStayGmt(row) || isShortStayGmt(refRow)
      ? Math.min(baseMaxDay, SHORT_STAY_MAX_DAYS)
      : baseMaxDay;
  const crosses: CrossoverPoint[] = [];
  let prevDiff: number | null = null;

  for (let d = 1; d <= maxDay; d++) {
    const vRow = computeGmtValuation(row, d, factor, {
      weeklyGmt: row.weeklyGmt,
      oncSupplement: options.oncSupplement,
    }).adjustedAmount;
    const vRef = computeGmtValuation(refRow, d, factor, {
      weeklyGmt: refRow.weeklyGmt,
      oncSupplement: options.oncSupplement,
    }).adjustedAmount;
    const diff = vRow - vRef;
    const EPS = 0.01;
    if (prevDiff !== null) {
      if (prevDiff <= -EPS && diff > EPS) {
        crosses.push({ day: d, direction: "above" });
      } else if (prevDiff >= EPS && diff < -EPS) {
        crosses.push({ day: d, direction: "below" });
      }
    }
    if (Math.abs(diff) > EPS) prevDiff = diff;
  }
  return crosses;
}

export interface CompareMilestoneValue {
  day: number;
  applicable: boolean;
  adjustedTotal: number;
  perUnit: number;
  deltaVsRef: number;
  deltaPctVsRef: number | null;
  zone: string;
}

export interface ComparedGmtEntry {
  key: string;
  row: ComparableGmtRow;
  color: SeriesColorSpec;
  isRef: boolean;
  rank: number;
  typeLabel: string;
  zfWidth: number | null;
  gmeParts: ReturnType<typeof parseGmeBreakdown>;
  gn: string;
  oncEligible: boolean;
  valuation: GmtValuation;
  mainAdjusted: number;
  weeklyExtraAdjusted: number;
  oncAdjusted: number;
  transportAdjusted: number;
  grandTotalAdjusted: number;
  deltaVsRef: number;
  deltaPctVsRef: number | null;
  deltaPerUnitVsRef: number;
  crossovers: CrossoverPoint[];
  milestones: CompareMilestoneValue[];
}

export interface CompareSummary {
  items: ComparedGmtEntry[];
  refKey: string;
  minTotal: number;
  maxTotal: number;
  spreadTotal: number;
  spreadPct: number | null;
  hasMixedModes: boolean;
  maxCurveDay: number;
}

export function buildCompareSummary(
  rows: ComparableGmtRow[],
  refKeyInput: string | null,
  days: number,
  factor: number,
  options: { oncSupplement?: boolean; transportAdjusted?: number } = {},
): CompareSummary {
  const unique: ComparableGmtRow[] = [];
  const seen = new Set<string>();
  for (const r of rows) {
    const k = compareRowKey(r);
    if (!seen.has(k) && unique.length < MAX_COMPARE_ITEMS) {
      seen.add(k);
      unique.push(r);
    }
  }

  if (unique.length === 0) {
    return {
      items: [],
      refKey: "",
      minTotal: 0,
      maxTotal: 0,
      spreadTotal: 0,
      spreadPct: null,
      hasMixedModes: false,
      maxCurveDay: 60,
    };
  }

  const refRow =
    unique.find((r) => compareRowKey(r) === refKeyInput) || unique[0];
  const refKey = compareRowKey(refRow);
  const effectiveDays = Math.max(0, Math.round(days));
  const transportAdjusted = Math.max(0, options.transportAdjusted ?? 0);

  const hasHtp = unique.some((r) => isSingleDayForfait(r));
  const hasHc = unique.some((r) => !isSingleDayForfait(r));
  const hasMixedModes = hasHtp && hasHc;

  const refVal = computeGmtValuation(
    refRow,
    isSingleDayForfait(refRow) ? Math.max(1, effectiveDays) : effectiveDays,
    factor,
    { weeklyGmt: refRow.weeklyGmt, oncSupplement: options.oncSupplement },
  );
  const refGrandTotal = refVal.adjustedAmount + transportAdjusted;

  const refMilestones = new Map<number, number>();
  for (const md of COMPARISON_MILESTONES) {
    if (md === 0 && isSingleDayForfait(refRow)) continue;
    if (md > SHORT_STAY_MAX_DAYS && isShortStayGmt(refRow)) continue;
    const mv = computeGmtValuation(refRow, md, factor, {
      weeklyGmt: refRow.weeklyGmt,
      oncSupplement: options.oncSupplement,
    });
    refMilestones.set(md, mv.adjustedAmount);
  }

  const entries: ComparedGmtEntry[] = unique.map((row, idx) => {
    const key = compareRowKey(row);
    const single = isSingleDayForfait(row);
    const shortStay = isShortStayGmt(row);
    const dForRow = single ? Math.max(1, effectiveDays) : effectiveDays;
    const valuation = computeGmtValuation(row, dForRow, factor, {
      weeklyGmt: row.weeklyGmt,
      oncSupplement: options.oncSupplement,
    });
    const weeklyExtraAdjusted = valuation.weeklyExtraAdjusted;
    const oncAdjusted = valuation.oncAdjusted;
    const mainAdjusted = Math.max(
      0,
      valuation.adjustedAmount - weeklyExtraAdjusted - oncAdjusted,
    );
    const grandTotalAdjusted = valuation.adjustedAmount + transportAdjusted;
    const deltaVsRef = grandTotalAdjusted - refGrandTotal;
    const deltaPctVsRef = refGrandTotal > 0 ? (deltaVsRef / refGrandTotal) * 100 : null;
    const deltaPerUnitVsRef = valuation.perUnitAmount - refVal.perUnitAmount;

    const milestones: CompareMilestoneValue[] = COMPARISON_MILESTONES.map((md) => {
      if (md === 0 && single) {
        return {
          day: md,
          applicable: false,
          adjustedTotal: 0,
          perUnit: 0,
          deltaVsRef: 0,
          deltaPctVsRef: null,
          zone: "N/A (HTP)",
        };
      }
      if (md > SHORT_STAY_MAX_DAYS && shortStay) {
        return {
          day: md,
          applicable: false,
          adjustedTotal: 0,
          perUnit: 0,
          deltaVsRef: 0,
          deltaPctVsRef: null,
          zone: "N/A (> 7 j)",
        };
      }
      const mv = computeGmtValuation(row, md, factor, {
        weeklyGmt: row.weeklyGmt,
        oncSupplement: options.oncSupplement,
      });
      const rVal = refMilestones.get(md);
      const dVal = rVal !== undefined ? mv.adjustedAmount - rVal : 0;
      const dPct = rVal !== undefined && rVal > 0 ? (dVal / rVal) * 100 : null;
      return {
        day: md,
        applicable: true,
        adjustedTotal: mv.adjustedAmount,
        perUnit: mv.perUnitAmount,
        deltaVsRef: dVal,
        deltaPctVsRef: dPct,
        zone: mv.zone,
      };
    });

    return {
      key,
      row,
      color: SERIES_PALETTE[idx % SERIES_PALETTE.length],
      isRef: key === refKey,
      rank: 1,
      typeLabel: getGmtTypeLabel(row),
      zfWidth: getZfWidth(row),
      gmeParts: parseGmeBreakdown(row.gme),
      gn: getGmtGn(row),
      oncEligible: isOncEligible(row),
      valuation,
      mainAdjusted,
      weeklyExtraAdjusted,
      oncAdjusted,
      transportAdjusted,
      grandTotalAdjusted,
      deltaVsRef,
      deltaPctVsRef,
      deltaPerUnitVsRef,
      crossovers: findCrossoverDays(row, refRow, factor, {
        oncSupplement: options.oncSupplement,
      }),
      milestones,
    };
  });

  // Attribution du rang (1 = montant total ajusté le plus élevé à J{days})
  const sortedKeys = [...entries]
    .sort((a, b) => b.grandTotalAdjusted - a.grandTotalAdjusted)
    .map((e) => e.key);
  for (const e of entries) {
    e.rank = sortedKeys.indexOf(e.key) + 1;
  }

  const totals = entries.map((e) => e.grandTotalAdjusted);
  const minTotal = Math.min(...totals);
  const maxTotal = Math.max(...totals);
  const spreadTotal = maxTotal - minTotal;
  const spreadPct = minTotal > 0 ? (spreadTotal / minTotal) * 100 : null;

  const maxFzf = Math.max(
    ...unique.map((r) => (isSingleDayForfait(r) ? 10 : r.fzf ?? r.dzf ?? 30)),
    30,
  );
  const maxCurveDay = Math.min(
    180,
    Math.max(effectiveDays + 15, maxFzf + 21, 95),
  );

  return {
    items: entries,
    refKey,
    minTotal,
    maxTotal,
    spreadTotal,
    spreadPct,
    hasMixedModes,
    maxCurveDay,
  };
}

function csvCell(val: string | number | null | undefined): string {
  if (val === null || val === undefined) return "";
  const s = String(val).replace(/;/g, ",").replace(/\r?\n/g, " ");
  return s;
}

function fmtCsvNum(n: number | null | undefined, digits = 2): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "";
  return n.toFixed(digits).replace(".", ",");
}

export function buildCompareCsv(
  summary: CompareSummary,
  days: number,
  factor: number,
  sector: "daf" | "oqn",
): string {
  const header = [
    "Indicateur",
    ...summary.items.map(
      (i) => `GMT ${i.row.gmt} (${i.row.gme})${i.isRef ? " [REF]" : ""}`,
    ),
  ];

  const rows: (string | number)[][] = [
    ["Secteur", ...summary.items.map(() => sector.toUpperCase())],
    ["Libellé", ...summary.items.map((i) => i.row.label)],
    ["Type de tarification", ...summary.items.map((i) => i.typeLabel)],
    ["Variante soins palliatifs", ...summary.items.map((i) => i.valuation.palliativeVariant?.label ?? "")],
    ["Alerte séjour court", ...summary.items.map((i) => (i.valuation.isShortStayOutOfRange ? `Hors plage (> ${SHORT_STAY_MAX_DAYS} j, plafonné à ${SHORT_STAY_MAX_DAYS} j)` : ""))],
    ["GN / GR / GL / GS", ...summary.items.map((i) => `${i.gmeParts.gn} / ${i.gmeParts.gr} / ${i.gmeParts.gl} / ${i.gmeParts.gs}`)],
    ["Facteur appliqué", ...summary.items.map(() => fmtCsvNum(factor, 4))],
    ["Durée simulée (j / venues)", ...summary.items.map(() => days)],
    ["Zone active", ...summary.items.map((i) => i.valuation.zone)],
    ["Rang à la durée simulée", ...summary.items.map((i) => i.rank)],
    ["DZF (j)", ...summary.items.map((i) => i.row.dzf ?? "")],
    ["FZF (j)", ...summary.items.map((i) => i.row.fzf ?? "")],
    ["Largeur ZF (j)", ...summary.items.map((i) => i.zfWidth ?? "")],
    ["TZB brut (€)", ...summary.items.map((i) => fmtCsvNum(i.row.tzb))],
    ["SZB brut (€/j)", ...summary.items.map((i) => fmtCsvNum(i.row.szb))],
    ["TZF1 brut (€)", ...summary.items.map((i) => fmtCsvNum(i.row.tzf1))],
    ["TZF2 brut (€)", ...summary.items.map((i) => fmtCsvNum(i.row.tzf2))],
    ["TZF3 brut (€)", ...summary.items.map((i) => fmtCsvNum(i.row.tzf3))],
    ["SZH brut (€/j)", ...summary.items.map((i) => fmtCsvNum(i.row.szh))],
    ["GMT hebdo > J90", ...summary.items.map((i) => i.row.weeklyGmt ? `${i.row.weeklyGmt.gmt} (${fmtCsvNum(i.row.weeklyGmt.szb)} €/j)` : "")],
    ["Éligible ONC (17 €/j)", ...summary.items.map((i) => (i.oncEligible ? "Oui" : "Non"))],
    ["Recette principale GMT ajustée (€)", ...summary.items.map((i) => fmtCsvNum(i.mainAdjusted))],
    ["Complément > J90 ajusté (€)", ...summary.items.map((i) => fmtCsvNum(i.weeklyExtraAdjusted))],
    ["Supplément ONC ajusté (€)", ...summary.items.map((i) => fmtCsvNum(i.oncAdjusted))],
    ["Transport ajusté (€)", ...summary.items.map((i) => fmtCsvNum(i.transportAdjusted))],
    ["Total général ajusté (€)", ...summary.items.map((i) => fmtCsvNum(i.grandTotalAdjusted))],
    ["Tarif moyen par unité ajusté (€)", ...summary.items.map((i) => fmtCsvNum(i.valuation.perUnitAmount))],
    ["Écart vs référence (€)", ...summary.items.map((i) => fmtCsvNum(i.deltaVsRef))],
    ["Écart vs référence (%)", ...summary.items.map((i) => (i.deltaPctVsRef !== null ? fmtCsvNum(i.deltaPctVsRef, 1) : ""))],
    ["Seuil(s) de croisement vs réf.", ...summary.items.map((i) => (i.crossovers.length ? i.crossovers.map((c) => `J${c.day} (${c.direction === "above" ? "passe >" : "passe <"})`).join(" | ") : ""))],
    ...COMPARISON_MILESTONES.map((md) => [
      `Jalon J${md} ajusté (€)`,
      ...summary.items.map((i) => {
        const m = i.milestones.find((x) => x.day === md);
        return m && m.applicable ? fmtCsvNum(m.adjustedTotal) : "";
      }),
    ]),
  ];

  return [header, ...rows].map((r) => r.map(csvCell).join(";")).join("\r\n");
}
