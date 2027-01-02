export interface MgGmeSection {
  page: number;
  kind: "chapter" | "annexe" | "cm" | "gn";
  code: string;
  cm?: string;
  title: string;
}

export interface MgGmeDocument {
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
  sections: MgGmeSection[];
}

export interface MgGmeDiffLine {
  type: "add" | "del";
  text: string;
}

export interface MgGmeDiffItem {
  page: number;
  sectionCode: string;
  sectionTitle: string;
  cm: string;
  addedLines: number;
  removedLines: number;
  status: "added" | "removed" | "modified";
  lines: MgGmeDiffLine[];
}

export interface MgGmeVolumeDiff {
  volume: number;
  title: string;
  fromYear: string;
  toYear: string;
  fromDocId: string;
  toDocId: string;
  fromPages: number;
  toPages: number;
  fromWords: number;
  toWords: number;
  changedPagesTotal: number;
  addedLinesTotal: number;
  removedLinesTotal: number;
  truncatedDetails: boolean;
  gnAdded: MgGmeSection[];
  gnRemoved: MgGmeSection[];
  items: MgGmeDiffItem[];
}

export interface MgGmeHistoryData {
  generatedAt: string;
  sourceDir: string;
  coverageNote: string;
  documents: MgGmeDocument[];
  diffs: Record<string, MgGmeVolumeDiff>;
}

export interface MgGmePageRecord {
  page: number;
  text: string;
}

export interface MgGmeSearchHit {
  docId: string;
  year: string;
  volume: number;
  shortTitle: string;
  page: number;
  occurrences: number;
  snippet: string;
}

export function foldMgText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function filterMgSections(
  sections: MgGmeSection[],
  opts: { kind?: "all" | MgGmeSection["kind"]; cm?: string; query?: string } = {},
): MgGmeSection[] {
  const kind = opts.kind ?? "all";
  const cm = opts.cm ?? "";
  const q = foldMgText(opts.query ?? "");

  return sections.filter((s) => {
    if (kind !== "all" && s.kind !== kind) return false;
    if (cm && s.kind === "gn" && s.cm !== cm) return false;
    if (cm && s.kind === "cm" && s.code !== cm) return false;
    if (!q) return true;
    return foldMgText(`${s.code} ${s.title} ${s.cm ?? ""}`).includes(q);
  });
}

export function searchMgPages(
  docs: Array<{ id: string; year: string; volume: number; shortTitle: string; pages: MgGmePageRecord[] }>,
  query: string,
  opts: { volume?: "all" | number; year?: "all" | string; limit?: number } = {},
): MgGmeSearchHit[] {
  const q = foldMgText(query);
  if (q.length < 2) return [];

  const volume = opts.volume ?? "all";
  const year = opts.year ?? "all";
  const limit = opts.limit ?? 50;

  const hits: MgGmeSearchHit[] = [];

  for (const doc of docs) {
    if (volume !== "all" && doc.volume !== volume) continue;
    if (year !== "all" && doc.year !== year) continue;

    for (const pg of doc.pages) {
      const folded = foldMgText(pg.text);
      if (!folded.includes(q)) continue;

      let occurrences = 0;
      let idx = folded.indexOf(q);
      const firstIdx = idx;
      while (idx !== -1) {
        occurrences += 1;
        idx = folded.indexOf(q, idx + q.length);
      }

      const cleanText = pg.text.replace(/\s+/g, " ").trim();
      const approxRatio = folded.length > 0 ? cleanText.length / folded.length : 1;
      const startChar = Math.max(0, Math.floor(firstIdx * approxRatio) - 70);
      const endChar = Math.min(cleanText.length, startChar + 220);
      const prefix = startChar > 0 ? "…" : "";
      const suffix = endChar < cleanText.length ? "…" : "";

      hits.push({
        docId: doc.id,
        year: doc.year,
        volume: doc.volume,
        shortTitle: doc.shortTitle,
        page: pg.page,
        occurrences,
        snippet: `${prefix}${cleanText.slice(startChar, endChar)}${suffix}`,
      });
    }
  }

  hits.sort((a, b) => {
    if (a.year !== b.year) return b.year.localeCompare(a.year);
    if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
    return a.volume - b.volume || a.page - b.page;
  });

  return hits.slice(0, limit);
}
