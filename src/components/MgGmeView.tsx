"use client";

import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  GitCompare,
  Info,
  ListTree,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  filterMgSections,
  type MgGmeHistoryData,
  type MgGmeSearchHit,
  type MgGmeSection,
} from "@/lib/mgGmeHistory";

type InnerTab = "diffs" | "toc" | "search" | "sources";

interface PageViewerState {
  docId: string;
  year: string;
  volume: number;
  shortTitle: string;
  pageCount: number;
  page: number;
  text: string;
}

export function MgGmeView() {
  const [data, setData] = useState<MgGmeHistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [vol, setVol] = useState<1 | 2 | 3>(1);
  const [innerTab, setInnerTab] = useState<InnerTab>("diffs");
  const [expandedPage, setExpandedPage] = useState<number | null>(null);

  // TOC / CM-GN filter state
  const [tocQuery, setTocQuery] = useState("");
  const [cmFilter, setCmFilter] = useState("");
  const [tocYear, setTocYear] = useState<"2026" | "2025">("2026");

  // Search state
  const [searchQ, setSearchQ] = useState("");
  const [searchVol, setSearchVol] = useState<"all" | "1" | "2" | "3">("all");
  const [searchYear, setSearchYear] = useState<"2026" | "2025" | "all">("2026");
  const [searchHits, setSearchHits] = useState<MgGmeSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Inline page reader modal/panel
  const [viewer, setViewer] = useState<PageViewerState | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/mg-gme-history")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<MgGmeHistoryData>;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
      })
      .catch(() => {
        if (active) setError("Impossible de charger le référentiel des manuels GME.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced full-text search
  useEffect(() => {
    if (innerTab !== "search") return;
    const trimmed = searchQ.trim();
    if (trimmed.length < 2) {
      setSearchHits([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const sp = new URLSearchParams({
          search: trimmed,
          vol: searchVol,
          year: searchYear,
          limit: "50",
        });
        const res = await fetch(`/api/mg-gme-history?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = await res.json();
        setSearchHits(json.hits || []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [innerTab, searchQ, searchVol, searchYear]);

  const openPage = async (docId: string, page: number) => {
    setViewerLoading(true);
    try {
      const res = await fetch(
        `/api/mg-gme-history?doc=${encodeURIComponent(docId)}&page=${encodeURIComponent(String(page))}`,
      );
      if (!res.ok) return;
      const json = (await res.json()) as PageViewerState;
      setViewer(json);
    } finally {
      setViewerLoading(false);
    }
  };

  const activeDiff = data?.diffs[`vol${vol}`] ?? null;
  const activeTocDoc = useMemo(
    () => data?.documents.find((d) => d.volume === vol && d.year === tocYear) ?? null,
    [data, vol, tocYear],
  );

  const cmOptions = useMemo(() => {
    if (!activeTocDoc || vol !== 2) return [];
    return activeTocDoc.sections
      .filter((s) => s.kind === "cm")
      .map((s) => ({ code: s.code, title: s.title }));
  }, [activeTocDoc, vol]);

  const filteredSections = useMemo(() => {
    if (!activeTocDoc) return [];
    return filterMgSections(activeTocDoc.sections, {
      cm: vol === 2 ? cmFilter : "",
      query: tocQuery,
    });
  }, [activeTocDoc, vol, cmFilter, tocQuery]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
        Chargement des manuels GME…
      </div>
    );
  }

  if (error || !data || !activeDiff) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
        {error || "Données des manuels GME indisponibles."}
      </div>
    );
  }

  const totalPagesAll = data.documents.reduce((acc, d) => acc + d.pageCount, 0);

  return (
    <div className="space-y-4">
      {/* Header + volume selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <BookOpen className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Manuel des Groupes Médicoéconomiques (MG-GME SMR)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Éditions provisoires 2025 et 2026 des 3 volumes ({totalPagesAll.toLocaleString("fr-FR")} pages extraites en compagnon <code className="font-mono">.txt</code> / <code className="font-mono">.json</code>).
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            data/input/MG-GME
          </span>
        </div>

        {/* 3 volume selector cards */}
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {([1, 2, 3] as const).map((v) => {
            const vd = data.diffs[`vol${v}`];
            if (!vd) return null;
            const selected = v === vol;
            return (
              <button
                key={v}
                type="button"
                onClick={() => {
                  setVol(v);
                  setExpandedPage(null);
                  setCmFilter("");
                  setTocQuery("");
                  setViewer(null);
                }}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  selected
                    ? "border-teal-500 bg-teal-50/60 dark:border-teal-500/80 dark:bg-teal-950/35"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Volume {v}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      vd.changedPagesTotal > 0
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300"
                        : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300"
                    }`}
                  >
                    {vd.changedPagesTotal > 0
                      ? `${vd.changedPagesTotal} p. modifiées`
                      : "Identique"}
                  </span>
                </div>
                <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {vd.title.replace(/^Vol\.\s*\d+\s*—\s*/, "")} · {vd.toPages} p.
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px] text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
          <span>{data.coverageNote}</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-6 lg:divide-x dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Pages (2025 → 2026)</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activeDiff.fromPages} → {activeDiff.toPages}
          </p>
          <p className="text-[11px] text-slate-400">Volume {vol}</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Pages modifiées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {activeDiff.changedPagesTotal}
          </p>
          <p className="text-[11px] text-slate-400">Hors en-têtes / année</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Lignes ajoutées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            +{activeDiff.addedLinesTotal.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">Diff 2025 → 2026</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Lignes retirées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            −{activeDiff.removedLinesTotal.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">Diff 2025 → 2026</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Volume extrait</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activeDiff.toWords.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">mots (2026)</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Sections indexées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activeTocDoc?.sectionCount ?? 0}
          </p>
          <p className="text-[11px] text-slate-400">{vol === 2 ? "CM & fiches GN" : vol === 3 ? "Annexes 1–7" : "Chapitres & annexes"}</p>
        </div>
      </div>

      {/* Inner navigation */}
      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(
          [
            ["diffs", `Évolutions 2025→2026 (${activeDiff.changedPagesTotal})`, GitCompare],
            ["toc", vol === 2 ? `Index CM & GN (${activeTocDoc?.sectionCount ?? 0})` : `Sommaire (${activeTocDoc?.sectionCount ?? 0})`, ListTree],
            ["search", "Recherche plein texte", Search],
            ["sources", `Sources & compagnons (${data.documents.length})`, Database],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setInnerTab(key);
              setViewer(null);
            }}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              innerTab === key
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Inline Page Reader when active */}
      {(viewer || viewerLoading) && (
        <div className="overflow-hidden rounded-2xl border border-teal-200 bg-white dark:border-teal-800/70 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-teal-50/60 px-4 py-2.5 dark:border-slate-800 dark:bg-teal-950/30">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setViewer(null)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Fermer
              </button>
              {viewer && (
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  MG-GME {viewer.year} · {viewer.shortTitle} — Page {viewer.page} / {viewer.pageCount}
                </span>
              )}
            </div>
            {viewer && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={viewer.page <= 1 || viewerLoading}
                  onClick={() => void openPage(viewer.docId, viewer.page - 1)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ChevronLeft className="h-3 w-3" />
                  Préc.
                </button>
                <button
                  type="button"
                  disabled={viewer.page >= viewer.pageCount || viewerLoading}
                  onClick={() => void openPage(viewer.docId, viewer.page + 1)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Suiv.
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
          {viewerLoading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              Chargement de la page…
            </div>
          ) : viewer ? (
            <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap p-4 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
              {viewer.text || "(Page sans texte extractible)"}
            </pre>
          ) : null}
        </div>
      )}

      {/* TAB 1: DIFFS */}
      {innerTab === "diffs" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {activeDiff.items.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                Aucune modification de fond détectée sur le Volume {vol} entre 2025 et 2026
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Les en-têtes/pieds de page, numéros d&apos;année et variations de crénage PDF ont été neutralisés. Vous pouvez parcourir les {activeTocDoc?.sectionCount ?? 0} sections dans l&apos;onglet {vol === 2 ? "Index CM & GN" : "Sommaire"}.
              </p>
            </div>
          ) : (
            <div>
              {activeDiff.truncatedDetails && (
                <div className="border-b border-amber-200 bg-amber-50/70 px-4 py-2 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                  Affichage des {activeDiff.items.length} premières pages modifiées sur {activeDiff.changedPagesTotal} (tables volumineuses — utilisez la recherche plein texte pour cibler un code ou acte précis).
                </div>
              )}
              {activeDiff.items.map((it) => {
                const open = expandedPage === it.page;
                return (
                  <div
                    key={it.page}
                    className="border-b border-slate-100 last:border-b-0 dark:border-slate-800"
                  >
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setExpandedPage((p) => (p === it.page ? null : it.page))}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 items-start gap-2.5">
                        {open ? (
                          <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                        )}
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              p.{it.page}
                            </span>
                            {it.cm && (
                              <span className="rounded bg-teal-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                                {it.cm}
                              </span>
                            )}
                            <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                              {it.status === "added" ? "Ajout" : it.status === "removed" ? "Retrait" : "Modifié"}
                            </span>
                          </div>
                          <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {it.sectionTitle}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                        {it.addedLines > 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400">+{it.addedLines}</span>
                        )}
                        {it.removedLines > 0 && (
                          <span className="text-rose-700 dark:text-rose-400">−{it.removedLines}</span>
                        )}
                      </div>
                    </button>

                    {open && (
                      <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                        <div className="mb-2 flex justify-end">
                          <button
                            type="button"
                            onClick={() => void openPage(activeDiff.toDocId, it.page)}
                            className="text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                          >
                            Lire la page {it.page} complète (2026) →
                          </button>
                        </div>
                        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white font-mono text-[11px] dark:border-slate-800 dark:bg-slate-900">
                          {it.lines.map((ln, li) => (
                            <div
                              key={li}
                              className={`px-3 py-1 whitespace-pre-wrap break-words ${
                                ln.type === "add"
                                  ? "bg-emerald-50/70 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200"
                                  : "bg-rose-50/70 text-rose-900 dark:bg-rose-950/35 dark:text-rose-200"
                              }`}
                            >
                              {ln.type === "add" ? "+" : "−"} {ln.text}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: TOC / CM-GN */}
      {innerTab === "toc" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={tocQuery}
                onChange={(e) => setTocQuery(e.target.value)}
                placeholder={vol === 2 ? "Filtrer CM, GN, pathologie (ex: 0103, AVC, amputation)…" : "Filtrer chapitres ou annexes…"}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {tocQuery && (
                <button
                  type="button"
                  onClick={() => setTocQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            {vol === 2 && cmOptions.length > 0 && (
              <select
                value={cmFilter}
                onChange={(e) => setCmFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="">Toutes les CM ({cmOptions.length})</option>
                {cmOptions.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.title.slice(0, 55)}
                  </option>
                ))}
              </select>
            )}
            <select
              value={tocYear}
              onChange={(e) => setTocYear(e.target.value as "2026" | "2025")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="2026">Édition 2026</option>
              <option value="2025">Édition 2025</option>
            </select>
          </div>

          <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {filteredSections.length === 0 ? (
              <p className="p-5 text-center text-xs text-slate-500">
                Aucune section ne correspond au filtre.
              </p>
            ) : (
              filteredSections.map((s: MgGmeSection, idx: number) => (
                <button
                  key={`${s.kind}-${s.code}-${s.page}-${idx}`}
                  type="button"
                  onClick={() => activeTocDoc && void openPage(activeTocDoc.id, s.page)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                        s.kind === "cm"
                          ? "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300"
                          : s.kind === "annexe"
                            ? "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {s.kind === "gn" ? "GN" : s.kind === "cm" ? "CM" : s.kind === "annexe" ? "Annexe" : "Chap."}
                    </span>
                    <span
                      className={`truncate text-xs ${
                        s.kind === "cm"
                          ? "font-bold text-slate-900 dark:text-slate-100"
                          : "font-medium text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {s.title}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] tabular-nums text-teal-700 dark:text-teal-400">
                    p.{s.page}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: FULL-TEXT SEARCH */}
      {innerTab === "search" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Rechercher dans les 3 volumes MG-GME (ex: CSAR, Z51.85, GN 0103, pondération, score AVQ)…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {searchQ && (
                <button
                  type="button"
                  onClick={() => setSearchQ("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={searchVol}
              onChange={(e) => setSearchVol(e.target.value as "all" | "1" | "2" | "3")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous volumes (1–3)</option>
              <option value="1">Volume 1 (Principes)</option>
              <option value="2">Volume 2 (CM &amp; GN)</option>
              <option value="3">Volume 3 (Annexes)</option>
            </select>
            <select
              value={searchYear}
              onChange={(e) => setSearchYear(e.target.value as "2026" | "2025" | "all")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="2026">2026 (dernière)</option>
              <option value="2025">2025</option>
              <option value="all">2025 &amp; 2026</option>
            </select>
          </div>

          {searching ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              Recherche dans les manuels MG-GME…
            </div>
          ) : searchQ.trim().length < 2 ? (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
              Saisissez au moins 2 caractères pour rechercher dans près d&apos;1,8 million de mots (Volumes 1, 2 et 3).
            </p>
          ) : searchHits.length === 0 ? (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
              Aucun résultat pour « {searchQ.trim()} ».
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {searchHits.length} page(s) correspondante(s){searchHits.length === 50 ? " (limité à 50)" : ""}
              </p>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {searchHits.map((h, i) => (
                  <button
                    key={`${h.docId}-${h.page}-${i}`}
                    type="button"
                    onClick={() => void openPage(h.docId, h.page)}
                    className="block w-full px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                          {h.year} · Vol. {h.volume}
                        </span>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {h.shortTitle}
                        </span>
                      </div>
                      <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                        p.{h.page} · {h.occurrences} occ.
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {h.snippet}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SOURCES */}
      {innerTab === "sources" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Volumes sources &amp; versions compagnon ouvertes (data/input/MG-GME)
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Chaque PDF est accompagné d&apos;un <code className="font-mono">.txt</code> UTF-8 paginé et d&apos;un <code className="font-mono">.json</code> structuré. Les volumes 2026 sont copiés dans <code className="font-mono">latest/</code>.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Année</th>
                  <th className="px-4 py-2.5">Vol.</th>
                  <th className="px-4 py-2.5">Fichier archivé</th>
                  <th className="px-4 py-2.5 text-right">Pages</th>
                  <th className="px-4 py-2.5 text-right">Mots</th>
                  <th className="px-4 py-2.5">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.documents.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {d.year}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-slate-700 dark:text-slate-300">
                      Vol. {d.volume}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {d.shortTitle}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">
                        {d.sourceFile}
                      </p>
                      <p className="text-[10px] text-slate-400">
                        origine : {d.originalName}
                        {d.latestStem ? ` · latest/${d.latestStem}.*` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {d.pageCount}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {d.wordCount.toLocaleString("fr-FR")}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                        TXT &amp; JSON OK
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
