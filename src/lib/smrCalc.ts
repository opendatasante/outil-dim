export interface GmtRow {
  gmt: string;
  gme: string;
  label: string;
  dzf: number | null;
  fzf: number | null;
  tzb: number | null;
  szb: number | null;
  tzf1: number | null;
  tzf2: number | null;
  tzf3: number | null;
  szh: number | null;
}

export interface TzfPeriod {
  key: "TZF1" | "TZF2" | "TZF3";
  start: number;
  end: number;
  amount: number;
}

export interface GmtValuationOptions {
  /** GMT hebdomadaire (7xxx) pour les journées au-delà de J90 */
  weeklyGmt?: GmtRow | null;
  /** Activer le supplément cancérologie ONC (17 €/jour, UM 62C ou 56C) */
  oncSupplement?: boolean;
  /** Coefficient honoraires (ex: -0.02 pour -2 %), appliqué au GMT et transport */
  coefHonoraire?: number;
}

export type PalliativeVariantCode = "base" | "lisp" | "usp";

export interface PalliativeVariant {
  code: PalliativeVariantCode;
  shortLabel: "Base" | "LISP (+30 %)" | "USP (+50 %)";
  label: string;
  ratioLabel: "1,00×" | "1,30×" | "1,50×";
}

export interface GmtValuation {
  isSingleDayHtp: boolean;
  isDailyOnly: boolean;
  dailyOnlyReason: string | null;
  isWeeklyGmt: boolean;
  isShortStayGmt: boolean;
  isShortStayOutOfRange: boolean;
  shortStayWarning: string | null;
  palliativeVariant: PalliativeVariant | null;
  isCappedAt90: boolean;
  mainDays: number;
  extraDaysAfter90: number;
  weeklyExtraBase: number;
  weeklyExtraAdjusted: number;
  oncEligible: boolean;
  oncBase: number;
  oncAdjusted: number;
  zone: string;
  periodKey: "ZB" | "TZF1" | "TZF2" | "TZF3" | "ZH" | "J90+" | "J7_CAP";
  baseAmount: number;
  adjustedAmount: number;
  perUnitAmount: number;
  unitLabel: "/ jour" | "/ venue";
  formula: string;
  periods: TzfPeriod[];
}

/** 8 GN éligibles au supplément Cancérologie ONC 2026 (17 €/j, UM 62C ou 56C) */
export const ONC_ELIGIBLE_GNS = new Set([
  "0106",
  "0303",
  "0403",
  "0603",
  "0821",
  "0912",
  "1103",
  "1603",
]);

export const ONC_DAILY_AMOUNT = 17;

/** Durée maximale réglementaire des GMT de séjour court 8xxx (< 8 j) */
export const SHORT_STAY_MAX_DAYS = 7;

/**
 * Déclinaisons tarifaires des GMT HC de soins palliatifs (GN 2303, annexe SMR 2026).
 * L'annexe Excel officielle répète le même libellé pour chaque triplet : l'identification
 * repose sur les codes GMT 1267–1284 et les ratios constants 1,00× / 1,30× / 1,50× (DAF et OQN).
 */
const PALLIATIVE_VARIANT_SPECS: Record<PalliativeVariantCode, PalliativeVariant> = {
  base: {
    code: "base",
    shortLabel: "Base",
    label: "Tarif de base (sans lit identifié ni USP)",
    ratioLabel: "1,00×",
  },
  lisp: {
    code: "lisp",
    shortLabel: "LISP (+30 %)",
    label: "Lit identifié soins palliatifs (LISP, +30 %)",
    ratioLabel: "1,30×",
  },
  usp: {
    code: "usp",
    shortLabel: "USP (+50 %)",
    label: "Unité de soins palliatifs (USP, +50 %)",
    ratioLabel: "1,50×",
  },
};

const PALLIATIVE_VARIANT_BY_GMT: Record<string, PalliativeVariantCode> = {
  "1267": "base",
  "1268": "lisp",
  "1269": "usp",
  "1270": "base",
  "1271": "lisp",
  "1272": "usp",
  "1273": "base",
  "1274": "lisp",
  "1275": "usp",
  "1276": "base",
  "1277": "lisp",
  "1278": "usp",
  "1279": "base",
  "1280": "lisp",
  "1281": "usp",
  "1282": "base",
  "1283": "lisp",
  "1284": "usp",
};

