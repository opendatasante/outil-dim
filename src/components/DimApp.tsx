"use client";

import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  BookOpen,
  Euro,
  FileText,
  FolderTree,
  GitBranch,
  History,
  Layers,
  Loader2,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { CcamCatalogView } from "./CcamCatalogView";
import { ChapterBrowser } from "./ChapterBrowser";
import { CimHistoryView } from "./CimHistoryView";
import { CmaChecker } from "./CmaChecker";
import { CodeDetailPanel } from "./CodeDetailPanel";
import { CsarFgTab } from "./CsarFgTab";
import { GhmTab } from "./GhmTab";
import { NoticesTab } from "./NoticesTab";
import { RhsDashboardTab } from "./RhsDashboardTab";
import { SmrGmeTab } from "./SmrGmeTab";
import { ThemeToggle } from "./ThemeProvider";
import { normCode } from "@/lib/normalize";
import { useLocalStorage } from "@/lib/useLocalStorage";
import type { ChapterNode, CimDetail, CimHistoryData, CimSearchRow, CimStats } from "@/lib/types";

type TabKey = "cim" | "gme" | "csar" | "ghm" | "ccam" | "notices" | "dashboard" | "search" | "tree" | "cma" | "eco";
type CimSubTab = "search" | "tree" | "cma" | "history";

