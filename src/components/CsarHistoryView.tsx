"use client";

import {
  ArrowRight,
  Ban,
  ChevronDown,
  FileDiff,
  History,
  Info,
  Link2,
  PencilLine,
  Search,
  SlidersHorizontal,
  Users,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  collectCsarTransitionChapters,
  countCsarTotalChanges,
  filterCsarTransition,
  type CsarHistoryChangeFilter,
} from "@/lib/csarHistory";
import type { CsarHistoryData, CsarHistoryTransition } from "@/lib/pmsiExtras";

interface Props {
  history: CsarHistoryData;
  onSelectCode: (code: string) => void;
}

const VALIDITY_PREVIEW_LIMIT = 40;

export function CsarHistoryView({ history, onSelectCode }: Props) {
  const transitions = history.transitions;
  const [selectedId, setSelectedId] = useState<string>(transitions[0]?.id ?? "");
  const [changeFilter, setChangeFilter] = useState<CsarHistoryChangeFilter>("all");
  const [chapterFilter, setChapterFilter] = useState<string>("");
  const [query, setQuery] = useState<string>("");
  const [showNotes, setShowNotes] = useState<boolean>(true);
  const [showAllValidity, setShowAllValidity] = useState<boolean>(false);

  const active: CsarHistoryTransition | undefined =
    transitions.find((t) => t.id === selectedId) ?? transitions[0];

  const availableChapters = useMemo(
    () => (active ? collectCsarTransitionChapters(active) : []),
    [active],
  );

  const filtered = useMemo(() => {
    if (!active) {
      return {
        added: [],
        removed: [],
        labelChanged: [],
        intervenantChanged: [],
        modChanged: [],
        relatedChanged: [],
        validityOrExclusion: [],
        transcodageModAdded: [],
        totalVisible: 0,
      };
    }
    return filterCsarTransition(active, {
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
    setShowAllValidity(false);
  };

  if (!active) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Aucun historique de versions CSAR / CSARR disponible.
      </div>
    );
  }

  const totalInTransition = countCsarTotalChanges(active.summary);
  const isCsarr = active.family === "csarr";

  const metricTiles: {
    key: CsarHistoryChangeFilter;
    label: string;
    count: number;
    tone: string;
    activeTone: string;
  }[] = isCsarr
    ? [
        {
          key: "label",
          label: "Libellés modifiés",
          count: active.summary.labelChanged,
          tone: "text-amber-700 dark:text-amber-300",
          activeTone:
            "border-amber-400 bg-amber-50 ring-1 ring-amber-300 dark:border-amber-700 dark:bg-amber-950/50 dark:ring-amber-800",
        },
        {
          key: "validity",
          label: "Fins de validité",
          count: active.summary.validityOrExclusion,
          tone: "text-rose-700 dark:text-rose-300",
          activeTone:
            "border-rose-400 bg-rose-50 ring-1 ring-rose-300 dark:border-rose-700 dark:bg-rose-950/50 dark:ring-rose-800",
        },
      ]
    : [
        {
          key: "label",
          label: "Libellés modifiés",
          count: active.summary.labelChanged,
          tone: "text-amber-700 dark:text-amber-300",
          activeTone:
            "border-amber-400 bg-amber-50 ring-1 ring-amber-300 dark:border-amber-700 dark:bg-amber-950/50 dark:ring-amber-800",
        },
        {
          key: "intervenant",
          label: "Intervenants",
          count: active.summary.intervenantChanged,
          tone: "text-indigo-700 dark:text-indigo-300",
          activeTone:
            "border-indigo-400 bg-indigo-50 ring-1 ring-indigo-300 dark:border-indigo-700 dark:bg-indigo-950/50 dark:ring-indigo-800",
        },
        {
          key: "mod",
          label: "Modulateurs",
          count: active.summary.modChanged,
          tone: "text-sky-700 dark:text-sky-300",
          activeTone:
            "border-sky-400 bg-sky-50 ring-1 ring-sky-300 dark:border-sky-700 dark:bg-sky-950/50 dark:ring-sky-800",
        },
        {
          key: "validity",
          label: "Exclusions",
          count: active.summary.validityOrExclusion,
          tone: "text-rose-700 dark:text-rose-300",
          activeTone:
            "border-rose-400 bg-rose-50 ring-1 ring-rose-300 dark:border-rose-700 dark:bg-rose-950/50 dark:ring-rose-800",
        },
        {
          key: "transcodage",
          label: "Table modulateurs",
          count: active.summary.transcodageModAdded + active.summary.relatedChanged,
          tone: "text-emerald-700 dark:text-emerald-300",
          activeTone:
            "border-emerald-400 bg-emerald-50 ring-1 ring-emerald-300 dark:border-emerald-700 dark:bg-emerald-950/50 dark:ring-emerald-800",
        },
      ];

  const validityRows = showAllValidity
    ? filtered.validityOrExclusion
    : filtered.validityOrExclusion.slice(0, VALIDITY_PREVIEW_LIMIT);
  const hiddenValidityCount = filtered.validityOrExclusion.length - validityRows.length;

  return (
    <div className="space-y-4">
      {/* En-tête + sélecteur de transition */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300">
              <History className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Historique des évolutions CSAR & CSARR
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Comparaison des référentiels archivés dans{" "}
                <span className="font-mono">data/input/CSARR-CSAR/</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            {transitions.map((tr) => {
              const total = countCsarTotalChanges(tr.summary);
              const isSelected = tr.id === active.id;
              return (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => handleSelectTransition(tr.id)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    isSelected
                      ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  <span>{tr.fromLabel}</span>
                  <ArrowRight className="h-3 w-3 opacity-60" />
                  <span>{tr.toLabel.replace(/^CSARR?\s+/, "")}</span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                      total === 0
                        ? "bg-slate-200/80 text-slate-500 dark:bg-slate-700 dark:text-slate-400"
                        : isSelected
                          ? "bg-teal-50 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300"
                          : "bg-white/70 text-slate-600 dark:bg-slate-900/60 dark:text-slate-300"
                    }`}
                  >
                    {total}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Tuiles de synthèse cliquables */}
        <div
          className={`mt-4 grid grid-cols-2 gap-2 ${
            isCsarr ? "sm:grid-cols-2 max-w-md" : "sm:grid-cols-3 lg:grid-cols-5"
          }`}
        >
          {metricTiles.map((m) => {
            const isActive =
              changeFilter === m.key ||
              (m.key === "transcodage" && changeFilter === "related");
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
              placeholder="Filtrer les modifications (code, libellé, intervenant, modulateur)…"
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

          {availableChapters.length > 0 && (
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
          )}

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

      {/* État vide */}
      {totalInTransition === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-600 dark:bg-teal-950/60 dark:text-teal-300">
            <FileDiff className="h-5 w-5" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Aucune différence entre {active.fromLabel} et {active.toLabel}
          </h3>
          <p className="mx-auto mt-1 max-w-xl text-xs text-slate-500 dark:text-slate-400">
            L’analyse comparative complète ne relève aucun ajout, aucune suppression ni aucune
            modification de libellé ou de validité.
          </p>
        </div>
      ) : filtered.totalVisible === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Aucune modification ne correspond aux filtres sélectionnés.
        </div>
      ) : (
        <div className="space-y-4">
          {/* Libellés modifiés */}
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
                  <div key={row.code} className="space-y-1 px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCode(row.code)}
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
                        <span className="w-16 shrink-0 font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          − Avant
                        </span>
                        <span className="line-through decoration-rose-400/70">{row.before}</span>
                      </div>
                      <div className="flex items-start gap-2 border-t border-slate-200/60 bg-emerald-50/80 px-2.5 py-1.5 text-emerald-900 dark:border-slate-800 dark:bg-emerald-950/30 dark:text-emerald-200">
                        <span className="w-16 shrink-0 font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          + Après
                        </span>
                        <span>{row.after}</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Intervenants modifiés */}
          {filtered.intervenantChanged.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-indigo-200 bg-white shadow-sm dark:border-indigo-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-indigo-100 bg-indigo-50/70 px-4 py-2.5 dark:border-indigo-900/60 dark:bg-indigo-950/30">
                <Users className="h-4 w-4 text-indigo-700 dark:text-indigo-300" />
                <h3 className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
                  Intervenants attendus modifiés ({filtered.intervenantChanged.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.intervenantChanged.map((row) => (
                  <div key={row.code} className="space-y-2 px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCode(row.code)}
                          className="font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                        >
                          {row.code}
                        </button>
                        <span className="text-xs font-medium text-slate-800 dark:text-slate-100">
                          {row.label}
                        </span>
                      </div>
                      {row.chapter && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Ch. {row.chapter}
                        </span>
                      )}
                    </div>
                    {row.added.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                          + {row.added.length} ajouté{row.added.length > 1 ? "s" : ""} :
                        </span>
                        {row.added.map((it) => (
                          <span
                            key={`add-${row.code}-${it.code}`}
                            className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
                          >
                            <strong className="font-mono">{it.code}</strong> {it.label}
                          </span>
                        ))}
                      </div>
                    )}
                    {row.removed.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-[10px] font-bold text-rose-700 dark:text-rose-300">
                          − {row.removed.length} retiré{row.removed.length > 1 ? "s" : ""} :
                        </span>
                        {row.removed.map((it) => (
                          <span
                            key={`rem-${row.code}-${it.code}`}
                            className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] text-rose-900 line-through dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200"
                          >
                            <strong className="font-mono">{it.code}</strong> {it.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Modulateurs & modalités modifiés */}
          {filtered.modChanged.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-sky-200 bg-white shadow-sm dark:border-sky-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-sky-100 bg-sky-50/70 px-4 py-2.5 dark:border-sky-900/60 dark:bg-sky-950/30">
                <SlidersHorizontal className="h-4 w-4 text-sky-700 dark:text-sky-300" />
                <h3 className="text-xs font-semibold text-sky-900 dark:text-sky-200">
                  Éligibilité modulateurs & modalités ({filtered.modChanged.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.modChanged.map((row) => (
                  <div
                    key={row.code}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCode(row.code)}
                        className="font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                      >
                        {row.code}
                      </button>
                      <span className="text-xs text-slate-700 dark:text-slate-200">
                        {row.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                      {row.removed.map((m) => (
                        <span
                          key={`rm-${row.code}-${m}`}
                          className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-bold text-rose-700 line-through dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
                        >
                          − {m}
                        </span>
                      ))}
                      {row.added.map((m) => (
                        <span
                          key={`ad-${row.code}-${m}`}
                          className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                        >
                          + {m}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Actes apparentés & Ajouts table transcodage_modulateurs */}
          {(filtered.relatedChanged.length > 0 || filtered.transcodageModAdded.length > 0) && (
            <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-white shadow-sm dark:border-emerald-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-emerald-100 bg-emerald-50/70 px-4 py-2.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
                <Link2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
                <h3 className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
                  Actes apparentés & table transcodage modulateurs (
                  {filtered.relatedChanged.length + filtered.transcodageModAdded.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.relatedChanged.map((row) => (
                  <div
                    key={`rel-${row.code}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCode(row.code)}
                        className="font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                      >
                        {row.code}
                      </button>
                      <span className="text-xs text-slate-700 dark:text-slate-200">
                        {row.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1 font-mono text-[10px]">
                      {row.added.map((rel) => (
                        <button
                          key={`rel-ad-${row.code}-${rel}`}
                          type="button"
                          onClick={() => onSelectCode(rel)}
                          className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200 dark:hover:bg-emerald-900/60"
                        >
                          + {rel}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {filtered.transcodageModAdded.map((row, idx) => (
                  <div
                    key={`tm-${row.code}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 border-l-4 border-l-emerald-500 px-4 py-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
                        + {row.code}
                      </span>
                      <span className="text-slate-800 dark:text-slate-100">
                        {row.label || "Absence de codage temps"}
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                      {row.detail}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Exclusions 2027 ou Fins de validité CSARR */}
          {filtered.validityOrExclusion.length > 0 && (
            <section className="overflow-hidden rounded-2xl border border-rose-200 bg-white shadow-sm dark:border-rose-900/70 dark:bg-slate-900">
              <div className="flex items-center gap-2 border-b border-rose-100 bg-rose-50/70 px-4 py-2.5 dark:border-rose-900/60 dark:bg-rose-950/30">
                <Ban className="h-4 w-4 text-rose-700 dark:text-rose-300" />
                <h3 className="text-xs font-semibold text-rose-900 dark:text-rose-200">
                  {isCsarr
                    ? `Actes CSARR avec fin de validité renseignée (${filtered.validityOrExclusion.length})`
                    : `Règles d’exclusion / non-cumul formalisées (${filtered.validityOrExclusion.length})`}
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {validityRows.map((row) => (
                  <div
                    key={`val-${row.code}`}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5"
                  >
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSelectCode(row.code)}
                        className="shrink-0 font-mono text-xs font-bold text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                      >
                        {row.code}
                      </button>
                      <span className="text-xs text-slate-700 dark:text-slate-200">
                        {row.label}
                      </span>
                    </div>
                    {row.kind === "exclusion" ? (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-[10px] font-medium text-rose-700 dark:text-rose-300">
                          Exclut :
                        </span>
                        {row.after
                          .split(",")
                          .map((c) => c.trim())
                          .filter(Boolean)
                          .map((ex) => (
                            <button
                              key={`${row.code}-ex-${ex}`}
                              type="button"
                              onClick={() => onSelectCode(ex)}
                              className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300 dark:hover:bg-rose-900/60"
                            >
                              {ex}
                            </button>
                          ))}
                      </div>
                    ) : (
                      <span className="shrink-0 rounded bg-rose-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                        {row.after}
                      </span>
                    )}
                  </div>
                ))}
              </div>
              {hiddenValidityCount > 0 && (
                <div className="border-t border-rose-100 bg-rose-50/40 px-4 py-2.5 text-center dark:border-rose-900/60 dark:bg-rose-950/20">
                  <button
                    type="button"
                    onClick={() => setShowAllValidity(true)}
                    className="rounded-lg border border-rose-200 bg-white px-3 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950/40"
                  >
                    Afficher les {hiddenValidityCount} autres actes
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {/* Inventaire compact des versions archivées */}
      {history.versions.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white px-4 py-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-slate-600 dark:text-slate-300">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              Versions archivées :
            </span>
            {history.versions.map((v) => (
              <div key={v.id} className="inline-flex items-center gap-1.5">
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {v.label}
                </span>
                <span className="text-slate-500 dark:text-slate-400">{v.format}</span>
                <span className="font-mono text-[10px] text-slate-400">({v.count})</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