export function getGmtGn(row: Pick<GmtRow, "gme">): string {
  return (row.gme || "").slice(0, 4);
}

export function getPalliativeVariant(
  row: Pick<GmtRow, "gmt" | "gme">,
): PalliativeVariant | null {
  if (getGmtGn(row) !== "2303") return null;
  const gmtPad = (row.gmt || "").trim().padStart(4, "0");
  const code = PALLIATIVE_VARIANT_BY_GMT[gmtPad];
  return code ? PALLIATIVE_VARIANT_SPECS[code] : null;
}

export function isOncEligible(row: Pick<GmtRow, "gme">): boolean {
  return ONC_ELIGIBLE_GNS.has(getGmtGn(row));
}

export function isSingleDayForfait(row: GmtRow): boolean {
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  return dzf === 1 && fzf === 1 && row.tzb === null && row.szh === null;
}

export function isWeeklyGmt(row: Pick<GmtRow, "gmt">): boolean {
  return (row.gmt || "").startsWith("7");
}

export function isShortStayGmt(row: Pick<GmtRow, "gmt">): boolean {
  return (row.gmt || "").startsWith("8");
}

export function isDailyOnlyGmt(row: GmtRow): boolean {
  if (isSingleDayForfait(row)) return false;
  return row.dzf !== null && row.fzf !== null && row.dzf === row.fzf;
}

export function getDailyOnlyReason(row: GmtRow): string | null {
  if (!isDailyOnlyGmt(row)) return null;
  const gn = getGmtGn(row);
  if (row.gmt.startsWith("7")) {
    if (gn === "2303") {
      return "GMT hebdomadaire (> J90) · tarif unique (sans déclinaison Base / LISP / USP)";
    }
    return "GMT hebdomadaire (> J90) — valorisation journalière";
  }
  if (row.gmt.startsWith("8")) {
    return "Séjour court < 8 j (transfert, décès ou mutation) — plafond à 7 j";
  }
  if (gn === "2303") {
    const variant = getPalliativeVariant(row);
    return variant
      ? `Soins palliatifs (GN 2303) · ${variant.label} — sans zone forfaitaire`
      : "Soins palliatifs (GN 2303) — sans zone forfaitaire";
  }
  if (gn === "0103") return "EVC-EPR / ECA (GN 0103) — sans zone forfaitaire";
  if (row.gme.includes("P")) return "Pédiatrie — sans zone forfaitaire";
  return "Valorisation journalière en zone basse (sans zone forfaitaire)";
}

