export interface GhmSection {
  page: number;
  kind: "chapter" | "annexe" | "cmd" | "racine";
  code: string;
  cmd?: string;
  title: string;
}

export interface GhmDocumentMeta {
  id: string;
  year: string;
  volume: number;
  title: string;
  shortTitle: string;
  statusLabel: string;
  originalName: string;
  sourceFile: string;
  jsonFile: string;
  txtFile: string;
  latestStem: string;
  pageCount: number;
  wordCount: number;
  sizeBytes: number;
  sha256: string;
  sectionCount: number;
  sections: GhmSection[];
}

export interface GhmCsvSource {
  label: string;
  file: string;
  companion: string;
  rows: number;
}

export interface GhmCmdSummary {
  code: string;
  label: string;
  racineCount: number;
  diagRows: number;
  acteRows: number;
  vol2Page: number;
  vol3Page: number;
}

export interface GhmRacine {
  cmd: string;
  code: string;
  type: "M" | "C" | "K" | "Z";
  label: string;
  vol2Page: number;
}

export interface GhmListEntry {
  cmd: string;
  list: string;
  listLabel: string;
  code: string;
  label: string;
}

export interface GhmCmaEntry {
  code: string;
  level: 2 | 3 | 4;
  label: string;
}

export interface GhmOverviewData {
  generatedAt: string;
  version: string;
  sourceDir: string;
  coverageNote: string;
  stats: {
    cmdCount: number;
    racineCount: number;
    racineTypes: Record<"M" | "C" | "K" | "Z", number>;
    diagListCount: number;
    diagRowCount: number;
    diagCodeCount: number;
    acteListCount: number;
    acteRowCount: number;
    acteCodeCount: number;
    cmaCount: number;
    cmaLevels: Record<"2" | "3" | "4", number>;
    totalPages: number;
    totalWords: number;
  };
  documents: GhmDocumentMeta[];
  csvSources: GhmCsvSource[];
  cmds: GhmCmdSummary[];
  racines: GhmRacine[];
}

export interface GhmSearchHit {
  docId: string;
  volume: number;
  shortTitle: string;
  page: number;
  occurrences: number;
  snippet: string;
}

export const GHM_TYPE_LABELS: Record<"M" | "C" | "K" | "Z", string> = {
  M: "Médecine",
  C: "Chirurgie",
  K: "Interventionnel",
  Z: "Indifférencié",
};

export function foldGhmText(input: string): string {
  return input
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function filterGhmRacines(
  racines: GhmRacine[],
  opts: { cmd?: string; type?: string; query?: string },
): GhmRacine[] {
  const cmd = opts.cmd?.trim() ?? "";
  const type = opts.type?.trim() ?? "";
  const q = foldGhmText(opts.query ?? "");
  return racines.filter((r) => {
    if (cmd && r.cmd !== cmd) return false;
    if (type && r.type !== type) return false;
    if (q) {
      const hay = foldGhmText(`${r.code} ${r.label} CMD ${r.cmd}`);
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function filterGhmListEntries(
  entries: GhmListEntry[],
  opts: { cmd?: string; query?: string; limit?: number },
): { total: number; items: GhmListEntry[] } {
  const cmd = opts.cmd?.trim() ?? "";
  const q = foldGhmText(opts.query ?? "");
  const limit = opts.limit ?? 80;
  const matched: GhmListEntry[] = [];
  let total = 0;

  for (const e of entries) {
    if (cmd && e.cmd !== cmd) continue;
    if (q) {
      const hay = foldGhmText(`${e.list} ${e.listLabel} ${e.code} ${e.label}`);
      if (!hay.includes(q)) continue;
    }
    total += 1;
    if (matched.length < limit) matched.push(e);
  }
  return { total, items: matched };
}

export function filterGhmCma(
  entries: GhmCmaEntry[],
  opts: { level?: number | null; query?: string; limit?: number },
): { total: number; items: GhmCmaEntry[] } {
  const level = opts.level ?? null;
  const q = foldGhmText(opts.query ?? "");
  const qCompact = q.replace(/\./g, "");
  const limit = opts.limit ?? 100;
  const matched: GhmCmaEntry[] = [];
  let total = 0;

  for (const e of entries) {
    if (level !== null && e.level !== level) continue;
    if (q) {
      const hay = foldGhmText(`${e.code} ${e.label}`);
      if (!hay.includes(q) && !e.code.toLowerCase().includes(qCompact)) continue;
    }
    total += 1;
    if (matched.length < limit) matched.push(e);
  }
  return { total, items: matched };
}

export function searchGhmPages(
  pagesByDoc: { doc: GhmDocumentMeta; pages: { page: number; text: string }[] }[],
  rawQuery: string,
  opts: { vol?: number | null; limit?: number } = {},
): GhmSearchHit[] {
  const q = foldGhmText(rawQuery);
  if (q.length < 2) return [];
  const limit = opts.limit ?? 40;
  const hits: GhmSearchHit[] = [];

  for (const { doc, pages } of pagesByDoc) {
    if (opts.vol && doc.volume !== opts.vol) continue;
    for (const pg of pages) {
      const folded = foldGhmText(pg.text);
      const pos = folded.indexOf(q);
      if (pos === -1) continue;
      let count = 0;
      let cursor = pos;
      while (cursor !== -1 && count < 50) {
        count += 1;
        cursor = folded.indexOf(q, cursor + q.length);
      }
      const flat = pg.text.replace(/\s+/g, " ").trim();
      const approxPos = Math.min(Math.max(0, pos), Math.max(0, flat.length - 1));
      const start = Math.max(0, approxPos - 75);
      const end = Math.min(flat.length, approxPos + q.length + 145);
      const snippet = `${start > 0 ? "…" : ""}${flat.slice(start, end)}${end < flat.length ? "…" : ""}`;
      hits.push({
        docId: doc.id,
        volume: doc.volume,
        shortTitle: doc.shortTitle,
        page: pg.page,
        occurrences: count,
        snippet,
      });
      if (hits.length >= limit) return hits;
    }
  }
  return hits;
}
