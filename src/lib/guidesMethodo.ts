export type GuideChamp = "SMR" | "MCO" | "HAD";
export type GuideDiffStatus = "added" | "modified" | "removed";

export interface GuideSection {
  code: string;
  title: string;
  level: number;
  page: number;
  printedPage: number | null;
}

export interface GuideDocumentMeta {
  id: string;
  champ: GuideChamp;
  year: string;
  version: string;
  isOfficial: boolean;
  shortTitle: string;
  title: string;
  originalName: string;
  sourceFile: string;
  txtFile: string;
  jsonFile: string;
  latestStem: string | null;
  pageCount: number;
  wordCount: number;
  sizeBytes: number;
  sha256: string;
  sectionCount: number;
  sections: GuideSection[];
}

export interface GuideDiffEntry {
  status: GuideDiffStatus;
  code: string;
  title: string;
  fromPage: number | null;
  toPage: number | null;
  addedCount: number;
  removedCount: number;
  ratio: number;
  addedSamples: string[];
  removedSamples: string[];
}

export interface GuideTransition {
  id: string;
  champ: GuideChamp;
  label: string;
  fromDocId: string;
  toDocId: string;
  stats: {
    added: number;
    modified: number;
    removed: number;
    totalChanges: number;
    fromPages: number;
    toPages: number;
    fromWords: number;
    toWords: number;
  };
  diffs: GuideDiffEntry[];
}

export interface GuidesMethodoOverview {
  generatedAt: string;
  directory: string;
  coverageNote: string;
  documents: GuideDocumentMeta[];
  transitions: GuideTransition[];
  stats: {
    totalDocuments: number;
    totalPages: number;
    totalWords: number;
    byChamp: Record<GuideChamp, { documents: number; pages: number; words: number }>;
  };
}

export interface GuideSearchHit {
  docId: string;
  champ: GuideChamp;
  year: string;
  shortTitle: string;
  page: number;
  occurrences: number;
  snippet: string;
}

export const GUIDE_CHAMP_LABELS: Record<GuideChamp, string> = {
  SMR: "SMR",
  MCO: "MCO",
  HAD: "HAD",
};

export function foldGuideText(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function filterGuideDiffs(
  diffs: GuideDiffEntry[],
  opts: { status?: GuideDiffStatus | "all"; query?: string } = {},
): GuideDiffEntry[] {
  const status = opts.status ?? "all";
  const q = foldGuideText((opts.query ?? "").trim());
  return diffs.filter((d) => {
    if (status !== "all" && d.status !== status) return false;
    if (!q) return true;
    const hay = foldGuideText(
      [d.code, d.title, ...d.addedSamples, ...d.removedSamples].join(" "),
    );
    return hay.includes(q);
  });
}

export function filterGuideSections(
  sections: GuideSection[],
  query: string,
): GuideSection[] {
  const q = foldGuideText(query.trim());
  if (!q) return sections;
  return sections.filter((s) => foldGuideText(`${s.code} ${s.title}`).includes(q));
}

export function searchGuidePages(
  docs: Array<{ doc: GuideDocumentMeta; pages: Array<{ page: number; text: string }> }>,
  query: string,
  opts: { champ?: GuideChamp | "all"; docId?: string; limit?: number } = {},
): GuideSearchHit[] {
  const raw = query.trim();
  const q = foldGuideText(raw);
  if (q.length < 2) return [];
  const limit = opts.limit ?? 50;
  const hits: GuideSearchHit[] = [];

  for (const { doc, pages } of docs) {
    if (opts.champ && opts.champ !== "all" && doc.champ !== opts.champ) continue;
    if (opts.docId && opts.docId !== "all" && doc.id !== opts.docId) continue;

    for (const p of pages) {
      const folded = foldGuideText(p.text);
      let idx = folded.indexOf(q);
      if (idx < 0) continue;
      let count = 0;
      let pos = 0;
      while (pos < folded.length) {
        const next = folded.indexOf(q, pos);
        if (next < 0) break;
        count += 1;
        pos = next + q.length;
      }
      const start = Math.max(0, idx - 85);
      const end = Math.min(p.text.length, idx + q.length + 145);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < p.text.length ? "…" : "";
      const snippet = `${prefix}${p.text.slice(start, end).replace(/\s+/g, " ").trim()}${suffix}`;
      hits.push({
        docId: doc.id,
        champ: doc.champ,
        year: doc.year,
        shortTitle: doc.shortTitle,
        page: p.page,
        occurrences: count,
        snippet,
      });
    }
  }

  hits.sort((a, b) => {
    const yearCmp = b.year.localeCompare(a.year);
    if (yearCmp !== 0) return yearCmp;
    if (b.occurrences !== a.occurrences) return b.occurrences - a.occurrences;
    return a.page - b.page;
  });
  return hits.slice(0, limit);
}
