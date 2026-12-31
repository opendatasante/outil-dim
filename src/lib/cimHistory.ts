import { normCode, normSearch } from "./normalize";
import type { CimHistoryTransition } from "./types";

export type HistoryChangeFilter = "all" | "added" | "removed" | "label" | "usage" | "rubric";

export function countTotalChanges(summary: CimHistoryTransition["summary"]): number {
  return (
    summary.added +
    summary.removed +
    summary.labelChanged +
    summary.usageChanged +
    summary.rubricChanged
  );
}

export function formatUsageLabel(usage: string): string {
  if (usage === "dagger") return "† dague";
  if (usage === "aster") return "* astérisque";
  return "aucun";
}

export const RUBRIC_KIND_LABELS: Record<string, string> = {
  inclusion: "Inclusion",
  exclusion: "Exclusion",
  "coding-hint": "Conseil de codage",
  definition: "Définition",
  note: "Note",
  text: "Texte",
  introduction: "Introduction",
  footnote: "Note de bas de page",
};

export function collectTransitionChapters(transition: CimHistoryTransition): string[] {
  const set = new Set<string>();
  for (const r of transition.added) if (r.chapter) set.add(r.chapter);
  for (const r of transition.removed) if (r.chapter) set.add(r.chapter);
  for (const r of transition.labelChanged) if (r.chapter) set.add(r.chapter);
  for (const r of transition.usageChanged) if (r.chapter) set.add(r.chapter);
  for (const r of transition.rubricChanged) if (r.chapter) set.add(r.chapter);
  const roman = [
    "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X",
    "XI", "XII", "XIII", "XIV", "XV", "XVI", "XVII", "XVIII", "XIX", "XX", "XXI", "XXII",
  ];
  return Array.from(set).sort((a, b) => {
    const ia = roman.indexOf(a);
    const ib = roman.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    return a.localeCompare(b);
  });
}

export interface FilteredTransitionResult {
  added: CimHistoryTransition["added"];
  removed: CimHistoryTransition["removed"];
  labelChanged: CimHistoryTransition["labelChanged"];
  usageChanged: CimHistoryTransition["usageChanged"];
  rubricChanged: CimHistoryTransition["rubricChanged"];
  totalVisible: number;
}

export function filterHistoryTransition(
  transition: CimHistoryTransition,
  opts: {
    query: string;
    changeType: HistoryChangeFilter;
    chapter: string;
  },
): FilteredTransitionResult {
  const qNorm = normSearch(opts.query.trim());
  const qCode = normCode(opts.query);
  const matchChapter = (ch: string) => !opts.chapter || ch === opts.chapter;
  const matchText = (code: string, norm: string, ...texts: (string | undefined)[]) => {
    if (!qNorm) return true;
    if (qCode.length >= 2 && (norm.includes(qCode) || normCode(code).includes(qCode))) {
      return true;
    }
    return texts.some((t) => (t ? normSearch(t).includes(qNorm) : false));
  };

  const added =
    opts.changeType === "all" || opts.changeType === "added"
      ? transition.added.filter(
          (r) => matchChapter(r.chapter) && matchText(r.code, r.norm, r.label, r.note),
        )
      : [];

  const removed =
    opts.changeType === "all" || opts.changeType === "removed"
      ? transition.removed.filter(
          (r) => matchChapter(r.chapter) && matchText(r.code, r.norm, r.label),
        )
      : [];

  const labelChanged =
    opts.changeType === "all" || opts.changeType === "label"
      ? transition.labelChanged.filter(
          (r) => matchChapter(r.chapter) && matchText(r.code, r.norm, r.before, r.after),
        )
      : [];

  const usageChanged =
    opts.changeType === "all" || opts.changeType === "usage"
      ? transition.usageChanged.filter(
          (r) => matchChapter(r.chapter) && matchText(r.code, r.norm, r.label, r.before, r.after),
        )
      : [];

  const rubricChanged =
    opts.changeType === "all" || opts.changeType === "rubric"
      ? transition.rubricChanged.filter(
          (r) =>
            matchChapter(r.chapter) &&
            matchText(
              r.code,
              r.norm,
              r.label,
              ...r.changes.flatMap((c) => [...c.added, ...c.removed]),
            ),
        )
      : [];

  return {
    added,
    removed,
    labelChanged,
    usageChanged,
    rubricChanged,
    totalVisible:
      added.length +
      removed.length +
      labelChanged.length +
      usageChanged.length +
      rubricChanged.length,
  };
}