export function formatEur(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return "—";
  return val.toLocaleString("fr-FR", {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function formatSegurShortLabel(label: string): string {
  const l = label.toLowerCase();
  if (l.includes("mentionnés au a")) return "EPS (public)";
  if (l.includes("mentionnés au b et c")) return "EBNL ex-DAF";
  if (l.includes("but non lucratif")) return "EBNL ex-OQN";
  if (l.includes("but lucratif")) return "EBL (privé luc.)";
  return label;
}

export function getForfaitPeriods(row: GmtRow): TzfPeriod[] {
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  const tzf1 = row.tzf1 ?? 0;

  if (row.tzf2 !== null && row.tzf3 !== null && fzf - dzf + 1 === 21) {
    return [
      { key: "TZF1", start: dzf, end: dzf + 6, amount: tzf1 },
      { key: "TZF2", start: dzf + 7, end: dzf + 13, amount: row.tzf2 },
      { key: "TZF3", start: dzf + 14, end: fzf, amount: row.tzf3 },
    ];
  }

  return [{ key: "TZF1", start: dzf, end: fzf, amount: tzf1 }];
}

function computePrincipalBaseAtDay(
  row: GmtRow,
  count: number,
  periods: TzfPeriod[],
): {
  zone: string;
  periodKey: "ZB" | "TZF1" | "TZF2" | "TZF3" | "ZH";
  base: number;
  formula: string;
} {
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  const lastPeriod = periods[periods.length - 1];

  // Cas particulier officiel (Notice 2024/2025 p. 14) : séjour HC de 0 jour
  if (count === 0 && row.tzb !== null && row.szb !== null) {
    const base = Math.max(0, row.tzb - (dzf - 1) * row.szb);
    return {
      zone: "Zone basse (0 j)",
      periodKey: "ZB",
      base,
      formula: `TZB (${formatEur(row.tzb)}) − (${dzf} − 1) × SZB (${formatEur(row.szb)})`,
    };
  }

  if (isDailyOnlyGmt(row) && row.szb !== null) {
    const clamped = Math.max(0, count);
    const base = clamped * row.szb;
    return {
      zone: "Valorisation journalière",
      periodKey: "ZB",
      base,
      formula: `${clamped} × SZB (${formatEur(row.szb)})`,
    };
  }

  if (count < dzf && row.tzb !== null && row.szb !== null) {
    const missing = dzf - count;
    const base = Math.max(0, row.tzb - missing * row.szb);
    return {
      zone: "Zone basse",
      periodKey: "ZB",
      base,
      formula: `TZB (${formatEur(row.tzb)}) − ${missing} × SZB (${formatEur(row.szb)})`,
    };
  }

  if (count > fzf && row.szh !== null) {
    const extra = count - fzf;
    const base = lastPeriod.amount + extra * row.szh;
    return {
      zone: "Zone haute",
      periodKey: "ZH",
      base,
      formula: `${lastPeriod.key} (${formatEur(lastPeriod.amount)}) + ${extra} × SZH (${formatEur(row.szh)})`,
    };
  }

  const match = periods.find((p) => count >= p.start && count <= p.end) || lastPeriod;
  return {
    zone:
      periods.length > 1
        ? `Zone forfaitaire · ${match.key} (${match.start}–${match.end}j)`
        : "Zone forfaitaire",
    periodKey: match.key,
    base: match.amount,
    formula: `${match.key} = ${formatEur(match.amount)}`,
  };
}

export function computeGmtValuation(
  row: GmtRow,
  units: number,
  factor: number,
  options: GmtValuationOptions = {},
): GmtValuation {
  const periods = getForfaitPeriods(row);
  const singleDay = isSingleDayForfait(row);
  const dailyOnly = isDailyOnlyGmt(row);
  const dailyOnlyReason = getDailyOnlyReason(row);
  const weekly = isWeeklyGmt(row);
  const shortStay = isShortStayGmt(row);
  const palliativeVariant = getPalliativeVariant(row);
  const oncEligible = isOncEligible(row);
  const applyOnc = Boolean(options.oncSupplement && oncEligible);

  if (singleDay) {
    const count = Math.max(1, Math.round(units));
    const unitBase = row.tzf1 ?? 0;
    const unitAdjusted = unitBase * factor;
    const oncBase = applyOnc ? ONC_DAILY_AMOUNT * count : 0;
    const oncAdjusted = oncBase * factor;
    return {
      isSingleDayHtp: true,
      isDailyOnly: false,
      dailyOnlyReason: null,
      isWeeklyGmt: false,
      isShortStayGmt: false,
      isShortStayOutOfRange: false,
      shortStayWarning: null,
      palliativeVariant: null,
      isCappedAt90: false,
      mainDays: count,
      extraDaysAfter90: 0,
      weeklyExtraBase: 0,
      weeklyExtraAdjusted: 0,
      oncEligible,
      oncBase,
      oncAdjusted,
      zone: "Forfait venue (HTP)",
      periodKey: "TZF1",
      baseAmount: unitBase * count + oncBase,
      adjustedAmount: unitAdjusted * count + oncAdjusted,
      perUnitAmount: unitAdjusted + (applyOnc ? ONC_DAILY_AMOUNT * factor : 0),
      unitLabel: "/ venue",
      formula:
        count > 1
          ? `${count} × TZF1 (${formatEur(unitBase)})`
          : `TZF1 = ${formatEur(unitBase)}`,
      periods,
    };
  }

  const rawCount = Math.max(0, Math.round(units));
  const isShortStayOutOfRange = shortStay && rawCount > SHORT_STAY_MAX_DAYS;
  const shortStayWarning = isShortStayOutOfRange
    ? `GMT ${row.gmt} réservé aux séjours < 8 j (transfert, décès ou mutation) : recette plafonnée à ${SHORT_STAY_MAX_DAYS} j sans bascule 7xxx. Pour ${rawCount} j, sélectionnez le GMT HC standard du GME ${row.gme}.`
    : null;
  const shouldCapAt90 = !weekly && !shortStay && rawCount > 90;
  const mainDays = isShortStayOutOfRange
    ? SHORT_STAY_MAX_DAYS
    : shouldCapAt90
      ? 90
      : rawCount;
  const extraDaysAfter90 = shouldCapAt90 ? rawCount - 90 : 0;

  const principal = computePrincipalBaseAtDay(row, mainDays, periods);

  let weeklyExtraBase = 0;
  let weeklyFormula = "";
  if (extraDaysAfter90 > 0) {
    const wSzb = options.weeklyGmt?.szb ?? null;
    if (wSzb !== null) {
      weeklyExtraBase = extraDaysAfter90 * wSzb;
      weeklyFormula = ` + ${extraDaysAfter90} × GMT ${options.weeklyGmt!.gmt} (${formatEur(wSzb)}/j)`;
    } else if (row.szh !== null) {
      // Fallback conservateur si aucun GMT 7xxx correspondant n'est trouvé
      weeklyExtraBase = extraDaysAfter90 * row.szh;
      weeklyFormula = ` + ${extraDaysAfter90} × SZH (${formatEur(row.szh)}/j, GMT 7xxx non trouvé)`;
    }
  }

  const oncDays = isShortStayOutOfRange ? SHORT_STAY_MAX_DAYS : Math.max(0, rawCount);
  const oncBase = applyOnc ? ONC_DAILY_AMOUNT * oncDays : 0;
  const oncAdjusted = oncBase * factor;

  const weeklyExtraAdjusted = weeklyExtraBase * factor;
  const baseTotal = principal.base + weeklyExtraBase + oncBase;
  const adjustedTotal = baseTotal * factor;
  const denom = Math.max(1, isShortStayOutOfRange ? SHORT_STAY_MAX_DAYS : rawCount);

  return {
    isSingleDayHtp: false,
    isDailyOnly: dailyOnly,
    dailyOnlyReason,
    isWeeklyGmt: weekly,
    isShortStayGmt: shortStay,
    isShortStayOutOfRange,
    shortStayWarning,
    palliativeVariant,
    isCappedAt90: shouldCapAt90,
    mainDays,
    extraDaysAfter90,
    weeklyExtraBase,
    weeklyExtraAdjusted,
    oncEligible,
    oncBase,
    oncAdjusted,
    zone: isShortStayOutOfRange
      ? "Plafond J7 (séjour < 8 j)"
      : shouldCapAt90
        ? "Plafond J90 + GMT 7xxx"
        : principal.zone,
    periodKey: isShortStayOutOfRange
      ? "J7_CAP"
      : shouldCapAt90
        ? "J90+"
        : principal.periodKey,
    baseAmount: baseTotal,
    adjustedAmount: adjustedTotal,
    perUnitAmount: adjustedTotal / denom,
    unitLabel: "/ jour",
    formula: isShortStayOutOfRange
      ? `${principal.formula} (plafonné à ${SHORT_STAY_MAX_DAYS} j — durée saisie : ${rawCount} j)`
      : `${principal.formula}${weeklyFormula}`,
    periods,
  };
}

/**
 * Sélectionne l'index du coefficient Ségur cohérent avec le secteur tarifaire.
 */
export function defaultSegurIndexForSector(
  sector: "daf" | "oqn",
  coefSegur: { label: string; value: number }[],
): number {
  if (!coefSegur.length) return -1;
  if (sector === "oqn") {
    const idx = coefSegur.findIndex((c) =>
      c.label.toLowerCase().includes("but lucratif"),
    );
    return idx >= 0 ? idx : -1;
  }
  const idx = coefSegur.findIndex((c) =>
    c.label.toLowerCase().includes("mentionnés au a"),
  );
  return idx >= 0 ? idx : 0;
}

/**
 * Calcule le forfait annuel PTS Balnéothérapie (Notice technique 2024/2025 p. 25).
 * Exemple officiel 150 m³ : 30 630 + 49 × 1 767 + (99 − 49) × 993 + (150 − 99) × 657 = 200 370 €.
 */
export function computeBalneoPts(volumeM3: number): {
  eligible: boolean;
  tier: string;
  fixedPart: number;
  variablePart: number;
  total: number;
  formula: string;
} {
  const v = Math.floor(volumeM3);
  if (!Number.isFinite(v) || v < 25) {
    return {
      eligible: false,
      tier: "< 25 m³ (non éligible)",
      fixedPart: 0,
      variablePart: 0,
      total: 0,
      formula: "Seuil minimal requis : 25 m³",
    };
  }

  if (v <= 49) {
    const fixedPart = 12763;
    const variablePart = v * 1767;
    return {
      eligible: true,
      tier: "25–49 m³",
      fixedPart,
      variablePart,
      total: fixedPart + variablePart,
      formula: `12 763 + ${v} × 1 767`,
    };
  }

  if (v <= 99) {
    const fixedPart = 20420;
    const t2 = v - 49;
    const variablePart = 49 * 1767 + t2 * 993;
    return {
      eligible: true,
      tier: "50–99 m³",
      fixedPart,
      variablePart,
      total: fixedPart + variablePart,
      formula: `20 420 + 49 × 1 767 + ${t2} × 993`,
    };
  }

  if (v <= 199) {
    const fixedPart = 30630;
    const t3 = v - 99;
    const variablePart = 49 * 1767 + 50 * 993 + t3 * 657;
    return {
      eligible: true,
      tier: "100–199 m³",
      fixedPart,
      variablePart,
      total: fixedPart + variablePart,
      formula: `30 630 + 49 × 1 767 + 50 × 993 + ${t3} × 657`,
    };
  }

  const fixedPart = 30630;
  const t4 = v - 199;
  const variablePart = 49 * 1767 + 50 * 993 + 100 * 657 + t4 * 558;
  return {
    eligible: true,
    tier: "≥ 200 m³",
    fixedPart,
    variablePart,
    total: fixedPart + variablePart,
    formula: `30 630 + 49 × 1 767 + 50 × 993 + 100 × 657 + ${t4} × 558`,
  };
}

/**
 * Calcule le forfait Téléréadaptation HTP (Notice technique 2024/2025 p. 26).
 * Conditions : DAS Z75.3 + >= 3 actes RR/semaine + >= 2 types de professionnels.
 * Valorisation : 1 à 5 journées reconstituées × 2 × GMT HTP × facteur.
 */
export function computeTelereadaptation(params: {
  hasZ753: boolean;
  nbActesRr: number;
  nbProfTypes: number;
  htpGmtTarif: number;
  factor: number;
}): {
  eligible: boolean;
  reason: string;
  reconstructedDays: number;
  baseAmount: number;
  adjustedAmount: number;
} {
  const actes = Math.max(0, Math.floor(params.nbActesRr));
  const profs = Math.max(0, Math.floor(params.nbProfTypes));

  if (!params.hasZ753) {
    return {
      eligible: false,
      reason: "DAS Z75.3 requis",
      reconstructedDays: 0,
      baseAmount: 0,
      adjustedAmount: 0,
    };
  }
  if (profs < 2) {
    return {
      eligible: false,
      reason: "Au moins 2 types de professionnels requis",
      reconstructedDays: 0,
      baseAmount: 0,
      adjustedAmount: 0,
    };
  }
  if (actes < 3) {
    return {
      eligible: false,
      reason: "Au moins 3 actes RR / semaine requis",
      reconstructedDays: 0,
      baseAmount: 0,
      adjustedAmount: 0,
    };
  }

  let reconstructedDays = 1;
  if (actes >= 15) reconstructedDays = 5;
  else if (actes >= 12) reconstructedDays = 4;
  else if (actes >= 9) reconstructedDays = 3;
  else if (actes >= 6) reconstructedDays = 2;

  const baseAmount = reconstructedDays * 2 * params.htpGmtTarif;
  return {
    eligible: true,
    reason: "Éligible (valorisation 2 × GMT par journée reconstituée)",
    reconstructedDays,
    baseAmount,
    adjustedAmount: baseAmount * params.factor,
  };
}
