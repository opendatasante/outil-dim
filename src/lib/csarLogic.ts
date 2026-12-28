export interface CsarGnSpeRule {
  gnListLabel: string;
  acteColl: string;
  gns: string[];
  includeAll: boolean;
  includeIntervenants: string[];
  excludeIntervenants: string[];
}

export interface CsarPonderationLike {
  coll: string;
  intervenant: string;
  points: number;
  modTps: boolean;
  modL1: boolean;
  modL2: boolean;
  modL3: boolean;
}

export type CsarTimeMod = "" | "T0" | "T1" | "T2" | "T3" | "T4";
export type CsarLieuMod = "" | "L1" | "L2" | "L3";
export type CsarFreq = "day" | "week" | "total";

export const TIME_MOD_OPTIONS: { value: CsarTimeMod; label: string; points: number | null }[] = [
  { value: "", label: "Vide (pondération de base)", points: null },
  { value: "T0", label: "T0 (< 45 min)", points: 25 },
  { value: "T1", label: "T1 (45–69 min)", points: 50 },
  { value: "T2", label: "T2 (70–99 min)", points: 80 },
  { value: "T3", label: "T3 (100–129 min)", points: 110 },
  { value: "T4", label: "T4 (≥ 130 min)", points: 140 },
];

export const LIEU_MOD_OPTIONS: {
  value: CsarLieuMod;
  label: string;
  indBonus: number;
  collBonus: number | null;
}[] = [
  { value: "", label: "Aucun (en établissement)", indBonus: 0, collBonus: 0 },
  { value: "L1", label: "L1 (hors établissement)", indBonus: 30, collBonus: 5 },
  { value: "L2", label: "L2 (domicile / travail)", indBonus: 60, collBonus: null },
  { value: "L3", label: "L3 (autre établissement)", indBonus: 30, collBonus: 5 },
];

export function resolveCsarPonderation(
  ponderations: CsarPonderationLike[],
  coll: "0" | "1",
  intervenant: string,
): CsarPonderationLike | null {
  if (!ponderations || ponderations.length === 0) return null;
  const exact = ponderations.find((p) => p.coll === coll && p.intervenant === intervenant);
  if (exact) return exact;
  const collAll = ponderations.find((p) => p.coll === coll && p.intervenant === "00");
  if (collAll) return collAll;
  const anyInt = ponderations.find((p) => p.coll === "2" && p.intervenant === intervenant);
  if (anyInt) return anyInt;
  const anyAll = ponderations.find((p) => p.coll === "2" && p.intervenant === "00");
  if (anyAll) return anyAll;
  const fallbackInt = ponderations.find((p) => p.intervenant === intervenant);
  if (fallbackInt) return fallbackInt;
  const fallbackAll = ponderations.find((p) => p.intervenant === "00");
  if (fallbackAll) return fallbackAll;
  return ponderations[0];
}

export function computeCsarActUnitPoints(params: {
  ponderations: CsarPonderationLike[];
  coll: "0" | "1";
  intervenant: string;
  timeMod: CsarTimeMod;
  lieuMod: CsarLieuMod;
  modsFlags?: { temps: boolean; L1: boolean; L2: boolean; L3: boolean };
}): {
  basePoints: number;
  effectiveBase: number;
  lieuBonus: number;
  totalUnit: number;
  usedTimeMod: boolean;
  usedLieuMod: boolean;
  matchedRule: CsarPonderationLike | null;
} {
  const matched = resolveCsarPonderation(params.ponderations, params.coll, params.intervenant);
  const basePoints = matched ? matched.points : 0;

  const canTps = matched ? matched.modTps : Boolean(params.modsFlags?.temps);
  const timeDef = TIME_MOD_OPTIONS.find((t) => t.value === params.timeMod);
  const usedTimeMod = Boolean(canTps && timeDef && timeDef.points !== null);
  const effectiveBase = usedTimeMod && timeDef?.points !== null && timeDef ? timeDef.points : basePoints;

  let lieuBonus = 0;
  let usedLieuMod = false;
  if (params.lieuMod) {
    const canLieu =
      params.lieuMod === "L1"
        ? Boolean(matched ? matched.modL1 : params.modsFlags?.L1)
        : params.lieuMod === "L2"
          ? Boolean(matched ? matched.modL2 : params.modsFlags?.L2)
          : Boolean(matched ? matched.modL3 : params.modsFlags?.L3);
    const lieuDef = LIEU_MOD_OPTIONS.find((l) => l.value === params.lieuMod);
    if (canLieu && lieuDef) {
      const b = params.coll === "1" ? lieuDef.collBonus : lieuDef.indBonus;
      if (b !== null && b > 0) {
        lieuBonus = b;
        usedLieuMod = true;
      }
    }
  }

  return {
    basePoints,
    effectiveBase,
    lieuBonus,
    totalUnit: effectiveBase + lieuBonus,
    usedTimeMod,
    usedLieuMod,
    matchedRule: matched,
  };
}

