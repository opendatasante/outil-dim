export interface CimSearchRow {
  code: string;
  displayCode: string;
  long: string;
  short: string;
  mco: string;
  ssr: string;
  psy: string;
  cm: string;
  cma: boolean;
  secIntent: boolean;
  chapterCode: string;
  usage: "" | "dagger" | "aster";
  hasNotes: boolean;
}

export interface RubricEntry {
  t: string;
  r?: string[];
}

export interface CimDetail {
  code: string;
  displayCode: string;
  short: string;
  long: string;
  mco: string;
  ssr: string;
  psy: string;
  cm?: string;
  profSmr?: string;
  prof2Smr?: string;
  secIntent?: boolean;
  cma?: boolean;
  cmaExclKey?: string;
  listesGn?: string[];
  chapter?: { code: string; label: string };
  block?: { code: string; label: string };
  clamlParent?: string;
  usage?: "dagger" | "aster";
  fr?: boolean;
  rubrics?: Record<string, RubricEntry[]>;
  children?: { code: string; displayCode: string; short: string; ssr: string; cma: boolean }[];
  subdivisions?: {
    range: string;
    pos: number;
    q4: string | null;
    selectedKey: string | null;
    entries: { key: string; label: string; isSelected: boolean }[];
  }[];
}

export interface ChapterNode {
  code: string;
  label: string;
  blocks: {
    code: string;
    label: string;
    categories: {
      code: string;
      norm: string;
      label: string;
    }[];
  }[];
}

export interface CimStats {
  totalCodes: number;
  chapters: number;
  blocks: number;
  exactClamlHits: number;
  inheritedClamlHits: number;
  cmaCount: number;
  cmaExclusionKeys: number;
  cmaUniqueLists: number;
  secIntentCount: number;
  cmDistribution: Record<string, number>;
  versions?: {
    libcimYear: string;
    clamlYear: string;
    pmsiPdfYear: string;
  };
}

export interface CimHistoryVersion {
  year: string;
  label: string;
  format: string;
  count: number;
}

export interface CimHistoryAdded {
  norm: string;
  code: string;
  label: string;
  chapter: string;
  chapterLabel?: string;
  usage?: string;
  fr?: boolean;
  mco?: string;
  ssr?: string;
  psy?: string;
  note?: string;
}

export interface CimHistoryRemoved {
  norm: string;
  code: string;
  label: string;
  chapter: string;
  chapterLabel?: string;
}

export interface CimHistoryLabelChange {
  norm: string;
  code: string;
  chapter: string;
  before: string;
  after: string;
}

export interface CimHistoryUsageChange {
  norm: string;
  code: string;
  label: string;
  chapter: string;
  before: string;
  after: string;
}

export interface CimHistoryRubricDiff {
  kind: string;
  added: string[];
  removed: string[];
}

export interface CimHistoryRubricChange {
  norm: string;
  code: string;
  label: string;
  chapter: string;
  changes: CimHistoryRubricDiff[];
}

export interface CimHistoryTransition {
  id: string;
  fromYear: string;
  toYear: string;
  title: string;
  sourceComparison: string;
  methodNote: string;
  oldCount: number;
  newCount: number;
  summary: {
    added: number;
    removed: number;
    labelChanged: number;
    usageChanged: number;
    rubricChanged: number;
  };
  officialNotes: { title: string; items: string[] }[];
  added: CimHistoryAdded[];
  removed: CimHistoryRemoved[];
  labelChanged: CimHistoryLabelChange[];
  usageChanged: CimHistoryUsageChange[];
  rubricChanged: CimHistoryRubricChange[];
}

export interface CimHistoryData {
  generatedAt: string;
  versions: CimHistoryVersion[];
  transitions: CimHistoryTransition[];
}

export interface CmaCheckItem {
  code: string;
  displayCode: string;
  label: string;
  role?: "MMP" | "DAS";
  status: "CMA_ACTIVE" | "CMA_EXCLUE" | "NON_CMA" | "CODE_INCONNU";
  excludedBy: { code: string; displayCode: string; role: string }[];
  excludedOutsideGn?: { code: string; displayCode: string; role: string }[];
  exclusionListSize?: number;
}

export interface CmaCcamCheckItem {
  input: string;
  code: string;
  code7: string;
  label: string;
  isCma: boolean;
}
