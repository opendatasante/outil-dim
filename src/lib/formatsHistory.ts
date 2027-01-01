export type FormatChamp = "mco" | "had" | "smr" | "psy";
export type FormatFamily = "standard" | "anonymes" | "visual";
export type FormatDiffStatus = "added" | "modified" | "removed" | "unchanged";

export const FORMAT_CHAMP_ORDER: FormatChamp[] = ["mco", "had", "smr", "psy"];

export const FORMAT_CHAMP_LABELS: Record<FormatChamp, string> = {
  mco: "MCO",
  had: "HAD",
  smr: "SMR",
  psy: "Psychiatrie",
};

export const FORMAT_FAMILY_LABELS: Record<FormatFamily, string> = {
  standard: "Recueil standard",
  anonymes: "Anonymes (DRUIDES)",
  visual: "Visual (e-PMSI)",
};

export interface FormatSheetSummary {
  name: string;
  key: string;
  formatCode: string;
  recordLength: string;
  applicability: string;
  fieldCount: number;
}

export interface FormatDocumentSummary {
  id: string;
  year: string;
  family: FormatFamily;
  familyLabel: string;
  champ: FormatChamp;
  champLabel: string;
  title: string;
  originalName: string;
  sourceFile: string;
  jsonFile: string;
  txtFile: string;
  sheetCount: number;
  fieldCount: number;
  sizeBytes: number;
  sha256: string;
  latestStem: string;
  sheets: FormatSheetSummary[];
}

export interface FormatFieldAttrChange {
  attr: string;
  label: string;
  before: string;
  after: string;
}

export interface FormatFieldDiff {
  status: "added" | "modified" | "removed";
  posOnly?: boolean;
  label: string;
  posBefore?: string;
  posAfter?: string;
  sizeBefore?: string;
  sizeAfter?: string;
  dataType?: string;
  mandatory?: string;
  modalities?: string;
  notes?: string;
  changes: FormatFieldAttrChange[];
}

export interface FormatSheetDiff {
  key: string;
  nameBefore: string;
  nameAfter: string;
  formatBefore: string;
  formatAfter: string;
  lengthBefore: string;
  lengthAfter: string;
  status: FormatDiffStatus;
  isTextSheet: boolean;
  fieldsAdded: number;
  fieldsModified: number;
  fieldsRemoved: number;
  fieldDiffs: FormatFieldDiff[];
}

export interface FormatChampComparison {
  champ: FormatChamp;
  champLabel: string;
  fromYear: string;
  toYear: string;
  fromDocId: string;
  toDocId: string;
  fromSheetCount: number;
  toSheetCount: number;
  sheetsAdded: number;
  sheetsModified: number;
  sheetsRemoved: number;
  sheetsUnchanged: number;
  fieldsAdded: number;
  fieldsModified: number;
  fieldsRemoved: number;
  formatShifts: string[];
  sheets: FormatSheetDiff[];
}

export interface FormatsHistoryData {
  generatedAt: string;
  sourceDir: string;
  coverageNote: string;
  documents: FormatDocumentSummary[];
  comparisons: Record<FormatChamp, FormatChampComparison>;
}

export interface FormatFieldSpec {
  label: string;
  size: string;
  start: string;
  end: string;
  dataType: string;
  precision: string;
  mandatory: string;
  alignment: string;
  modalities: string;
  notes: string;
}

export interface FormatSheetDetail extends FormatSheetSummary {
  isIntro: boolean;
  sector: string;
  delimited: boolean;
  meta: string[];
  fields: FormatFieldSpec[];
  rawLines: string[];
}

export interface FormatDocumentCompanion {
  id: string;
  year: string;
  family: FormatFamily;
  champ: FormatChamp;
  title: string;
  sourceFile: string;
  sheetCount: number;
  fieldCount: number;
  sheets: FormatSheetDetail[];
}

export interface FormatSearchHit {
  docId: string;
  year: string;
  family: FormatFamily;
  familyLabel: string;
  champ: FormatChamp;
  champLabel: string;
  sheetName: string;
  sheetKey: string;
  formatCode: string;
  label: string;
  start: string;
  end: string;
  size: string;
  dataType: string;
  mandatory: string;
  modalities: string;
  notes: string;
}

export function foldFormatText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

export function filterFormatSheetDiffs(
  sheets: FormatSheetDiff[],
  opts: { status?: "all" | FormatDiffStatus | "changed"; query?: string; hidePosOnly?: boolean },
): FormatSheetDiff[] {
  const status = opts.status ?? "changed";
  const q = foldFormatText(opts.query ?? "");

  return sheets.filter((sh) => {
    if (status === "changed") {
      if (sh.status === "unchanged") return false;
    } else if (status !== "all" && sh.status !== status) {
      return false;
    }

    if (opts.hidePosOnly && sh.status === "modified") {
      const hasSubstantive =
        sh.fieldsAdded > 0 ||
        sh.fieldsRemoved > 0 ||
        sh.fieldDiffs.some((d) => !d.posOnly);
      if (!hasSubstantive) return false;
    }

    if (!q) return true;
    const sheetHay = foldFormatText(
      `${sh.nameBefore} ${sh.nameAfter} ${sh.formatBefore} ${sh.formatAfter}`,
    );
    if (sheetHay.includes(q)) return true;

    return sh.fieldDiffs.some((fd) =>
      foldFormatText(
        `${fd.label} ${fd.modalities ?? ""} ${fd.notes ?? ""} ${fd.changes
          .map((c) => `${c.label} ${c.before} ${c.after}`)
          .join(" ")}`,
      ).includes(q),
    );
  });
}

export function searchFormatFields(
  docs: FormatDocumentCompanion[],
  query: string,
  opts: {
    champ?: "all" | FormatChamp;
    family?: "all" | FormatFamily;
    year?: "all" | string;
    limit?: number;
  } = {},
): FormatSearchHit[] {
  const q = foldFormatText(query);
  if (q.length < 2) return [];

  const champ = opts.champ ?? "all";
  const family = opts.family ?? "all";
  const year = opts.year ?? "all";
  const limit = opts.limit ?? 80;

  const hits: FormatSearchHit[] = [];

  for (const doc of docs) {
    if (champ !== "all" && doc.champ !== champ) continue;
    if (family !== "all" && doc.family !== family) continue;
    if (year !== "all" && doc.year !== year) continue;

    for (const sh of doc.sheets) {
      const sheetFold = foldFormatText(`${sh.name} ${sh.formatCode}`);
      for (const f of sh.fields) {
        const hay = foldFormatText(
          `${f.label} ${f.modalities} ${f.notes} ${f.precision} ${sheetFold}`,
        );
        if (!hay.includes(q)) continue;

        hits.push({
          docId: doc.id,
          year: doc.year,
          family: doc.family,
          familyLabel: FORMAT_FAMILY_LABELS[doc.family],
          champ: doc.champ,
          champLabel: FORMAT_CHAMP_LABELS[doc.champ],
          sheetName: sh.name,
          sheetKey: sh.key,
          formatCode: sh.formatCode,
          label: f.label,
          start: f.start,
          end: f.end,
          size: f.size,
          dataType: f.dataType,
          mandatory: f.mandatory,
          modalities: f.modalities,
          notes: f.notes,
        });
        if (hits.length >= limit) return hits;
      }
    }
  }
  return hits;
}