export function computeOccurrenceCount(
  freq: CsarFreq,
  quantity: number,
  stayDays: number,
): number {
  const q = Math.max(0, Number.isFinite(quantity) ? quantity : 0);
  const d = Math.max(1, Number.isFinite(stayDays) ? stayDays : 1);
  if (freq === "day") return q * d;
  if (freq === "week") return q * (d / 7);
  return q;
}

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export const WEEKDAY_OPTIONS: Array<{ value: WeekdayIndex; short: string; label: string }> = [
  { value: 1, short: "Lun", label: "Lundi" },
  { value: 2, short: "Mar", label: "Mardi" },
  { value: 3, short: "Mer", label: "Mercredi" },
  { value: 4, short: "Jeu", label: "Jeudi" },
  { value: 5, short: "Ven", label: "Vendredi" },
  { value: 6, short: "Sam", label: "Samedi" },
  { value: 0, short: "Dim", label: "Dimanche" },
];

export function parseIsoDateWeekday(isoDate: string): WeekdayIndex | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(year, month - 1, day);
  if (dt.getFullYear() !== year || dt.getMonth() !== month - 1 || dt.getDate() !== day) {
    return null;
  }
  return dt.getDay() as WeekdayIndex;
}

export interface HcWeekdayDenominatorResult {
  days: number;
  isExact: boolean;
  usedWeekendFallback: boolean;
}

/**
 * Calcule le dénominateur officiel ATIH en HC (nb de jours de présence du lundi au vendredi).
 * - Sans jour d'entrée : estimation par défaut 5/7 arrondie (exacte pour tout multiple de 7 j).
 * - Avec jour d'entrée (0=dim .. 6=sam) : compte exact des jours lun–ven.
 *   Si 0 jour lun–ven (séjour strictement samedi/dimanche), repli ATIH sur les jours de week-end.
 */
export function computeHcWeekdayDenominator(
  stayDays: number,
  entryWeekday: WeekdayIndex | null = null,
): HcWeekdayDenominatorResult {
  const safeDays = Math.max(1, Math.round(Number.isFinite(stayDays) ? stayDays : 1));
  if (entryWeekday === null) {
    return {
      days: Math.max(1, Math.round((safeDays * 5) / 7)),
      isExact: false,
      usedWeekendFallback: false,
    };
  }
  let weekdays = 0;
  for (let i = 0; i < safeDays; i++) {
    const dow = (entryWeekday + i) % 7;
    if (dow >= 1 && dow <= 5) weekdays++;
  }
  if (weekdays === 0) {
    return {
      days: safeDays,
      isExact: true,
      usedWeekendFallback: true,
    };
  }
  return {
    days: weekdays,
    isExact: true,
    usedWeekendFallback: false,
  };
}

