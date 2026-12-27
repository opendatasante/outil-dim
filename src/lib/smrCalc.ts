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

export interface GmtValuation {
  isSingleDayHtp: boolean;
  zone: string;
  periodKey: "ZB" | "TZF1" | "TZF2" | "TZF3" | "ZH";
  baseAmount: number;
  adjustedAmount: number;
  perUnitAmount: number;
  unitLabel: "/ jour" | "/ venue";
  formula: string;
  periods: TzfPeriod[];
}

export function isSingleDayForfait(row: GmtRow): boolean {
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  return dzf === 1 && fzf === 1 && row.tzb === null && row.szh === null;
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

export function computeGmtValuation(
  row: GmtRow,
  units: number,
  factor: number,
): GmtValuation {
  const count = Math.max(1, units);
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  const periods = getForfaitPeriods(row);
  const singleDay = isSingleDayForfait(row);

  if (singleDay) {
    const unitBase = row.tzf1 ?? 0;
    const unitAdjusted = unitBase * factor;
    return {
      isSingleDayHtp: true,
      zone: "Forfait venue (HTP)",
      periodKey: "TZF1",
      baseAmount: unitBase * count,
      adjustedAmount: unitAdjusted * count,
      perUnitAmount: unitAdjusted,
      unitLabel: "/ venue",
      formula:
        count > 1
          ? `${count} × TZF1 (${formatEur(unitBase)})`
          : `TZF1 = ${formatEur(unitBase)}`,
      periods,
    };
  }

  const lastPeriod = periods[periods.length - 1];
  let zone = periods.length > 1 ? `Zone forfaitaire (${lastPeriod.key})` : "Zone forfaitaire";
  let periodKey: "ZB" | "TZF1" | "TZF2" | "TZF3" | "ZH" = "TZF1";
  let base = periods[0].amount;
  let formula = `TZF1 = ${formatEur(periods[0].amount)}`;

  if (count < dzf && row.tzb !== null && row.szb !== null) {
    const missing = dzf - count;
    base = Math.max(0, row.tzb - missing * row.szb);
    zone = "Zone basse";
    periodKey = "ZB";
    formula = `TZB (${formatEur(row.tzb)}) − ${missing} × SZB (${formatEur(row.szb)})`;
  } else if (count > fzf && row.szh !== null) {
    const extra = count - fzf;
    base = lastPeriod.amount + extra * row.szh;
    zone = "Zone haute";
    periodKey = "ZH";
    formula = `${lastPeriod.key} (${formatEur(lastPeriod.amount)}) + ${extra} × SZH (${formatEur(row.szh)})`;
  } else {
    const match = periods.find((p) => count >= p.start && count <= p.end) || lastPeriod;
    base = match.amount;
    periodKey = match.key;
    zone =
      periods.length > 1
        ? `Zone forfaitaire · ${match.key} (${match.start}–${match.end}j)`
        : "Zone forfaitaire";
    formula = `${match.key} = ${formatEur(match.amount)}`;
  }

  const adjustedAmount = base * factor;
  return {
    isSingleDayHtp: false,
    zone,
    periodKey,
    baseAmount: base,
    adjustedAmount,
    perUnitAmount: adjustedAmount / count,
    unitLabel: "/ jour",
    formula,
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