export function DimApp({
  initialStats,
  initialChapters,
  initialHistory,
}: {
  initialStats: CimStats;
  initialChapters: ChapterNode[];
  initialHistory: CimHistoryData;
}) {
  const [tab, setTab] = useLocalStorage<TabKey>("dim:tab", "cim");
  const [cimSub, setCimSub] = useLocalStorage<CimSubTab>("dim:cim:subtab", "search");
  const [q, setQ] = useState("");
  const [ssrFilter, setSsrFilter] = useLocalStorage("dim:search:ssr", "");
  const [mcoFilter, setMcoFilter] = useLocalStorage("dim:search:mco", "");
  const [psyFilter, setPsyFilter] = useLocalStorage("dim:search:psy", "");
  const [cmFilter, setCmFilter] = useLocalStorage("dim:search:cm", "");
  const [chapterFilter, setChapterFilter] = useLocalStorage("dim:search:chapter", "");
  const [cmaOnly, setCmaOnly] = useLocalStorage("dim:search:cmaOnly", false);
  const [secOnly, setSecOnly] = useLocalStorage("dim:search:secOnly", false);
  const [showFilters, setShowFilters] = useLocalStorage("dim:search:showFilters", true);

  const [results, setResults] = useState<CimSearchRow[]>([]);
  const [total, setTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [detail, setDetail] = useState<CimDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Modal de fiche code (utilisé depuis Arborescence & Vérificateur CMA)
  const [modalOpen, setModalOpen] = useState(false);
  const [modalDetail, setModalDetail] = useState<CimDetail | null>(null);
  const [modalLoading, setModalLoading] = useState(false);

  const searchAbortRef = useRef<AbortController | null>(null);
  const detailAbortRef = useRef<AbortController | null>(null);
  const modalAbortRef = useRef<AbortController | null>(null);

  // State partagé pour le vérificateur CMA
  const [cmaMmp, setCmaMmp] = useLocalStorage("dim:cma:mmp", "");
  const [cmaAe, setCmaAe] = useLocalStorage("dim:cma:ae", "");
  const [cmaDasText, setCmaDasText] = useLocalStorage("dim:cma:das", "");

  const runSearch = useCallback(async () => {
    searchAbortRef.current?.abort();
    const controller = new AbortController();
    searchAbortRef.current = controller;

    setSearching(true);
    setSearchError(null);
    const sp = new URLSearchParams();
    if (q.trim()) sp.set("q", q.trim());
    if (ssrFilter) sp.set("ssr", ssrFilter);
    if (mcoFilter) sp.set("mco", mcoFilter);
    if (psyFilter) sp.set("psy", psyFilter);
    if (cmFilter) sp.set("cm", cmFilter);
    if (chapterFilter) sp.set("chapter", chapterFilter);
    if (cmaOnly) sp.set("cma", "1");
    if (secOnly) sp.set("sec", "1");
    sp.set("limit", "60");

    try {
      const res = await fetch(`/api/search?${sp.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        setSearchError(`Impossible d'effectuer la recherche (${res.status}).`);
        return;
      }
      const data = await res.json();
      setResults(data.results || []);
      setTotal(data.total || 0);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setSearchError("Erreur réseau lors de la recherche.");
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
      }
    }
  }, [q, ssrFilter, mcoFilter, psyFilter, cmFilter, chapterFilter, cmaOnly, secOnly]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch();
    }, 180);
    return () => {
      clearTimeout(timer);
      searchAbortRef.current?.abort();
    };
  }, [runSearch]);

  const selectCode = useCallback(
    async (rawCode: string) => {
      detailAbortRef.current?.abort();
      const controller = new AbortController();
      detailAbortRef.current = controller;

      const clean = normCode(rawCode);
      setSelectedCode(clean);
      setTab("cim");
      setCimSub("search");
      setLoadingDetail(true);
      try {
        const res = await fetch(`/api/codes/${encodeURIComponent(clean)}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          setDetail(null);
          return;
        }
        const data = (await res.json()) as CimDetail;
        setDetail(data);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setDetail(null);
      } finally {
        if (!controller.signal.aborted) {
          setLoadingDetail(false);
        }
      }
    },
    [setTab, setCimSub],
  );

  const openCodeModal = useCallback(async (rawCode: string) => {
    modalAbortRef.current?.abort();
    const controller = new AbortController();
    modalAbortRef.current = controller;

    const clean = normCode(rawCode);
    setModalOpen(true);
    setModalLoading(true);
    try {
      const res = await fetch(`/api/codes/${encodeURIComponent(clean)}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        setModalDetail(null);
        return;
      }
      const data = (await res.json()) as CimDetail;
      setModalDetail(data);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setModalDetail(null);
    } finally {
      if (!controller.signal.aborted) {
        setModalLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setModalOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen]);

  // Ouvre automatiquement l'onglet Dashboard RHS lorsqu'un lien #rhs=... est chargé
  useEffect(() => {
    const checkHash = () => {
      if (window.location.hash.startsWith("#rhs=")) {
        setTab("dashboard");
      }
    };
    checkHash();
    const timer = window.setTimeout(checkHash, 0);
    window.addEventListener("hashchange", checkHash);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("hashchange", checkHash);
    };
  }, [setTab]);

  const sendToCma = (code: string, role: "mmp" | "ae" | "das") => {
    if (role === "mmp") setCmaMmp(code);
    else if (role === "ae") setCmaAe(code);
    else {
      const cleanCode = normCode(code);
      setCmaDasText((prev) => {
        const list = prev
          .split(/[\s,;]+/)
          .map((s) => normCode(s))
          .filter(Boolean);
        if (!list.includes(cleanCode)) list.push(cleanCode);
        return list.join(", ");
      });
    }
    setModalOpen(false);
    setTab("cim");
    setCimSub("cma");
  };

  const resetFilters = () => {
    setQ("");
    setSsrFilter("");
    setMcoFilter("");
    setPsyFilter("");
    setCmFilter("");
    setChapterFilter("");
    setCmaOnly(false);
    setSecOnly(false);
  };

  const activeFiltersCount = [
    ssrFilter,
    mcoFilter,
    psyFilter,
    cmFilter,
    chapterFilter,
    cmaOnly ? "1" : "",
    secOnly ? "1" : "",
  ].filter(Boolean).length;

  const cmOptions = Object.keys(initialStats.cmDistribution || {}).sort();

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Outil DIM
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {initialStats.totalCodes.toLocaleString("fr-FR")} codes CIM-10{" "}
                {initialStats.versions?.libcimYear ?? "2027"} · ClaML{" "}
                {initialStats.versions?.clamlYear ?? "2025"} · SMR/GME 2026
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              {(
                [
                  ["cim", "CIM-10", Search],
                  ["gme", "GME / GMT", Euro],
                  ["csar", "CSAR(R)", ArrowRightLeft],
                  ["ghm", "GHM", Layers],
                  ["ccam", "CCAM", BookOpen],
                  ["notices", "Notices", FileText],
                  ["dashboard", "Dashboard", BarChart3],
                ] as const
              ).map(([key, label, Icon]) => {
                const active =
                  key === "cim"
                    ? tab === "cim" || tab === "search" || tab === "tree" || tab === "cma"
                    : key === "gme"
                      ? tab === "gme" || tab === "eco"
                      : tab === key;
                return (
                  <button
                    key={key}
                    onClick={() => setTab(key)}
                    className={`inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${active
                      ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                );
              })}
            </nav>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">
        {(tab === "cim" || tab === "search" || tab === "tree" || tab === "cma") && (
          <div className="space-y-4">
            {/* Sub-navigation CIM-10 */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                {(
                  [
                    ["search", "Recherche", Search],
                    ["tree", "Arborescence", FolderTree],
                    ["cma", "Vérificateur CMA", ShieldCheck],
                    ["history", "Historique", History],
                  ] as const
                ).map(([key, label, Icon]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setTab("cim");
                      setCimSub(key);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      cimSub === key
                        ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {label}
                  </button>
                ))}
              </div>
            </div>

        {cimSub === "search" && (
          <div className="space-y-4">
            {/* Search & Filters Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    value={q}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Rechercher un code (ex: I63.3, Z992+8) ou un libellé (ex: infarctus cerebral, diabete)…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
                  />
                  {q && (
                    <button
                      onClick={() => setQ("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <button
                  onClick={() => setShowFilters((v) => !v)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${activeFiltersCount > 0
                    ? "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    }`}
                >
                  <SlidersHorizontal className="h-4 w-4" />
                  Filtres
                  {activeFiltersCount > 0 && (
                    <span className="rounded-full bg-teal-600 px-1.5 py-0.5 text-[10px] text-white">
                      {activeFiltersCount}
                    </span>
                  )}
                </button>
                {(activeFiltersCount > 0 || q) && (
                  <button
                    onClick={resetFilters}
                    className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    Réinitialiser
                  </button>
                )}
              </div>

              {showFilters && (
                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <select
                    value={ssrFilter}
                    onChange={(e) => setSsrFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">SMR : Tous profils</option>
                    <option value="OOO">OOO (MMP + AE + DAS)</option>
                    <option value="ONO">ONO (MMP + DAS)</option>
                    <option value="NOO">NOO (AE + DAS)</option>
                    <option value="NNO">NNO (DAS seul)</option>
                    <option value="NNN">NNN (Non utilisable)</option>
                  </select>

                  <select
                    value={mcoFilter}
                    onChange={(e) => setMcoFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">MCO/HAD : Tous types</option>
                    <option value="0">Type 0 (DP/DR/DAS)</option>
                    <option value="1">Type 1 (DAS seul)</option>
                    <option value="2">Type 2 (Interdit DP seul)</option>
                    <option value="3">Type 3 (Code père)</option>
                    <option value="4">Type 4 (Séquelles/cause)</option>
                  </select>

                  <select
                    value={psyFilter}
                    onChange={(e) => setPsyFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">PSY : Tous types</option>
                    <option value="0">Type 0</option>
                    <option value="1">Type 1</option>
                    <option value="3">Type 3</option>
                  </select>

                  <select
                    value={cmFilter}
                    onChange={(e) => setCmFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">CM SMR : Toutes</option>
                    {cmOptions.map((cm) => (
                      <option key={cm} value={cm}>
                        CM {cm}
                      </option>
                    ))}
                  </select>

                  <select
                    value={chapterFilter}
                    onChange={(e) => setChapterFilter(e.target.value)}
                    className="max-w-[210px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="">Chapitre : Tous</option>
                    {initialChapters.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                    <input
                      type="checkbox"
                      checked={cmaOnly}
                      onChange={(e) => setCmaOnly(e.target.checked)}
                      className="accent-rose-600"
                    />
                    CMA uniquement ({initialStats.cmaCount})
                  </label>

                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                    <input
                      type="checkbox"
                      checked={secOnly}
                      onChange={(e) => setSecOnly(e.target.checked)}
                      className="accent-amber-600"
                    />
                    2e intention ({initialStats.secIntentCount})
                  </label>
                </div>
              )}
            </div>

            {/* Split View */}
            <div className="grid items-start gap-4 lg:grid-cols-12">
              {/* Results list */}
              <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    <strong className="text-slate-800 dark:text-slate-100">{total.toLocaleString("fr-FR")}</strong>{" "}
                    résultat(s)
                    {total > results.length ? ` · affichage des ${results.length} premiers` : ""}
                  </span>
                  {searching && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600 dark:text-teal-400" />}
                </div>
                <div className="scrollbar-thin max-h-[calc(100vh-280px)] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {searchError && (
                    <div className="bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
                      {searchError}
                    </div>
                  )}
                  {!searchError && results.length === 0 && !searching && (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                      Aucun code ne correspond à votre recherche.
                    </div>
                  )}
                  {results.map((r) => {
                    const active = selectedCode === r.code;
                    return (
                      <button
                        key={r.code}
                        onClick={() => void selectCode(r.code)}
                        className={`block w-full px-4 py-3 text-left transition ${active
                          ? "border-l-4 border-l-teal-600 bg-teal-50/60 pl-3 dark:border-l-teal-400 dark:bg-teal-950/40"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                          }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-300">
                              {r.displayCode}
                              {r.usage === "dagger" ? "†" : r.usage === "aster" ? "*" : ""}
                            </span>
                            {r.cma && (
                              <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                                CMA
                              </span>
                            )}
                            {r.secIntent && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                                2e int.
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 font-mono text-[10px]">
                            {r.cm && (
                              <span className="rounded bg-teal-50 px-1.5 py-0.5 font-semibold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                                CM{r.cm}
                              </span>
                            )}
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {r.ssr}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              M{r.mco}
                            </span>
                          </div>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs leading-snug text-slate-800 dark:text-slate-200">
                          {r.long}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Detail panel */}
              <div className="lg:sticky lg:top-[76px] lg:col-span-7">
                <CodeDetailPanel
                  detail={detail}
                  loading={loadingDetail}
                  onSelectCode={(c) => void selectCode(c)}
                  onSendToCma={sendToCma}
                />
              </div>
            </div>
          </div>
        )}

        {cimSub === "tree" && (
          <ChapterBrowser
            chapters={initialChapters}
            onSelectCategory={(norm) => void openCodeModal(norm)}
          />
        )}

        {cimSub === "cma" && (
          <CmaChecker
            mmp={cmaMmp}
            ae={cmaAe}
            dasText={cmaDasText}
            onChangeMmp={setCmaMmp}
            onChangeAe={setCmaAe}
            onChangeDasText={setCmaDasText}
            onSelectCode={(c) => void openCodeModal(c)}
          />
        )}

        {cimSub === "history" && (
          <CimHistoryView
            history={initialHistory}
            onSelectCode={(c) => void openCodeModal(c)}
          />
        )}
          </div>
        )}

        {(tab === "gme" || tab === "eco") && <SmrGmeTab />}

        {tab === "csar" && <CsarFgTab />}

        {tab === "ghm" && <GhmTab />}

        {tab === "ccam" && <CcamCatalogView />}

        {tab === "notices" && <NoticesTab />}

        {tab === "dashboard" && <RhsDashboardTab />}
      </main>

      {/* Modal fiche code */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70 sm:p-6"
          onClick={() => setModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Fiche code CIM-10"
        >
          <div
            className="relative my-4 w-full max-w-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setModalOpen(false)}
              title="Fermer (Échap)"
              aria-label="Fermer"
              className="absolute -right-2 -top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 shadow-md transition hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
            <CodeDetailPanel
              detail={modalDetail}
              loading={modalLoading}
              onSelectCode={(c) => void openCodeModal(c)}
              onSendToCma={sendToCma}
            />
          </div>
        </div>
      )}
    </div>
  );
}
