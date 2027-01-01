"use client";

import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  FileText,
  FolderArchive,
  GitCompare,
  Info,
  ListTree,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  NOTICE_CHAMP_LABELS,
  NOTICE_CHAMP_ORDER,
  filterNoticeDiffs,
  type NoticeChamp,
  type NoticeDiffStatus,
  type NoticeSearchHit,
  type NoticesHistoryOverview,
} from "@/lib/noticesHistory";

type SectionTab = "diff" | "toc" | "search" | "sources";

const CHAMP_BADGE_STYLE: Record<NoticeChamp, string> = {
  interchamps:
    "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  mco: "bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200",
  had: "bg-indigo-50 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200",
  smr: "bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200",
  psy: "bg-purple-50 text-purple-800 dark:bg-purple-950/60 dark:text-purple-200",
  nomenclatures:
    "bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200",
  transmission:
    "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200",
  codegeo:
    "bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200",
};

const STATUS_META: Record<
  NoticeDiffStatus,
  { label: string; badge: string }
> = {
  added: {
    label: "Ajouté",
    badge:
      "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  modified: {
    label: "Modifié",
    badge:
      "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  removed: {
    label: "Retiré",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  },
};

function HighlightedSnippet({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const q = query.trim();
  if (q.length < 2) return <>{text}</>;
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const nText = norm(text);
  const nQ = norm(q);
  const idx = nText.indexOf(nQ);
  if (idx < 0) return <>{text}</>;
  // Use simple slice aligned roughly by length ratio
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  return (
    <>
      {before}
      <mark className="rounded bg-teal-200/80 px-0.5 font-semibold text-teal-950 dark:bg-teal-800/80 dark:text-teal-100">
        {match}
      </mark>
      {after}
    </>
  );
}

export function NoticesHistoryView() {
  const [overview, setOverview] = useState<NoticesHistoryOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState("2025-2027");
  const [section, setSection] = useState<SectionTab>("diff");
  const [champFilter, setChampFilter] = useState<NoticeChamp | "all">("all");
  const [statusFilter, setStatusFilter] = useState<NoticeDiffStatus | "all">(
    "all",
  );
  const [diffQuery, setDiffQuery] = useState("");
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null);

  // Recherche plein texte
  const [searchQuery, setSearchQuery] = useState("");
  const [searchDoc, setSearchDoc] = useState("all");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchHits, setSearchHits] = useState<NoticeSearchHit[]>([]);
  const [searchTotal, setSearchTotal] = useState(0);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/notices-history")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<NoticesHistoryOverview>;
      })
      .then((data) => {
        if (!active) return;
        setOverview(data);
        setSelectedId(data.transitions[0]?.id ?? "2025-2027");
      })
      .catch(() => {
        if (!active) return;
        setError("Impossible de charger l'historique des notices techniques.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (section !== "search") return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      abortRef.current?.abort();
      setSearchHits([]);
      setSearchTotal(0);
      setSearchError(null);
      setSearching(false);
      return;
    }

    const timer = setTimeout(async () => {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setSearching(true);
      setSearchError(null);
      try {
        const sp = new URLSearchParams({ search: q, doc: searchDoc, limit: "50" });
        const res = await fetch(`/api/notices-history?${sp.toString()}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) {
          setSearchError(`Erreur lors de la recherche (${res.status}).`);
          return;
        }
        const data = (await res.json()) as {
          total: number;
          hits: NoticeSearchHit[];
        };
        setSearchHits(data.hits);
        setSearchTotal(data.total);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setSearchError("Erreur réseau lors de la recherche.");
      } finally {
        if (!ctrl.signal.aborted) setSearching(false);
      }
    }, 200);

    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [section, searchQuery, searchDoc]);

  const activeTransition = useMemo(
    () =>
      overview?.transitions.find((t) => t.id === selectedId) ??
      overview?.transitions[0],
    [overview, selectedId],
  );

  const filteredDiffs = useMemo(() => {
    if (!activeTransition) return [];
    return filterNoticeDiffs(activeTransition.diffs, {
      champ: champFilter,
      status: statusFilter,
      query: diffQuery,
    });
  }, [activeTransition, champFilter, statusFilter, diffQuery]);

  const fromToc = useMemo(() => {
    if (!overview || !activeTransition) return [];
    const list = overview.tocByDoc[activeTransition.fromDocId] ?? [];
    return champFilter === "all"
      ? list
      : list.filter((i) => i.champ === champFilter);
  }, [overview, activeTransition, champFilter]);

  const toToc = useMemo(() => {
    if (!overview || !activeTransition) return [];
    const list = overview.tocByDoc[activeTransition.toDocId] ?? [];
    return champFilter === "all"
      ? list
      : list.filter((i) => i.champ === champFilter);
  }, [overview, activeTransition, champFilter]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-12 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600 dark:text-teal-400" />
        Chargement des notices techniques PMSI…
      </div>
    );
  }

  if (error || !overview || !activeTransition) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
        {error ?? "Aucune donnée disponible."}
      </div>
    );
  }

  const st = activeTransition.stats;

  return (
    <div className="space-y-4">
      {/* En-tête + sélecteur de transition */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <FileText className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Notices techniques PMSI &amp; historique
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Comparatif des versions 2025 (ATIH-506-6-2024 v0→v1→v2) et 2027 (ATIH-274-8-2026), notice complémentaire de transmission et note codes géographiques.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
            <span className="font-mono">{overview.directory}</span>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {overview.transitions.map((tr) => {
            const active = tr.id === activeTransition.id;
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => {
                  setSelectedId(tr.id);
                  setExpandedIdx(null);
                }}
                className={`rounded-xl border px-3.5 py-2 text-left transition ${
                  active
                    ? "border-teal-500 bg-teal-50/70 text-teal-950 shadow-xs dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-100"
                    : "border-slate-200 bg-slate-50/70 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-300 dark:hover:bg-slate-800"
                }`}
              >
                <div className="flex items-center gap-2 text-xs font-bold">
                  <span>{tr.title}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      tr.kind === "campaign"
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                        : "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {tr.stats.total} diff
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {tr.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-700 dark:text-slate-300">
            Comparaison :
          </span>
          <span>{activeTransition.fromLabel}</span>
          <ArrowRight className="h-3 w-3" />
          <span>{activeTransition.toLabel}</span>
        </div>

        {activeTransition.note && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
            <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700 dark:text-amber-400" />
            <span>{activeTransition.note}</span>
          </div>
        )}
      </div>

      {/* Bandeau KPI compact */}
      <div className="grid grid-cols-2 divide-x divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Sections ajoutées
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-300">
            +{st.added}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Sur {st.total} rubrique(s)
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Sections modifiées
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold text-amber-700 dark:text-amber-300">
            {st.modified}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Lignes révisées
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Sections retirées
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold text-rose-700 dark:text-rose-300">
            {st.removed}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Non reconduites
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Pages
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {st.pagesOld} → {st.pagesNew}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {st.pagesNew - st.pagesOld >= 0 ? "+" : ""}
            {st.pagesNew - st.pagesOld} page(s)
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Volume extrait
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {st.wordsNew.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            mots (vs {st.wordsOld.toLocaleString("fr-FR")})
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Documents archivés
          </p>
          <p className="mt-0.5 font-mono text-lg font-bold text-slate-900 dark:text-slate-100">
            {overview.documents.length}
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Extraction TXT/JSON OK
          </p>
        </div>
      </div>

      {/* Navigation interne */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ["diff", `Évolutions & diff (${st.total})`, GitCompare],
              ["toc", "Sommaires comparés", ListTree],
              ["search", "Recherche plein texte", Search],
              [
                "sources",
                `Sources & compagnons (${overview.documents.length})`,
                FolderArchive,
              ],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSection(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                section === key
                  ? "bg-teal-600 text-white shadow-xs dark:bg-teal-600"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* SECTION 1 : ÉVOLUTIONS & DIFF */}
      {section === "diff" && (
        <div className="space-y-4">
          {activeTransition.highlights.length > 0 && (
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {activeTransition.highlights.map((h, i) => (
                <div
                  key={i}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">
                      {h.category}
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {h.champs
                        .filter(
                          (c) =>
                            !(
                              h.champs.length === 1 &&
                              NOTICE_CHAMP_LABELS[c].toLowerCase() ===
                                h.category.toLowerCase()
                            ),
                        )
                        .map((c) => (
                          <span
                            key={c}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${CHAMP_BADGE_STYLE[c]}`}
                          >
                            {NOTICE_CHAMP_LABELS[c]}
                          </span>
                        ))}
                    </div>
                  </div>
                  <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {h.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {h.detail}
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Filtres + table diff */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setChampFilter("all");
                    setExpandedIdx(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                    champFilter === "all"
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  Tous ({st.total})
                </button>
                {NOTICE_CHAMP_ORDER.map((c) => {
                  const cnt = st.byChamp[c] ?? 0;
                  if (cnt === 0) return null;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setChampFilter(c);
                        setExpandedIdx(null);
                      }}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        champFilter === c
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                      }`}
                    >
                      {NOTICE_CHAMP_LABELS[c]} ({cnt})
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filtrer par statut de modification"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as NoticeDiffStatus | "all");
                    setExpandedIdx(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <option value="all">Tous statuts</option>
                  <option value="added">Ajoutées ({st.added})</option>
                  <option value="modified">Modifiées ({st.modified})</option>
                  <option value="removed">Retirées ({st.removed})</option>
                </select>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={diffQuery}
                    onChange={(e) => {
                      setDiffQuery(e.target.value);
                      setExpandedIdx(null);
                    }}
                    placeholder="Filtrer sections, termes…"
                    className="w-52 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                  />
                  {diffQuery && (
                    <button
                      type="button"
                      aria-label="Effacer le filtre"
                      onClick={() => setDiffQuery("")}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {filteredDiffs.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucune section ne correspond aux filtres sélectionnés.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredDiffs.map((item, idx) => {
                  const expanded = expandedIdx === idx;
                  const meta = STATUS_META[item.status];
                  return (
                    <div key={`${item.champ}-${item.title}-${idx}`}>
                      <button
                        type="button"
                        aria-expanded={expanded}
                        onClick={() =>
                          setExpandedIdx(expanded ? null : idx)
                        }
                        className="flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                      >
                        {expanded ? (
                          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${meta.badge}`}
                            >
                              {meta.label}
                            </span>
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${CHAMP_BADGE_STYLE[item.champ]}`}
                            >
                              {NOTICE_CHAMP_LABELS[item.champ]}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400">
                              {item.pageOld !== null && item.pageNew !== null
                                ? `p.${item.pageOld} → p.${item.pageNew}`
                                : item.pageNew !== null
                                  ? `p.${item.pageNew}`
                                  : item.pageOld !== null
                                    ? `p.${item.pageOld}`
                                    : ""}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {item.summary}
                          </p>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          {item.changes.length} ligne(s)
                        </span>
                      </button>

                      {expanded && (
                        <div className="border-t border-slate-100 bg-slate-50/70 px-6 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                          {item.changes.length === 0 ? (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              Aucun détail de ligne extrait.
                            </p>
                          ) : (
                            <div className="max-h-80 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 font-mono text-[11px] leading-relaxed dark:border-slate-800 dark:bg-slate-900">
                              {item.changes.map((c, ci) => (
                                <div
                                  key={ci}
                                  className={`rounded px-2 py-0.5 ${
                                    c.kind === "added"
                                      ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                                      : "bg-rose-50 text-rose-900 line-through decoration-rose-400/70 dark:bg-rose-950/50 dark:text-rose-200"
                                  }`}
                                >
                                  <span className="mr-2 select-none font-bold">
                                    {c.kind === "added" ? "+" : "−"}
                                  </span>
                                  {c.text}
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2 : SOMMAIRES COMPARÉS */}
      {section === "toc" && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setChampFilter("all")}
              className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                champFilter === "all"
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800"
              }`}
            >
              Tous les champs
            </button>
            {NOTICE_CHAMP_ORDER.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setChampFilter(c)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                  champFilter === c
                    ? "bg-teal-600 text-white"
                    : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800"
                }`}
              >
                {NOTICE_CHAMP_LABELS[c]}
              </button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            {[
              { label: activeTransition.fromLabel, items: fromToc },
              { label: activeTransition.toLabel, items: toToc },
            ].map((col, ci) => (
              <div
                key={ci}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {col.label}
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {col.items.length} section(s)
                  </span>
                </div>
                <div className="max-h-[560px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {col.items.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      Aucune section pour ce champ.
                    </div>
                  ) : (
                    col.items.map((it, i) => (
                      <div
                        key={`${it.title}-${i}`}
                        className="flex items-start justify-between gap-2 px-4 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <div className="min-w-0">
                          <span
                            className={`mr-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${CHAMP_BADGE_STYLE[it.champ]}`}
                          >
                            {NOTICE_CHAMP_LABELS[it.champ]}
                          </span>
                          <span className="text-slate-800 dark:text-slate-200">
                            {it.title}
                          </span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-slate-400">
                          p.{it.page}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION 3 : RECHERCHE PLEIN TEXTE */}
      {section === "search" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-100 p-4 dark:border-slate-800">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher dans toutes les notices (ex: CSAR, RIHN, SONOCLOUD, Handibloc, code postal)…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Effacer la recherche"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <select
              aria-label="Filtrer par document"
              value={searchDoc}
              onChange={(e) => setSearchDoc(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous les documents ({overview.documents.length})</option>
              {overview.documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.campaignYear} · {d.reference}
                </option>
              ))}
            </select>
            {searching && (
              <Loader2 className="h-4 w-4 animate-spin text-teal-600 dark:text-teal-400" />
            )}
          </div>

          {searchError && (
            <div className="bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:bg-rose-950/60 dark:text-rose-200">
              {searchError}
            </div>
          )}

          {searchQuery.trim().length < 2 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Saisissez au moins 2 caractères pour rechercher dans les textes complets des {overview.documents.length} documents compagnon.
            </div>
          ) : searchHits.length === 0 && !searching ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun passage trouvé pour « {searchQuery.trim()} ».
            </div>
          ) : (
            <div>
              <div className="border-b border-slate-100 px-4 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <strong className="text-slate-800 dark:text-slate-100">
                  {searchTotal}
                </strong>{" "}
                page(s) correspondante(s)
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {searchHits.map((hit, i) => (
                  <div
                    key={`${hit.docId}-${hit.page}-${i}`}
                    className="px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {hit.year}
                        </span>
                        <span className="text-xs font-semibold text-teal-700 dark:text-teal-300">
                          {hit.reference}
                        </span>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          {hit.docTitle}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        <span>p.{hit.page}</span>
                        <span>· {hit.matchCount} occ.</span>
                      </div>
                    </div>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                      <HighlightedSnippet
                        text={hit.snippet}
                        query={searchQuery}
                      />
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 4 : SOURCES & COMPAGNONS */}
      {section === "sources" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Documents sources &amp; versions compagnon ouvertes ({overview.directory})
            </h3>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Chaque PDF / DOCX est accompagné d&apos;un fichier{" "}
              <code className="font-mono text-[11px]">.txt</code> UTF-8 et d&apos;un{" "}
              <code className="font-mono text-[11px]">.json</code> structuré. Les dernières versions actives sont copiées dans{" "}
              <code className="font-mono text-[11px]">latest/</code>.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Année</th>
                  <th className="px-4 py-2.5">Document</th>
                  <th className="px-4 py-2.5">Référence</th>
                  <th className="px-4 py-2.5">Champs</th>
                  <th className="px-4 py-2.5 text-right">Pages</th>
                  <th className="px-4 py-2.5">Extraction texte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {overview.documents.map((d) => (
                  <tr
                    key={d.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {d.campaignYear}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {d.title}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {d.sourcePath}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-slate-700 dark:text-slate-300">
                      <p className="font-medium">{d.reference}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {d.date}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {d.champs.slice(0, 4).map((c) => (
                          <span
                            key={c}
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${CHAMP_BADGE_STYLE[c]}`}
                          >
                            {NOTICE_CHAMP_LABELS[c]}
                          </span>
                        ))}
                        {d.champs.length > 4 && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            +{d.champs.length - 4}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-300">
                      {d.pages}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                          d.textExtractionStatus === "ok"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                        }`}
                      >
                        OK ({d.wordCount.toLocaleString("fr-FR")} mots)
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
