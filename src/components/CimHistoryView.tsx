"use client";

import {
  ArrowRight,
  ChevronDown,
  FileDiff,
  History,
  Info,
  MinusCircle,
  PencilLine,
  PlusCircle,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  collectTransitionChapters,
  countTotalChanges,
  filterHistoryTransition,
  formatUsageLabel,
  RUBRIC_KIND_LABELS,
  type HistoryChangeFilter,
} from "@/lib/cimHistory";
import type { CimHistoryData, CimHistoryTransition } from "@/lib/types";

interface Props {
  history: CimHistoryData;
  onSelectCode: (normCode: string) => void;
}

export function CimHistoryView({ history, onSelectCode }: Props) {
  const transitions = history.transitions;
  const [selectedId, setSelectedId] = useState<string>(transitions[0]?.id ?? "");
  const [changeFilter, setChangeFilter] = useState<HistoryChangeFilter>("all");
  const [chapterFilter, setChapterFilter] = useState<string>("");
  const [query, setQuery] = useState<string>("");
  const [showNotes, setShowNotes] = useState<boolean>(true);
  const [expandedRubrics, setExpandedRubrics] = useState<Set<string>>(() => new Set());

  const active: CimHistoryTransition | undefined =
    transitions.find((t) => t.id === selectedId) ?? transitions[0];

  const availableChapters = useMemo(
    () => (active ? collectTransitionChapters(active) : []),
    [active],
  );

  const filtered = useMemo(() => {
    if (!active) {
      return {
        added: [],
        removed: [],
        labelChanged: [],
        usageChanged: [],
        rubricChanged: [],
        totalVisible: 0,
      };
    }
    return filterHistoryTransition(active, {
      query,
      changeType: changeFilter,
      chapter: chapterFilter,
    });
  }, [active, query, changeFilter, chapterFilter]);

  const handleSelectTransition = (id: string) => {
    setSelectedId(id);
    setChangeFilter("all");
    setChapterFilter("");
    setQuery("");
  };

  const toggleRubric = (norm: string) => {
    setExpandedRubrics((prev) => {
      const next = new Set(prev);
      if (next.has(norm)) next.delete(norm);
      else next.add(norm);
      return next;
    });
  };

  if (!active) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Aucun historique de versions CIM-10 disponible.
      </div>
    );
  }

  const totalInTransition = countTotalChanges(active.summary);

  const metricTiles: {
    key: HistoryChangeFilter;
    label: string;
    count: number;
    tone: string;
    activeTone: string;
  }[] = [
    {
      key: "added",
      label: "Ajouts",
      count: active.summary.added,
      tone: "text-emerald-700 dark:text-emerald-300",
      activeTone:
        "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-300 dark:border-emerald-700 dark:bg-emerald-950/50 dark:ring-emerald-800",
    },
    {
      key: "removed",
      label: "Suppressions",
      count: active.summary.removed,
      tone: "text-rose-700 dark:text-rose-300",
      activeTone:
        "border-rose-400 bg-rose-50 ring-1 ring-rose-300 dark:border-rose-700 dark:bg-rose-950/50 dark:ring-rose-800",
    },
    {
      key: "label",
      label: "Libellés modifiés",
      count: active.summary.labelChanged,
      tone: "text-amber-700 dark:text-amber-300",
      activeTone:
        "border-amber-400 bg-amber-50 ring-1 ring-amber-300 dark:border-amber-700 dark:bg-amber-950/50 dark:ring-amber-800",
    },
    {
      key: "usage",
      label: "Usages † / *",
      count: active.summary.usageChanged,
      tone: "text-indigo-700 dark:text-indigo-300",
      activeTone:
        "border-indigo-400 bg-indigo-50 ring-1 ring-indigo-300 dark:border-indigo-700 dark:bg-indigo-950/50 dark:ring-indigo-800",
    },
    {
      key: "rubric",
      label: "Rubriques",
      count: active.summary.rubricChanged,
      tone: "text-sky-700 dark:text-sky-300",
      activeTone:
        "border-sky-400 bg-sky-50 ring-1 ring-sky-300 dark:border-sky-700 dark:bg-sky-950/50 dark:ring-sky-800",
    },
  ];

  return (
    <div className="space-y-4">
      {/* En-tête + sélecteur de transition annuelle */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Historique des évolutions CIM-10 FR
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Comparaison des référentiels archivés dans{" "}
                <span className="font-mono">data/input/CIM-10/</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {transitions.map((tr) => {
              const total = countTotalChanges(tr.summary);
              const isSelected = tr.id === active.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => handleSelectTransition(tr.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  <span>{tr.fromYear}</span>
                  <ArrowRight className="h-3 w-3 opacity-60" />
                  <span>{tr.toYear}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      total === 0
                        ? "bg-slate-200/80 text-slate-500 dark:bg-slate-700 dark:text-slate-400"
                        : isSelected
                          ? "bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300"
                          : "bg-white/70 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300"
                    }`}
                  >
                    {total === 0 ? "0" : total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tuiles de synthèse cliquables (filtrent le type de changement) */}
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {metricTiles.map((m) => {
            const isActive = changeFilter === m.key;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setChangeFilter(isActive ? "all" : m.key)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  isActive
                    ? m.activeTone
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700 dark:hover:bg-slate-800/80"
                }`}
              >
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {m.label}
                </div>
                <div className={`mt-0.5 text-lg font-bold tabular-nums ${m.tone}`}>
                  {m.count.toLocaleString("fr-FR")}
                </div>
              </button>
            );
          })}
        </div>

        {/* Source & méthodologie */}
        <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/40">
          <div className="flex flex-wrap items-start justify-between gap-3 sm:flex-nowrap">
            <div className="flex min-w-0 flex-1 items-start gap-2 text-[11px] text-slate-600 dark:text-slate-300">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
              <div className="space-y-0.5">
                <p>
                  <strong className="text-slate-800 dark:text-slate-100">
                    {active.sourceComparison}
                  </strong>
                </p>
                <p className="text-slate-500 dark:text-slate-400">{active.methodNote}</p>
              </div>
            </div>
            {active.officialNotes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowNotes((v) => !v)}
                aria-expanded={showNotes}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                Notes ATIH
                <ChevronDown
                  className={`h-3 w-3 transition-transform ${showNotes ? "rotate-180" : ""}`}
                />
              </button>
            )}
          </div>
          {showNotes && active.officialNotes.length > 0 && (
            <div className="mt-2.5 space-y-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
              {active.officialNotes.map((n) => (
                <div key={n.title} className="text-[11px]">
                  <p className="font-semibold text-slate-800 dark:text-slate-200">{n.title}</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-600 dark:text-slate-300">
                    {n.items.map((item) => (
                      <li key={item}>{item}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Barre de recherche / filtres */}
      {totalInTransition > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="relative min-w-[220px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer les modifications (code, libellé, note)…"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
            />
            {query && (
              <button
                type="button"
                aria-label="Effacer le filtre"
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={chapterFilter}
            onChange={(e) => setChapterFilter(e.target.value)}
            aria-label="Filtrer par chapitre"
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">Tous chapitres</option>
            {availableChapters.map((ch) => (
              <option key={ch} value={ch}>
                Chapitre {ch}
              </option>
            ))}
          </select>

          {(changeFilter !== "all" || chapterFilter || query) && (
            <button
              type="button"
              onClick={() => {
                setChangeFilter("all");
                setChapterFilter("");
                setQuery("");
              }}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              Réinitialiser
            </button>
          )}

          <span className="ml-auto text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {filtered.totalVisible} / {totalInTransition} affichée
            {filtered.totalVisible > 1 ? "s" : ""}
          </span>
        </div>
      )}

      {/* État vide : aucune différence détectée */}
      {totalInTransition === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300">
            <FileDiff className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Aucune différence entre {active.fromYear} et {active.toYear}
          </h3>
          <p className="mx-auto mt-1 max-w-xl text-xs text-slate-500 dark:text-slate-400">
            L’analyse comparative complète des éditions {active.fromYear} et {active.toYear} ne
            relève aucun ajout, aucune suppression ni aucune modification de libellé.
          </p>
        </div>
      ) : filtered.totalVisible === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Aucune modification ne correspond aux filtres sélectionnés.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Ajouts */}
          {filtered.added.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-emerald-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50/70 px-4 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <PlusCircle className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Codes ajoutés en {active.toYear} ({filtered.added.length})
                </h3>
                {active.id === "2026-2027" && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-200">
                    <Sparkles className="h-3 w-3" />
                    CMD 29
                  </span>
                )}
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.added.map((row) => (
                  <div
                    key={row.norm}
                    className="flex flex-wrap items-start justify-between gap-2 border-l-4 border-l-emerald-500 px-4 py-3 transition hover:bg-emerald-50/30 dark:hover:bg-emerald-950/15"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCode(row.norm)}
                          className="font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                        >
                          + {row.code}
                        </button>
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                          {row.label}
                        </span>
                        {row.usage && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            {formatUsageLabel(row.usage)}
                          </span>
                        )}
                      </div>
                      {row.note && (
                        <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                          {row.note}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-1 font-mono text-[10px]">
                      {row.chapter && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Ch. {row.chapter}
                        </span>
                      )}
                      {row.ssr && (
                        <span className="rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                          SMR {row.ssr}
                        </span>
                      )}
                      {row.mco && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          M{row.mco}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Suppressions */}
          {filtered.removed.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-sm dark:border-rose-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-rose-100 bg-rose-50/70 px-4 py-2.5 dark:border-rose-900/60 dark:bg-rose-950/30">
                <MinusCircle className="h-4 w-4 text-rose-700 dark:text-rose-300" />
                <h3 className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                  Codes supprimés ({filtered.removed.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.removed.map((row) => (
                  <div
                    key={row.norm}
                    className="flex flex-wrap items-center justify-between gap-2 border-l-4 border-l-rose-500 px-4 py-2.5"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-rose-700 line-through dark:text-rose-300">
                        − {row.code}
                      </span>
                      <span className="text-xs text-slate-600 line-through dark:text-slate-400">
                        {row.label}
                      </span>
                    </div>
                    {row.chapter && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        Ch. {row.chapter}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Libellés modifiés (façon diff) */}
          {filtered.labelChanged.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-sm dark:border-amber-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-amber-100 bg-amber-50/70 px-4 py-2.5 dark:border-amber-900/60 dark:bg-amber-950/30">
                <PencilLine className="h-4 w-4 text-amber-700 dark:text-amber-300" />
                <h3 className="text-xs font-semibold text-amber-900 dark:text-amber-200">
                  Libellés modifiés ({filtered.labelChanged.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.labelChanged.map((row) => (
                  <div key={row.norm} className="space-y-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCode(row.norm)}
                        className="font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                      >
                        {row.code}
                      </button>
                      {row.chapter && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Ch. {row.chapter}
                        </span>
                      )}
                    </div>
                    <div className="overflow-hidden rounded-lg border border-slate-200/80 font-sans text-xs dark:border-slate-800">
                      <div className="flex items-start gap-2 bg-rose-50/80 px-2.5 py-1.5 text-rose-900 dark:bg-rose-950/30 dark:text-rose-200">
                        <span className="w-11 shrink-0 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          − {active.fromYear}
                        </span>
                        <span className="line-through decoration-rose-400/70">{row.before}</span>
                      </div>
                      <div className="flex items-start gap-2 border-t border-slate-200/60 bg-emerald-50/80 px-2.5 py-1.5 text-emerald-900 dark:border-slate-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <span className="w-11 shrink-0 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          + {active.toYear}
                        </span>
                        <span>{row.after}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Usages †/* modifiés */}
          {filtered.usageChanged.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm dark:border-indigo-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-indigo-100 bg-indigo-50/70 px-4 py-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <FileDiff className="h-4 w-4 text-indigo-700 dark:text-indigo-300" />
                <h3 className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Usages dague (†) / astérisque (*) modifiés ({filtered.usageChanged.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.usageChanged.map((row) => (
                  <div
                    key={row.norm}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCode(row.norm)}
                        className="font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                      >
                        {row.code}
                      </button>
                      <span className="text-xs text-slate-700 dark:text-slate-200">
                        {row.label}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5 font-mono text-[10px]">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                        {formatUsageLabel(row.before)}
                      </span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-bold text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-200">
                        {formatUsageLabel(row.after)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Rubriques modifiées (inclusions, exclusions, notes...) */}
          {filtered.rubricChanged.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm dark:border-sky-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-sky-100 bg-sky-50/70 px-4 py-2.5 dark:border-sky-900/60 dark:bg-sky-950/30">
                <FileDiff className="h-4 w-4 text-sky-700 dark:text-sky-300" />
                <h3 className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                  Rubriques modifiées — inclusions, exclusions, notes ({filtered.rubricChanged.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.rubricChanged.map((row) => {
                  const isOpen = expandedRubrics.has(row.norm);
                  return (
                    <div key={row.norm} className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-1 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => toggleRubric(row.norm)}
                            aria-expanded={isOpen}
                            className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                            aria-label={
                              isOpen
                                ? `Replier le détail des rubriques pour ${row.code}`
                                : `Afficher le détail des rubriques pour ${row.code}`
                            }
                          >
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${isOpen ? "rotate-180" : "-rotate-90"}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectCode(row.norm)}
                            className="shrink-0 font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                          >
                            {row.code}
                          </button>
                          <span className="truncate text-xs text-slate-700 dark:text-slate-200">
                            {row.label}
                          </span>
                        </div>
                        <div className="flex shrink-0 flex-wrap items-center gap-1">
                          {row.changes.map((c) => (
                            <span
                              key={c.kind}
                              className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                            >
                              {RUBRIC_KIND_LABELS[c.kind] ?? c.kind}
                            </span>
                          ))}
                          {row.chapter && (
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              Ch. {row.chapter}
                            </span>
                          )}
                        </div>
                      </div>

                      {isOpen && (
                        <div className="mt-2 space-y-2 pl-7">
                          {row.changes.map((c) => (
                            <div
                              key={c.kind}
                              className="overflow-hidden rounded-lg border border-slate-200/80 text-[11px] dark:border-slate-800"
                            >
                              <div className="bg-slate-50 px-2.5 py-1 font-semibold text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                                {RUBRIC_KIND_LABELS[c.kind] ?? c.kind}
                              </div>
                              {c.removed.map((txt, idx) => (
                                <div
                                  key={`r-${idx}`}
                                  className="flex items-start gap-2 border-t border-slate-100 bg-rose-50/70 px-2.5 py-1 text-rose-900 dark:border-slate-800 dark:bg-rose-950/25 dark:text-rose-200"
                                >
                                  <span className="font-mono font-bold text-rose-600 dark:text-rose-400">
                                    −
                                  </span>
                                  <span>{txt}</span>
                                </div>
                              ))}
                              {c.added.map((txt, idx) => (
                                <div
                                  key={`a-${idx}`}
                                  className="flex items-start gap-2 border-t border-slate-100 bg-emerald-50/70 px-2.5 py-1 text-emerald-900 dark:border-slate-800 dark:bg-emerald-950/25 dark:text-emerald-200"
                                >
                                  <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                                    +
                                  </span>
                                  <span>{txt}</span>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Inventaire compact des versions archivées */}
      {history.versions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Versions archivées :
            </span>
            {history.versions.map((v) => (
              <div key={v.year} className="inline-flex items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {v.year}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{v.format}</span>
                <span className="font-mono text-[10px] text-slate-400">
                  ({v.count.toLocaleString("fr-FR")})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
