import fs from "node:fs";
import path from "node:path";
import { normSearch } from "./normalize";

export interface GmtTarif {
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

export interface TransportTarif {
  group: string;
  label: string;
  tarif: number;
}

export interface CoefEntry {
  label: string;
  value: number;
}

export interface PtsEntry {
  name: string;
  amount: number;
}

export interface SmrTarifsBundle {
  year: number;
  source: string;
  daf: GmtTarif[];
  oqn: GmtTarif[];
  transportDaf: TransportTarif[];
  transportOqn: TransportTarif[];
  coefGeo: CoefEntry[];
  coefSegur: CoefEntry[];
  pts: PtsEntry[];
}

const TARIFS_PATH = path.join(process.cwd(), "data", "generated", "smr_tarifs_2026.json");

let cachedBundle: SmrTarifsBundle | null = null;
let cachedWeeklyDaf: Record<string, GmtTarif> | null = null;
let cachedWeeklyOqn: Record<string, GmtTarif> | null = null;

export function getSmrTarifs(): SmrTarifsBundle {
  if (cachedBundle) return cachedBundle;
  cachedBundle = JSON.parse(fs.readFileSync(TARIFS_PATH, "utf8")) as SmrTarifsBundle;
  return cachedBundle;
}

/**
 * Indexe les GMT hebdomadaires (7xxx) par code GR (ex: "0106S") pour permettre
 * le calcul exact du plafond J90 + journées > J90.
 */
export function getWeeklyGmtByGr(sector: "daf" | "oqn"): Record<string, GmtTarif> {
  if (sector === "daf" && cachedWeeklyDaf) return cachedWeeklyDaf;
  if (sector === "oqn" && cachedWeeklyOqn) return cachedWeeklyOqn;
  const bundle = getSmrTarifs();
  const list = sector === "oqn" ? bundle.oqn : bundle.daf;
  const map: Record<string, GmtTarif> = {};
  for (const row of list) {
    if (!row.gmt.startsWith("7")) continue;
    const gr = row.gme.slice(0, 5);
    if (!map[gr]) map[gr] = row;
    if (!map[row.gme]) map[row.gme] = row;
  }
  if (sector === "daf") cachedWeeklyDaf = map;
  else cachedWeeklyOqn = map;
  return map;
}

export function searchGmtTarifs(params: {
  sector: "daf" | "oqn";
  q?: string;
  mode?: "all" | "htp" | "hc";
  limit?: number;
}) {
  const bundle = getSmrTarifs();
  const list = params.sector === "oqn" ? bundle.oqn : bundle.daf;
  const qRaw = (params.q || "").trim();
  const qNorm = normSearch(qRaw);
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const limit = Math.min(Math.max(params.limit || 50, 1), 150);

  const filtered = list.filter((row) => {
    const isHtp = row.gme.includes("L") || row.label.includes("/ HTP");
    if (params.mode === "htp" && !isHtp) return false;
    if (params.mode === "hc" && isHtp) return false;
    if (!tokens.length) return true;
    const hay = normSearch(`${row.gmt} ${row.gme} ${row.label}`);
    return tokens.every((t) => hay.includes(t));
  });

  const weeklyMap = getWeeklyGmtByGr(params.sector);
  const results = filtered.slice(0, limit).map((row) => {
    const isHtp = row.gme.includes("L") || row.label.includes("/ HTP");
    const isShortStay = row.gmt.startsWith("8");
    const weekly =
      !isHtp && !row.gmt.startsWith("7") && !isShortStay
        ? weeklyMap[row.gme] || weeklyMap[row.gme.slice(0, 5)] || null
        : null;
    return weekly ? { ...row, weeklyGmt: weekly } : row;
  });

  return {
    total: filtered.length,
    results,
  };
}
