export type FinancementSector = "daf" | "oqn";
export type FinancementViewSector = FinancementSector | "compare";
export type FinancementDiffKind = "modified" | "added" | "removed";
export type FinancementSortKey = "deltaDesc" | "deltaAsc" | "absDelta" | "gmt";

export interface FinancementPctStats {
  count: number;
  avg: number;
  median: number;
  min: number;
  max: number;
}

export interface FinancementFieldDiff {
  old: number | null;
  new: number | null;
  delta: number | null;
  deltaPct: number | null;
}

export interface FinancementGmtModified {
  gmt: string;
  gme: string;
  cm: string;
  gn: string;
  mode: "hc" | "htp";
  label: string;
  oldLabel: string | null;
  labelChanged: boolean;
  hasTarifChange: boolean;
  changes: Record<string, FinancementFieldDiff>;
  tzbDeltaPct: number | null;
  tzf1DeltaPct: number | null;
  szhDeltaPct: number | null;
}

export interface FinancementGmtAddedRemoved {
  gmt: string;
  gme: string;
  label: string;
  mode: "hc" | "htp";
  dzf: number | null;
  fzf: number | null;
  tzb: number | null;
  szb: number | null;
  tzf1: number | null;
  tzf2: number | null;
  tzf3: number | null;
  szh: number | null;
}

export interface FinancementSectorSummary {
  prevCount: number;
  currCount: number;
  added: number;
  removed: number;
  tarifChanged: number;
  labelChanged: number;
  tzbStats: FinancementPctStats | null;
  tzf1Stats: FinancementPctStats | null;
  szhStats: FinancementPctStats | null;
}

export interface FinancementCmStat {
  cm: string;
  count: number;
  avgPct: number;
  minPct: number;
  maxPct: number;
}

export interface FinancementSectorFull {
  summary: FinancementSectorSummary;
  cmSummary: FinancementCmStat[];
  added: FinancementGmtAddedRemoved[];
  removed: FinancementGmtAddedRemoved[];
  modified: FinancementGmtModified[];
}

export interface FinancementTransportDiff {
  group: string;
  label: string;
  status: "modified" | "added" | "removed" | "unchanged";
  old: number | null;
  new: number | null;
  delta: number | null;
  deltaPct: number | null;
}

export interface FinancementCoefDiff {
  label: string;
  status: "modified" | "added" | "removed" | "unchanged";
  old: number | null;
  new: number | null;
  delta: number | null;
}

export interface FinancementPtsDiff {
  name: string;
  status: "modified" | "added" | "removed" | "unchanged";
  old: number | null;
  new: number | null;
  delta: number | null;
  deltaPct: number | null;
}

export interface FinancementHighlight {
  category: string;
  title: string;
  detail: string;
  sectors: FinancementSector[];
}

export interface FinancementDocumentMeta {
  year: string;
  family: "ifaq" | "smr_notice";
  title: string;
  reference: string;
  source: string;
  txtCompanion: string;
  sizeKB: number;
  estimatedPages: number;
  extractedWords: number;
  textExtractionStatus: "ok" | "unavailable_font_encoding";
  headings: string[];
}

export interface FinancementTransitionOverview {
  id: string;
  fromYear: number;
  toYear: number;
  label: string;
  badge: string;
  sources: string[];
  highlights: FinancementHighlight[];
  oncEligibleGns: { gn: string; label: string }[];
  oqnCorrections: { gn: string; label: string; correctionPct: number }[];
  sectors: {
    daf: { summary: FinancementSectorSummary; cmSummary: FinancementCmStat[] };
    oqn: { summary: FinancementSectorSummary; cmSummary: FinancementCmStat[] };
  };
  transport: {
    daf: FinancementTransportDiff[];
    oqn: FinancementTransportDiff[];
  };
  coefs: {
    geo: FinancementCoefDiff[];
    reprise: FinancementCoefDiff[];
    segur: FinancementCoefDiff[];
  };
  pts: FinancementPtsDiff[];
}

export interface FinancementTransitionFull
  extends Omit<FinancementTransitionOverview, "sectors"> {
  sectors: {
    daf: FinancementSectorFull;
    oqn: FinancementSectorFull;
  };
}

export interface FinancementHistoryOverview {
  generatedAt: string;
  directory: string;
  yearsAvailable: number[];
  documents: FinancementDocumentMeta[];
  transitions: FinancementTransitionOverview[];
}

export interface FinancementHistoryFull
  extends Omit<FinancementHistoryOverview, "transitions"> {
  transitions: FinancementTransitionFull[];
}