export function evaluateActGnSpe(
  act: { gnSpe: string[]; gnSpeRules?: CsarGnSpeRule[] },
  gn: string,
  intervenant = "",
  collFilter = "",
): { specialized: boolean; excludedByIntervenant: boolean; matchedLists: string[] } {
  if (!gn) return { specialized: false, excludedByIntervenant: false, matchedLists: [] };
  const rules = act.gnSpeRules;
  if (!rules || rules.length === 0) {
    return {
      specialized: act.gnSpe.includes(gn),
      excludedByIntervenant: false,
      matchedLists: [],
    };
  }

  let specialized = false;
  let excludedByIntervenant = false;
  const matchedLists: string[] = [];

  for (const r of rules) {
    if (collFilter && r.acteColl && r.acteColl !== collFilter) continue;
    const gnMatches =
      r.gns.includes(gn) ||
      (r.gns.includes("tous_04") && gn.startsWith("04")) ||
      (r.gns.includes("tous_05") && gn.startsWith("05"));
    if (!gnMatches) continue;

    if (r.includeAll) {
      if (intervenant && r.excludeIntervenants.includes(intervenant)) {
        excludedByIntervenant = true;
      } else {
        specialized = true;
        if (!matchedLists.includes(r.gnListLabel)) matchedLists.push(r.gnListLabel);
      }
    } else if (intervenant) {
      if (r.includeIntervenants.includes(intervenant)) {
        specialized = true;
        if (!matchedLists.includes(r.gnListLabel)) matchedLists.push(r.gnListLabel);
      }
    } else if (r.includeIntervenants.length > 0) {
      specialized = true;
      if (!matchedLists.includes(r.gnListLabel)) matchedLists.push(r.gnListLabel);
    }
  }

  return {
    specialized,
    excludedByIntervenant: !specialized && excludedByIntervenant,
    matchedLists,
  };
}

export interface HtpGrThresholdInput {
  htpTresIntense: boolean;
  htpIntense: boolean;
  htpModeree: boolean;
  htpIndiff: boolean;
  htpPed: boolean;
  htpSeuilBas: number | null;
  htpSeuilHaut: number | null;
}

export interface HtpGrBand {
  code: "I" | "J" | "K" | "L";
  label: string;
  rangeText: string;
  tone: "slate" | "sky" | "emerald";
}

/**
 * Retourne les paliers HTP officiels (GR I / J / K / L) selon l'arbre ATIH (GR_infos.xlsx).
 * - Si HTP pédiatrique présent et âge < 18 ans : orientation prioritaire vers GR Pédiatrique (H).
 * - Sinon, si les paliers Modérée / Intense / Très intense sont présents :
 *     - score R globale / j >= htpSeuilHaut -> GR Très intense (I)
 *     - sinon score R globale / j >= htpSeuilBas -> GR Intense (J)
 *     - sinon (< htpSeuilBas) -> GR Modérée (K)
 * - Sinon -> GR Indifférenciée (L), sans seuil de points.
 */
export function getHtpGrBands(row: HtpGrThresholdInput): HtpGrBand[] {
  const hasTiers =
    (row.htpTresIntense || row.htpIntense || row.htpModeree) &&
    row.htpSeuilBas !== null &&
    row.htpSeuilHaut !== null;

  if (!hasTiers || row.htpIndiff) {
    return [
      {
        code: "L",
        label: "Indifférenciée",
        rangeText: "Sans seuil de points",
        tone: "slate",
      },
    ];
  }

  return [
    {
      code: "K",
      label: "Modérée",
      rangeText: `< ${row.htpSeuilBas} pts/j`,
      tone: "slate",
    },
    {
      code: "J",
      label: "Intense",
      rangeText: `≥ ${row.htpSeuilBas} et < ${row.htpSeuilHaut} pts/j`,
      tone: "sky",
    },
    {
      code: "I",
      label: "Très intense",
      rangeText: `≥ ${row.htpSeuilHaut} pts/j`,
      tone: "emerald",
    },
  ];
}

export function classifyHtpGr(
  row: HtpGrThresholdInput,
  ptsPerDay: number,
): { code: "I" | "J" | "K" | "L"; label: string; tone: "emerald" | "sky" | "slate" } {
  const hasTiers =
    (row.htpTresIntense || row.htpIntense || row.htpModeree) &&
    row.htpSeuilBas !== null &&
    row.htpSeuilHaut !== null;

  if (!hasTiers || row.htpIndiff) {
    return { code: "L", label: "Réadaptation indifférenciée", tone: "slate" };
  }
  if (row.htpTresIntense && ptsPerDay >= row.htpSeuilHaut!) {
    return { code: "I", label: "Réadaptation très intense", tone: "emerald" };
  }
  if (row.htpIntense && ptsPerDay >= row.htpSeuilBas!) {
    return { code: "J", label: "Réadaptation intense", tone: "sky" };
  }
  return { code: "K", label: "Réadaptation modérée", tone: "slate" };
}

