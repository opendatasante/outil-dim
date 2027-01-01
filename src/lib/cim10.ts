import fs from "node:fs";
import path from "node:path";
import type { ChapterNode, CimDetail, CimHistoryData, CimSearchRow, CimStats } from "./types";
import { matchCimSubdivisions } from "./cimSubdivisions";
import { normCode, normSearch } from "./normalize";
import { getCimSubdivisions } from "./pmsiExtras";

export { normCode, normSearch };

type RawIndexTuple = [
  string, // 0: code (no dot)
  string, // 1: displayCode
  string, // 2: long
  string, // 3: short
  string, // 4: mco
  string, // 5: ssr
  string, // 6: psy
  string, // 7: cm
  number, // 8: cma (0/1)
  number, // 9: secIntent (0/1)
  string, // 10: chapterCode
  string, // 11: usage
  number, // 12: hasNotes
];

interface IndexedEntry extends CimSearchRow {
  normLong: string;
  normShort: string;
}

interface CmaExclusionData {
  alias: Record<string, string>;
  lists: Record<string, string[]>;
}

const DATA_DIR = path.join(process.cwd(), "data", "generated");

let cachedIndex: IndexedEntry[] | null = null;
let cachedIndexMap: Map<string, IndexedEntry> | null = null;
let cachedChapters: ChapterNode[] | null = null;
let cachedStats: CimStats | null = null;
let cachedHistory: CimHistoryData | null = null;
let cachedCma: { alias: Record<string, string>; listSets: Map<string, Set<string>> } | null = null;
const detailShardCache = new Map<string, Record<string, CimDetail>>();

function loadIndex(): IndexedEntry[] {
  if (cachedIndex) return cachedIndex;
  const raw = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "index.json"), "utf8"),
  ) as RawIndexTuple[];
  const map = new Map<string, IndexedEntry>();
  cachedIndex = raw.map((t) => {
    const entry: IndexedEntry = {
      code: t[0],
      displayCode: t[1],
      long: t[2],
      short: t[3],
      mco: t[4],
      ssr: t[5],
      psy: t[6],
      cm: t[7],
      cma: t[8] === 1,
      secIntent: t[9] === 1,
      chapterCode: t[10],
      usage: (t[11] === "dagger" || t[11] === "aster" ? t[11] : "") as "" | "dagger" | "aster",
      hasNotes: t[12] === 1,
      normLong: normSearch(t[2]),
      normShort: normSearch(t[3]),
    };
    map.set(entry.code, entry);
    return entry;
  });
  cachedIndexMap = map;
  return cachedIndex;
}

export function getIndexMap(): Map<string, IndexedEntry> {
  if (!cachedIndexMap) loadIndex();
  return cachedIndexMap!;
}

export function getChapters(): ChapterNode[] {
  if (cachedChapters) return cachedChapters;
  cachedChapters = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "chapters.json"), "utf8"),
  ) as ChapterNode[];
  return cachedChapters;
}

export function getStats(): CimStats {
  if (cachedStats) return cachedStats;
  cachedStats = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "stats.json"), "utf8"),
  ) as CimStats;
  return cachedStats;
}

export function getCimHistory(): CimHistoryData {
  if (cachedHistory) return cachedHistory;
  const histPath = path.join(DATA_DIR, "cim10_history.json");
  if (!fs.existsSync(histPath)) {
    cachedHistory = { generatedAt: "", versions: [], transitions: [] };
    return cachedHistory;
  }
  cachedHistory = JSON.parse(fs.readFileSync(histPath, "utf8")) as CimHistoryData;
  return cachedHistory;
}

export function getCmaExclusions() {
  if (cachedCma) return cachedCma;
  const data = JSON.parse(
    fs.readFileSync(path.join(DATA_DIR, "cma_exclusions.json"), "utf8"),
  ) as CmaExclusionData;
  const listSets = new Map<string, Set<string>>();
  for (const [k, arr] of Object.entries(data.lists)) {
    listSets.set(k, new Set(arr));
  }
  cachedCma = { alias: data.alias, listSets };
  return cachedCma;
}

function loadDetailShard(letter: string): Record<string, CimDetail> {
  const key = letter.toUpperCase();
  const cached = detailShardCache.get(key);
  if (cached) return cached;
  const shardPath = path.join(DATA_DIR, "details", `${key}.json`);
  if (!fs.existsSync(shardPath)) return {};
  const data = JSON.parse(fs.readFileSync(shardPath, "utf8")) as Record<string, CimDetail>;
  detailShardCache.set(key, data);
  return data;
}

