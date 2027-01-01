export type NoticeChamp =
  | "interchamps"
  | "mco"
  | "had"
  | "smr"
  | "psy"
  | "nomenclatures"
  | "transmission"
  | "codegeo";

export type NoticeDiffStatus = "added" | "modified" | "removed";

export interface NoticeDocument {
  id: string;
  title: string;
  reference: string;
  date: string;
  campaignYear: string;
  docType: "annuelle" | "complementaire" | "codegeo";
  format: "pdf" | "docx";
  sourcePath: string;
  companionTxt: string;
  companionJson: string;
  sizeKb: number;
  sha256: string;
  pages: number;
  wordCount: number;
  textExtractionStatus: "ok" | "partial";
  champs: NoticeChamp[];
  sectionCount: number;
  tocCount: number;
}

export interface NoticeLatestEntry {
  role: string;
  latestFile: string;
  companionTxt: string;
  companionJson: string;
  sourceArchive: string;
}

export interface NoticeTocEntry {
  champ: NoticeChamp;
  annexe: string;
  title: string;
  page: number;
  lineCount: number;
}

export interface NoticeDiffLine {
  kind: "added" | "removed";
  text: string;
}

export interface NoticeDiffItem {
  champ: NoticeChamp;
  status: NoticeDiffStatus;
  title: string;
  titleOld?: string;
  pageOld: number | null;
  pageNew: number | null;
  summary: string;
  excerptOld: string | null;
  excerptNew: string | null;
  changes: NoticeDiffLine[];
}

export interface NoticeHighlight {
  category: string;
  champs: NoticeChamp[];
  title: string;
  detail: string;
}

export interface NoticeTransitionStats {
  total: number;
  added: number;
  modified: number;
  removed: number;
  pagesOld: number;
  pagesNew: number;
  wordsOld: number;
  wordsNew: number;
  byChamp: Partial<Record<NoticeChamp, number>>;
}

export interface NoticeTransition {
  id: string;
  kind: "campaign" | "revision";
  title: string;
  subtitle: string;
  fromDocId: string;
  toDocId: string;
  fromLabel: string;
  toLabel: string;
  note: string | null;
  stats: NoticeTransitionStats;
  highlights: NoticeHighlight[];
  diffs: NoticeDiffItem[];
}

export interface NoticeSearchPage {
  page: number;
  text: string;
}

export interface NoticeSearchDoc {
  docId: string;
  reference: string;
  year: string;
  docType: "annuelle" | "complementaire" | "codegeo";
  title: string;
  pages: NoticeSearchPage[];
}

export interface NoticesHistoryData {
  generatedAt: string;
  directory: string;
  documents: NoticeDocument[];
  latest: NoticeLatestEntry[];
  tocByDoc: Record<string, NoticeTocEntry[]>;
  transitions: NoticeTransition[];
  searchIndex: NoticeSearchDoc[];
}

export interface NoticesHistoryOverview {
  generatedAt: string;
  directory: string;
  documents: NoticeDocument[];
  latest: NoticeLatestEntry[];
  tocByDoc: Record<string, NoticeTocEntry[]>;
  transitions: NoticeTransition[];
}

export interface NoticeSearchHit {
  docId: string;
  reference: string;
  year: string;
  docType: "annuelle" | "complementaire" | "codegeo";
  docTitle: string;
  page: number;
  snippet: string;
  matchCount: number;
}

export const NOTICE_CHAMP_LABELS: Record<NoticeChamp, string> = {
  interchamps: "Interchamps",
  mco: "MCO",
  had: "HAD",
  smr: "SMR",
  psy: "Psychiatrie",
  nomenclatures: "Nomenclatures",
  transmission: "Transmission",
  codegeo: "Codegéo",
};

export const NOTICE_CHAMP_ORDER: NoticeChamp[] = [
  "interchamps",
  "mco",
  "had",
  "smr",
  "psy",
  "nomenclatures",
];

function stripAccents(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function toNoticesOverview(data: NoticesHistoryData): NoticesHistoryOverview {
  return {
    generatedAt: data.generatedAt,
    directory: data.directory,
    documents: data.documents,
    latest: data.latest,
    tocByDoc: data.tocByDoc,
    transitions: data.transitions,
  };
}

export function filterNoticeDiffs(
  diffs: NoticeDiffItem[],
  opts: {
    champ?: NoticeChamp | "all";
    status?: NoticeDiffStatus | "all";
    query?: string;
  },
): NoticeDiffItem[] {
  const champ = opts.champ ?? "all";
  const status = opts.status ?? "all";
  const q = stripAccents((opts.query ?? "").trim());

  return diffs.filter((item) => {
    if (champ !== "all" && item.champ !== champ) return false;
    if (status !== "all" && item.status !== status) return false;
    if (!q) return true;

    const hay = stripAccents(
      [
        item.title,
        item.titleOld ?? "",
        item.summary,
        item.excerptOld ?? "",
        item.excerptNew ?? "",
        NOTICE_CHAMP_LABELS[item.champ] ?? item.champ,
        ...item.changes.slice(0, 12).map((c) => c.text),
      ].join(" "),
    );
    return hay.includes(q);
  });
}

export function searchNoticesPages(
  index: NoticeSearchDoc[],
  query: string,
  opts?: { docId?: string; limit?: number },
): { total: number; hits: NoticeSearchHit[] } {
  const trimmed = query.trim();
  if (trimmed.length < 2) return { total: 0, hits: [] };

  const needle = stripAccents(trimmed);
  const limit = Math.min(Math.max(opts?.limit ?? 40, 1), 100);
  const hits: NoticeSearchHit[] = [];

  for (const doc of index) {
    if (opts?.docId && opts.docId !== "all" && doc.docId !== opts.docId) continue;

    for (const p of doc.pages) {
      const normalized = stripAccents(p.text);
      const firstPos = normalized.indexOf(needle);
      if (firstPos < 0) continue;

      let matchCount = 0;
      let cursor = firstPos;
      while (cursor >= 0 && matchCount < 99) {
        matchCount += 1;
        cursor = normalized.indexOf(needle, cursor + needle.length);
      }

      const flat = p.text.replace(/\s+/g, " ").trim();
      // Approximate original offset using normalized length fallback
      const ratio = flat.length / Math.max(normalized.length, 1);
      const approx = Math.max(0, Math.floor(firstPos * ratio));
      const start = Math.max(0, approx - 90);
      const end = Math.min(flat.length, approx + trimmed.length + 170);
      const prefix = start > 0 ? "…" : "";
      const suffix = end < flat.length ? "…" : "";

      hits.push({
        docId: doc.docId,
        reference: doc.reference,
        year: doc.year,
        docType: doc.docType,
        docTitle: doc.title,
        page: p.page,
        snippet: `${prefix}${flat.slice(start, end)}${suffix}`,
        matchCount,
      });
    }
  }

  hits.sort((a, b) => {
    if (a.year !== b.year) return b.year.localeCompare(a.year);
    if (b.matchCount !== a.matchCount) return b.matchCount - a.matchCount;
    return a.page - b.page;
  });

  return {
    total: hits.length,
    hits: hits.slice(0, limit),
  };
}