export interface FinancementCompareRow {
  gmt: string;
  gme: string;
  cm: string;
  gn: string;
  mode: "hc" | "htp";
  label: string;
  dafTzf1Old: number | null;
  dafTzf1New: number | null;
  dafDeltaPct: number | null;
  dafTzbDeltaPct: number | null;
  oqnTzf1Old: number | null;
  oqnTzf1New: number | null;
  oqnDeltaPct: number | null;
  oqnTzbDeltaPct: number | null;
  gapOqnMinusDafPct: number | null;
}

export interface FinancementDiffQueryParams {
  q?: string;
  cm?: string;
  mode?: "all" | "hc" | "htp";
  onlyTarif?: boolean;
  sort?: FinancementSortKey;
}

function normTxt(s: string): string {
  return (s || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function primaryDeltaPct(row: {
  tzf1DeltaPct: number | null;
  tzbDeltaPct: number | null;
  szhDeltaPct: number | null;
}): number | null {
  return row.tzf1DeltaPct ?? row.tzbDeltaPct ?? row.szhDeltaPct ?? null;
}

export function filterAndSortModifiedGmt(
  rows: FinancementGmtModified[],
  params: FinancementDiffQueryParams,
): FinancementGmtModified[] {
  const tokens = normTxt(params.q || "").split(/\s+/).filter(Boolean);
  const cm = (params.cm || "").trim();
  const mode = params.mode || "all";
  const onlyTarif = params.onlyTarif ?? false;
  const sort: FinancementSortKey = params.sort || "absDelta";

  const filtered = rows.filter((r) => {
    if (onlyTarif && !r.hasTarifChange) return false;
    if (cm && r.cm !== cm) return false;
    if (mode !== "all" && r.mode !== mode) return false;
    if (!tokens.length) return true;
    const hay = normTxt(`${r.gmt} ${r.gme} ${r.gn} ${r.label} ${r.oldLabel ?? ""}`);
    return tokens.every((t) => hay.includes(t));
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sort === "gmt") {
      return a.gmt.localeCompare(b.gmt) || a.gme.localeCompare(b.gme);
    }
    const pa = primaryDeltaPct(a);
    const pb = primaryDeltaPct(b);
    if (pa === null && pb === null) return a.gmt.localeCompare(b.gmt);
    if (pa === null) return 1;
    if (pb === null) return -1;
    if (sort === "deltaDesc") return pb - pa || a.gmt.localeCompare(b.gmt);
    if (sort === "deltaAsc") return pa - pb || a.gmt.localeCompare(b.gmt);
    return Math.abs(pb) - Math.abs(pa) || a.gmt.localeCompare(b.gmt);
  });
  return sorted;
}

export function filterAddedRemovedGmt(
  rows: FinancementGmtAddedRemoved[],
  params: { q?: string; cm?: string; mode?: "all" | "hc" | "htp" },
): FinancementGmtAddedRemoved[] {
  const tokens = normTxt(params.q || "").split(/\s+/).filter(Boolean);
  const cm = (params.cm || "").trim();
  const mode = params.mode || "all";
  return rows.filter((r) => {
    if (cm && !r.gme.startsWith(cm)) return false;
    if (mode !== "all" && r.mode !== mode) return false;
    if (!tokens.length) return true;
    const hay = normTxt(`${r.gmt} ${r.gme} ${r.label}`);
    return tokens.every((t) => hay.includes(t));
  });
}

export function buildDafOqnComparisonRows(
  dafRows: FinancementGmtModified[],
  oqnRows: FinancementGmtModified[],
): FinancementCompareRow[] {
  const map = new Map<string, { daf?: FinancementGmtModified; oqn?: FinancementGmtModified }>();
  for (const r of dafRows) {
    const k = `${r.gmt}|${r.gme}`;
    const entry = map.get(k) ?? {};
    entry.daf = r;
    map.set(k, entry);
  }
  for (const r of oqnRows) {
    const k = `${r.gmt}|${r.gme}`;
    const entry = map.get(k) ?? {};
    entry.oqn = r;
    map.set(k, entry);
  }

  const out: FinancementCompareRow[] = [];
  for (const { daf, oqn } of map.values()) {
    const ref = daf ?? oqn;
    if (!ref) continue;
    const dafPct = daf ? primaryDeltaPct(daf) : null;
    const oqnPct = oqn ? primaryDeltaPct(oqn) : null;
    const gap =
      dafPct !== null && oqnPct !== null
        ? Math.round((oqnPct - dafPct) * 100) / 100
        : null;
    out.push({
      gmt: ref.gmt,
      gme: ref.gme,
      cm: ref.cm,
      gn: ref.gn,
      mode: ref.mode,
      label: ref.label,
      dafTzf1Old: daf?.changes.tzf1?.old ?? daf?.changes.tzb?.old ?? null,
      dafTzf1New: daf?.changes.tzf1?.new ?? daf?.changes.tzb?.new ?? null,
      dafDeltaPct: dafPct,
      dafTzbDeltaPct: daf?.tzbDeltaPct ?? null,
      oqnTzf1Old: oqn?.changes.tzf1?.old ?? oqn?.changes.tzb?.old ?? null,
      oqnTzf1New: oqn?.changes.tzf1?.new ?? oqn?.changes.tzb?.new ?? null,
      oqnDeltaPct: oqnPct,
      oqnTzbDeltaPct: oqn?.tzbDeltaPct ?? null,
      gapOqnMinusDafPct: gap,
    });
  }
  return out;
}

export function filterAndSortCompareRows(
  rows: FinancementCompareRow[],
  params: { q?: string; cm?: string; mode?: "all" | "hc" | "htp"; sort?: FinancementSortKey },
): FinancementCompareRow[] {
  const tokens = normTxt(params.q || "").split(/\s+/).filter(Boolean);
  const cm = (params.cm || "").trim();
  const mode = params.mode || "all";
  const sort = params.sort || "absDelta";

  const filtered = rows.filter((r) => {
    if (cm && r.cm !== cm) return false;
    if (mode !== "all" && r.mode !== mode) return false;
    if (!tokens.length) return true;
    const hay = normTxt(`${r.gmt} ${r.gme} ${r.gn} ${r.label}`);
    return tokens.every((t) => hay.includes(t));
  });

  return [...filtered].sort((a, b) => {
    if (sort === "gmt") return a.gmt.localeCompare(b.gmt) || a.gme.localeCompare(b.gme);
    const va = a.gapOqnMinusDafPct;
    const vb = b.gapOqnMinusDafPct;
    if (va === null && vb === null) return a.gmt.localeCompare(b.gmt);
    if (va === null) return 1;
    if (vb === null) return -1;
    if (sort === "deltaDesc") return vb - va || a.gmt.localeCompare(b.gmt);
    if (sort === "deltaAsc") return va - vb || a.gmt.localeCompare(b.gmt);
    return Math.abs(vb) - Math.abs(va) || a.gmt.localeCompare(b.gmt);
  });
}

export function toOverview(full: FinancementHistoryFull): FinancementHistoryOverview {
  return {
    generatedAt: full.generatedAt,
    directory: full.directory,
    yearsAvailable: full.yearsAvailable,
    documents: full.documents,
    transitions: full.transitions.map((t) => ({
      id: t.id,
      fromYear: t.fromYear,
      toYear: t.toYear,
      label: t.label,
      badge: t.badge,
      sources: t.sources,
      highlights: t.highlights,
      oncEligibleGns: t.oncEligibleGns,
      oqnCorrections: t.oqnCorrections,
      sectors: {
        daf: { summary: t.sectors.daf.summary, cmSummary: t.sectors.daf.cmSummary },
        oqn: { summary: t.sectors.oqn.summary, cmSummary: t.sectors.oqn.cmSummary },
      },
      transport: t.transport,
      coefs: t.coefs,
      pts: t.pts,
    })),
  };
}

export function formatSignedPct(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const sign = val > 0 ? "+" : val < 0 ? "−" : "";
  const formatted = Math.abs(val).toFixed(digits).replace(".", ",");
  return `${sign}${formatted} %`;
}

export function formatCoefPct(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  const pct = val * 100;
  const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
  return `${sign}${Math.abs(pct).toFixed(2).replace(".", ",")} %`;
}

export function countTransitionChanges(t: FinancementTransitionOverview, sector: FinancementViewSector): number {
  const sDaf = t.sectors.daf.summary;
  const sOqn = t.sectors.oqn.summary;
  const gmtChanges =
    sector === "daf"
      ? sDaf.added + sDaf.removed + sDaf.tarifChanged
      : sector === "oqn"
        ? sOqn.added + sOqn.removed + sOqn.tarifChanged
        : Math.max(
            sDaf.added + sDaf.removed + sDaf.tarifChanged,
            sOqn.added + sOqn.removed + sOqn.tarifChanged,
          );
  const trList = sector === "oqn" ? t.transport.oqn : t.transport.daf;
  const trChanges = trList.filter((x) => x.status !== "unchanged").length;
  const coefChanges =
    t.coefs.geo.filter((x) => x.status !== "unchanged").length +
    t.coefs.reprise.filter((x) => x.status !== "unchanged").length +
    t.coefs.segur.filter((x) => x.status !== "unchanged").length;
  const ptsChanges = t.pts.filter((x) => x.status !== "unchanged").length;
  return gmtChanges + trChanges + coefChanges + ptsChanges;
}
