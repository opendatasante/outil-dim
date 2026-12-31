import { normSearch } from "./normalize";
import type { CsarHistoryTransition } from "./pmsiExtras";

export type CsarHistoryChangeFilter =
  | "all"
  | "label"
  | "intervenant"
  | "mod"
  | "related"
  | "validity"
  | "transcodage";

export function countCsarTotalChanges(summary: CsarHistoryTransition["summary"]): number {
  return (
    summary.added +
    summary.removed +
    summary.labelChanged +
    summary.intervenantChanged +
    summary.modChanged +
    summary.relatedChanged +
    summary.validityOrExclusion +
    summary.transcodageModAdded
  );
}

export function collectCsarTransitionChapters(tr: CsarHistoryTransition): string[] {
  const chapters = new Set<string>();
  for (const r of tr.added) if (r.chapter) chapters.add(r.chapter);
  for (const r of tr.removed) if (r.chapter) chapters.add(r.chapter);
  for (const r of tr.labelChanged) if (r.chapter) chapters.add(r.chapter);
  for (const r of tr.intervenantChanged) if (r.chapter) chapters.add(r.chapter);
  for (const r of tr.modChanged) if (r.chapter) chapters.add(r.chapter);
  for (const r of tr.relatedChanged) if (r.chapter) chapters.add(r.chapter);
  for (const r of tr.validityOrExclusion) if (r.chapter) chapters.add(r.chapter);
  return Array.from(chapters).sort();
}

export function filterCsarTransition(
  tr: CsarHistoryTransition,
  opts: {
    query?: string;
    changeType?: CsarHistoryChangeFilter;
    chapter?: string;
  },
) {
  const qNorm = normSearch(opts.query || "");
  const tokens = qNorm ? qNorm.split(/\s+/).filter(Boolean) : [];
  const ct = opts.changeType ?? "all";
  const ch = (opts.chapter || "").trim();

  const matches = (chapter: string, hay: string): boolean => {
    if (ch && chapter !== ch) return false;
    if (!tokens.length) return true;
    const nh = normSearch(hay);
    return tokens.every((t) => nh.includes(t));
  };

  const added =
    ct === "all"
      ? tr.added.filter((r) => matches(r.chapter, `${r.code} ${r.label}`))
      : [];
  const removed =
    ct === "all"
      ? tr.removed.filter((r) => matches(r.chapter, `${r.code} ${r.label}`))
      : [];
  const labelChanged =
    ct === "all" || ct === "label"
      ? tr.labelChanged.filter((r) => matches(r.chapter, `${r.code} ${r.before} ${r.after}`))
      : [];
  const intervenantChanged =
    ct === "all" || ct === "intervenant"
      ? tr.intervenantChanged.filter((r) =>
          matches(
            r.chapter,
            `${r.code} ${r.label} ${r.added.map((x) => `${x.code} ${x.label}`).join(" ")} ${r.removed.map((x) => `${x.code} ${x.label}`).join(" ")}`,
          ),
        )
      : [];
  const modChanged =
    ct === "all" || ct === "mod"
      ? tr.modChanged.filter((r) =>
          matches(r.chapter, `${r.code} ${r.label} ${r.added.join(" ")} ${r.removed.join(" ")}`),
        )
      : [];
  const relatedChanged =
    ct === "all" || ct === "related"
      ? tr.relatedChanged.filter((r) =>
          matches(r.chapter, `${r.code} ${r.label} ${r.added.join(" ")} ${r.removed.join(" ")}`),
        )
      : [];
  const validityOrExclusion =
    ct === "all" || ct === "validity"
      ? tr.validityOrExclusion.filter((r) =>
          matches(r.chapter, `${r.code} ${r.label} ${r.before || ""} ${r.after}`),
        )
      : [];
  const transcodageModAdded =
    ct === "all" || ct === "transcodage"
      ? tr.transcodageModAdded.filter((r) =>
          matches(r.chapter, `${r.code} ${r.label} ${r.detail}`),
        )
      : [];

  return {
    added,
    removed,
    labelChanged,
    intervenantChanged,
    modChanged,
    relatedChanged,
    validityOrExclusion,
    transcodageModAdded,
    totalVisible:
      added.length +
      removed.length +
      labelChanged.length +
      intervenantChanged.length +
      modChanged.length +
      relatedChanged.length +
      validityOrExclusion.length +
      transcodageModAdded.length,
  };
}