export function getCodeDetail(rawCode: string): CimDetail | null {
  const code = normCode(rawCode);
  if (!code) return null;
  const shard = loadDetailShard(code[0]);
  const detail = shard[code];
  if (!detail) return null;

  // Trouve les codes enfants directs (ex: A00 -> A000, A001, A009)
  const index = loadIndex();
  const children: CimDetail["children"] = [];
  for (const e of index) {
    if (e.code !== code && e.code.startsWith(code) && e.code.length === code.length + 1) {
      children.push({
        code: e.code,
        displayCode: e.displayCode,
        short: e.short,
        ssr: e.ssr,
        cma: e.cma,
      });
    } else if (
      e.code !== code &&
      (code.length === 3 || code.length === 4) &&
      e.code.startsWith(code + "+") &&
      e.code.length === code.length + 2
    ) {
      children.push({
        code: e.code,
        displayCode: e.displayCode,
        short: e.short,
        ssr: e.ssr,
        cma: e.cma,
      });
    }
  }
  const subdivisions = matchCimSubdivisions(code, getCimSubdivisions());
  return {
    ...detail,
    children: children.slice(0, 60),
    ...(subdivisions.length > 0 ? { subdivisions } : {}),
  };
}

/**
 * Retourne tous les sous-codes appartenant exactement à un préfixe CIM-10 (ex: X47 -> 640 codes).
 */
export function getCodesByPrefix(rawPrefix: string) {
  const prefix = normCode(rawPrefix);
  if (!prefix || prefix.length < 3) return [];
  const index = loadIndex();
  const out = [];
  for (const r of index) {
    if (r.code !== prefix && r.code.startsWith(prefix)) {
      out.push({
        code: r.code,
        displayCode: r.displayCode,
        short: r.short,
        long: r.long,
        ssr: r.ssr,
        mco: r.mco,
        cma: r.cma,
        secIntent: r.secIntent,
      });
    }
  }
  out.sort((a, b) => a.code.localeCompare(b.code));
  return out;
}

export interface SearchParams {
  q?: string;
  mco?: string;
  ssr?: string;
  psy?: string;
  cm?: string;
  cma?: boolean;
  sec?: boolean;
  chapter?: string;
  limit?: number;
  offset?: number;
}

export function searchCodes(params: SearchParams) {
  const index = loadIndex();
  const qRaw = (params.q || "").trim();
  const qCode = normCode(qRaw);
  const qText = normSearch(qRaw);
  const tokens = qText ? qText.split(/\s+/).filter(Boolean) : [];
  const limit = Math.min(Math.max(params.limit || 40, 1), 150);
  const offset = Math.max(params.offset || 0, 0);

  const scored: { entry: IndexedEntry; score: number }[] = [];

  for (const e of index) {
    if (params.mco && e.mco !== params.mco) continue;
    if (params.ssr && e.ssr !== params.ssr) continue;
    if (params.psy && e.psy !== params.psy) continue;
    if (params.cm && e.cm !== params.cm) continue;
    if (params.cma && !e.cma) continue;
    if (params.sec && !e.secIntent) continue;
    if (params.chapter && e.chapterCode !== params.chapter) continue;

    if (!qRaw) {
      scored.push({ entry: e, score: 1 });
      continue;
    }

    let score = 0;
    if (e.code === qCode) {
      score = 1000;
    } else if (qCode.length >= 2 && e.code.startsWith(qCode)) {
      score = 800 - e.code.length;
    } else if (tokens.length > 0) {
      let allMatch = true;
      for (const tok of tokens) {
        if (e.normLong.includes(tok) || e.normShort.includes(tok) || e.code.toLowerCase().includes(tok)) {
          continue;
        }
        allMatch = false;
        break;
      }
      if (!allMatch) continue;
      if (e.normLong.startsWith(qText)) score = 400;
      else if (e.normLong.includes(qText)) score = 250;
      else score = 100;
      // Favorise les codes courts/racines à pertinence égale
      score += Math.max(0, 10 - e.code.length);
    } else {
      continue;
    }

    scored.push({ entry: e, score });
  }

  if (qRaw) {
    scored.sort((a, b) => b.score - a.score || a.entry.code.localeCompare(b.entry.code));
  }

  const total = scored.length;
  const page = scored.slice(offset, offset + limit).map(({ entry }) => ({
    code: entry.code,
    displayCode: entry.displayCode,
    long: entry.long,
    short: entry.short,
    mco: entry.mco,
    ssr: entry.ssr,
    psy: entry.psy,
    cm: entry.cm,
    cma: entry.cma,
    secIntent: entry.secIntent,
    chapterCode: entry.chapterCode,
    usage: entry.usage,
    hasNotes: entry.hasNotes,
  }));

  return { total, offset, limit, results: page };
}
