"use client";

import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Ban,
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  History,
  Info,
  Loader2,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { evaluateActGnSpe } from "@/lib/csarLogic";
import {
  buildSimLineFromAct,
  createSimLineId,
  SIM_LINES_KEY,
  type SimLine,
} from "@/lib/csarPresets";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { CsarPointsSimulator } from "./CsarPointsSimulator";
import { CsarHistoryView } from "./CsarHistoryView";
import { CcamCatalogView } from "./CcamCatalogView";
import type {
  CsarAct,
  CsarChapter,
  CsarGnRef,
  CsarHistoryData,
  CsarIntervenantRef,
  CsarModTranscode,
  CsarModulateurRef,
} from "@/lib/pmsiExtras";

type SubTab = "csar" | "simulator" | "modulateurs" | "history" | "ccam";
type ActTypeFilter = "" | "E" | "S" | "M" | "P";

const TYPE_META: Record<string, { label: string; badge: string }> = {
  E: {
    label: "Évaluation",
    badge: "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950",
  },
  S: {
    label: "Séance",
    badge: "bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950",
  },
  M: {
    label: "Appareillage",
    badge: "bg-violet-600 text-white dark:bg-violet-500 dark:text-slate-950",
  },
  P: {
    label: "Préparation",
    badge: "bg-slate-600 text-white dark:bg-slate-500 dark:text-slate-950",
  },
};

function splitDescription(text: string): string[] {
  if (!text) return [];
  return text
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•–]\s*/, ""))
    .filter(Boolean);
}

export function CsarFgTab() {
  const [sub, setSub] = useLocalStorage<SubTab>("dim:csar:subtab", "csar");
  const [simLines, setSimLines] = useLocalStorage<SimLine[]>(SIM_LINES_KEY, []);
  const [lastAdded, setLastAdded] = useState<{ code: string; label: string; count: number } | null>(null);
  const addedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    };
  }, []);

  // Filtres catalogue CSAR
  const [csarQ, setCsarQ] = useState("");
  const [chapter, setChapter] = useState("");
  const [actType, setActType] = useState<ActTypeFilter>("");
  const [intervenant, setIntervenant] = useState("");
  const [onlyExpected, setOnlyExpected] = useState(false);
  const [collFilter, setCollFilter] = useState<"" | "0" | "1" | "2">("");
  const [gnFilter, setGnFilter] = useState("");
  const [onlySpe, setOnlySpe] = useState(false);
  const [onlyExcl, setOnlyExcl] = useState(false);

  // Données
  const [csarRows, setCsarRows] = useState<CsarAct[]>([]);
  const [csarTotal, setCsarTotal] = useState(0);
  const [speMatchCount, setSpeMatchCount] = useState(0);
  const [expectedMatchCount, setExpectedMatchCount] = useState(0);
  const [actsCount, setActsCount] = useState(146);
  const [exclusionsCount, setExclusionsCount] = useState(10);
  const [csarLoading, setCsarLoading] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [showRemovedNotions, setShowRemovedNotions] = useState(false);

  // Référentiels chargés une fois
  const [chapters, setChapters] = useState<CsarChapter[]>([]);
  const [intervenantsList, setIntervenantsList] = useState<CsarIntervenantRef[]>([]);
  const [gnList, setGnList] = useState<CsarGnRef[]>([]);
  const [modulateurs, setModulateurs] = useState<CsarModulateurRef[]>([]);
  const [modulateursTranscodage, setModulateursTranscodage] = useState<CsarModTranscode[]>([]);
  const [csarHistory, setCsarHistory] = useState<CsarHistoryData | null>(null);
  const [historyLoading, setHistoryLoading] = useState(false);
  const historyFetchedRef = useRef(false);
  const csarAbortRef = useRef<AbortController | null>(null);
  const csarRefsLoadedRef = useRef(false);

  useEffect(() => {
    if (sub !== "history" || historyFetchedRef.current) return;
    historyFetchedRef.current = true;
    setHistoryLoading(true);
    fetch("/api/csar-history")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: CsarHistoryData | null) => {
        if (data) setCsarHistory(data);
        else historyFetchedRef.current = false;
      })
      .catch(() => {
        historyFetchedRef.current = false;
      })
      .finally(() => {
        setHistoryLoading(false);
      });
  }, [sub]);

  const loadCsar = useCallback(async () => {
    csarAbortRef.current?.abort();
    const ctrl = new AbortController();
    csarAbortRef.current = ctrl;
    const withRefs = !csarRefsLoadedRef.current;
    setCsarLoading(true);
    try {
      const sp = new URLSearchParams();
      if (csarQ.trim()) sp.set("q", csarQ.trim());
      if (chapter) sp.set("chapter", chapter);
      if (actType) sp.set("type", actType);
      if (intervenant) sp.set("intervenant", intervenant);
      if (intervenant && onlyExpected) sp.set("onlyExpected", "1");
      if (collFilter) sp.set("coll", collFilter);
      if (gnFilter) sp.set("gn", gnFilter);
      if (gnFilter && onlySpe) sp.set("onlySpe", "1");
      if (onlyExcl) sp.set("exclusions", "1");
      if (withRefs) sp.set("refs", "1");
      const res = await fetch(`/api/csar?${sp.toString()}`, { signal: ctrl.signal });
      if (!res.ok) return;
      const data = await res.json();
      setCsarRows(data.results || []);
      setCsarTotal(data.total || 0);
      setSpeMatchCount(typeof data.speMatchCount === "number" ? data.speMatchCount : 0);
      setExpectedMatchCount(
        typeof data.expectedMatchCount === "number" ? data.expectedMatchCount : 0,
      );
      if (typeof data.actsCount === "number") setActsCount(data.actsCount);
      if (typeof data.exclusionsCount === "number") setExclusionsCount(data.exclusionsCount);
      if (data.chapters) {
        csarRefsLoadedRef.current = true;
        setChapters(data.chapters);
      }
      if (data.intervenantsList) setIntervenantsList(data.intervenantsList);
      if (data.gnList) setGnList(data.gnList);
      if (data.modulateurs) setModulateurs(data.modulateurs);
      if (data.modulateursTranscodage) setModulateursTranscodage(data.modulateursTranscodage);
    } catch {
      // aborted
    } finally {
      if (!ctrl.signal.aborted) setCsarLoading(false);
    }
  }, [csarQ, chapter, actType, intervenant, onlyExpected, collFilter, gnFilter, onlySpe, onlyExcl]);

  useEffect(() => {
    const t = setTimeout(() => void loadCsar(), 150);
    return () => {
      clearTimeout(t);
      csarAbortRef.current?.abort();
    };
  }, [loadCsar]);

  const intervenantLabelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const it of intervenantsList) m[it.code] = it.label;
    return m;
  }, [intervenantsList]);

  const chapterLabelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const ch of chapters) m[ch.code] = ch.label;
    return m;
  }, [chapters]);

  const gnLabelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const g of gnList) m[g.code] = g.label;
    return m;
  }, [gnList]);

  const hasActiveFilters = Boolean(
    csarQ.trim() || chapter || actType || intervenant || collFilter || gnFilter || onlyExcl,
  );

  const resetFilters = () => {
    setCsarQ("");
    setChapter("");
    setActType("");
    setIntervenant("");
    setOnlyExpected(false);
    setCollFilter("");
    setGnFilter("");
    setOnlySpe(false);
    setOnlyExcl(false);
  };

  const jumpToCode = (code: string) => {
    setSub("csar");
    setChapter("");
    setActType("");
    setIntervenant("");
    setOnlyExpected(false);
    setCollFilter("");
    setGnFilter("");
    setOnlySpe(false);
    setOnlyExcl(false);
    setCsarQ(code);
    setExpanded((prev) => ({ ...prev, [code]: true }));
  };

  const toggleExpand = (code: string) => {
    setExpanded((prev) => ({ ...prev, [code]: !prev[code] }));
  };

  const simCountByCode = useMemo(() => {
    const m: Record<string, number> = {};
    for (const l of simLines) m[l.code] = (m[l.code] || 0) + 1;
    return m;
  }, [simLines]);

  const handleAddToSimulator = (act: CsarAct) => {
    const nextLine = buildSimLineFromAct(act, {
      id: createSimLineId(),
      intervenant,
      collFilter,
    });
    const nextCount = (simCountByCode[act.code] || 0) + 1;
    setSimLines((prev) => [...prev, nextLine]);
    setLastAdded({ code: act.code, label: act.label, count: nextCount });
    if (addedTimerRef.current) clearTimeout(addedTimerRef.current);
    addedTimerRef.current = setTimeout(() => {
      setLastAdded((curr) => (curr?.code === act.code && curr.count === nextCount ? null : curr));
    }, 3200);
  };

  const groupedMods = useMemo(() => {
    const groups: { title: string; items: CsarModulateurRef[] }[] = [
      { title: "Modulateurs de Temps", items: [] },
      { title: "Modulateurs de Lieu", items: [] },
      { title: "Modulateurs de Technicité (PTS & niveaux)", items: [] },
      { title: "Modalités de réalisation", items: [] },
      { title: "Extensions documentaires", items: [] },
    ];
    for (const m of modulateurs) {
      if (m.variable === "Temps") groups[0].items.push(m);
      else if (m.variable === "Lieu") groups[1].items.push(m);
      else if (m.variable === "Technicité") groups[2].items.push(m);
      else if (m.type === "Modalité") groups[3].items.push(m);
      else groups[4].items.push(m);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [modulateurs]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ["csar", "Catalogue & Transcodeur CSAR", ArrowRightLeft],
              ["simulator", "Simulateur de points", Calculator],
              ["modulateurs", "Modulateurs & Transcodage", SlidersHorizontal],
              ["history", "Historique", History],
              ["ccam", "CCAM 2026", BookOpen],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSub(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                sub === key
                  ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {key === "simulator" && simLines.length > 0 && (
                <span
                  aria-label={`${simLines.length} acte(s) dans le simulateur`}
                  className="ml-0.5 inline-flex min-w-[18px] items-center justify-center rounded-full bg-teal-600 px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-white dark:bg-teal-500 dark:text-slate-950"
                >
                  {simLines.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {lastAdded && sub === "csar" && (
          <div
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>
              <strong className="font-mono">{lastAdded.code}</strong> ajouté au simulateur
            </span>
            <button
              type="button"
              onClick={() => setSub("simulator")}
              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400"
            >
              Ouvrir
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        )}
      </div>

      {/* Sub-tab 1: Catalogue & Transcodeur CSAR <-> CSARR */}
      {sub === "csar" && (
        <div className="space-y-4">
          {/* Transition timeline */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="grid gap-3 text-xs text-slate-700 dark:text-slate-300 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                <div className="font-semibold text-teal-700 dark:text-teal-300">1er janvier 2027</div>
                <p className="mt-1">Le CSAR (146 actes) remplace le CSARR (512 actes) comme référence SMR.</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-800/60 dark:bg-amber-950/35">
                <div className="font-semibold text-amber-800 dark:text-amber-300">Jusqu’au 27 juin 2027</div>
                <p className="mt-1">Dérogation temporaire autorisant encore la saisie CSARR dans les RHS.</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-800/60 dark:bg-rose-950/35">
                <div className="font-semibold text-rose-800 dark:text-rose-300">À partir du 28 juin 2027</div>
                <p className="mt-1">
                  Tout acte CSARR provoque une erreur{" "}
                  <code className="rounded bg-rose-100/80 px-1 font-mono font-semibold text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                    CM 90 / GMT 9999
                  </code>
                  (acte non valorisé).
                </p>
              </div>
            </div>
          </div>

          {/* Évolutions CSAR 2027 — Accès rapides */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/50 px-4 py-3 shadow-sm dark:border-indigo-800/60 dark:bg-indigo-950/30">
            <div className="text-xs text-indigo-950 dark:text-indigo-100">
              <span className="font-semibold">Évolutions CSAR 2027</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {["05E02", "05S02", "10S04", "11E10", "11E12", "11E13", "11S13"].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => jumpToCode(code)}
                  className="rounded-lg border border-indigo-200 bg-white px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-200 dark:hover:bg-indigo-900/60"
                >
                  {code}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSub("history")}
                className="ml-1 inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition hover:bg-indigo-700 dark:bg-indigo-500 dark:text-slate-950 dark:hover:bg-indigo-400"
              >
                Historique
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative min-w-[260px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={csarQ}
                  onChange={(e) => setCsarQ(e.target.value)}
                  placeholder="Code CSAR (01E01, 07S01), CSARR (ALQ+176), libellé, CIF, définition ou GN…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-800"
                />
                {csarQ && (
                  <button
                    type="button"
                    aria-label="Effacer la recherche CSAR"
                    onClick={() => setCsarQ("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Réinitialiser
                </button>
              )}
            </div>

            <div className="grid gap-2.5 md:grid-cols-2 lg:grid-cols-4">
              {/* Intervenant / métier */}
              <div className="space-y-1">
                <label
                  htmlFor="csar-intervenant"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  <Users className="h-3 w-3" />
                  Intervenant / Métier
                </label>
                <select
                  id="csar-intervenant"
                  value={intervenant}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIntervenant(val);
                    if (!val) setOnlyExpected(false);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    Tous ({intervenantsList.length || 34})
                  </option>
                  {intervenantsList.map((it) => (
                    <option
                      key={it.code}
                      value={it.code}
                      className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {it.code} · {it.label} ({it.actsCount})
                    </option>
                  ))}
                </select>
              </div>

              {/* GN (actes spécialisés) */}
              <div className="space-y-1">
                <label
                  htmlFor="csar-gn"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  <Sparkles className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                  GN (actes spécialisés)
                </label>
                <select
                  id="csar-gn"
                  value={gnFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    setGnFilter(val);
                    if (!val) setOnlySpe(false);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-emerald-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    Aucun GN sélectionné ({gnList.length || 40})
                  </option>
                  {gnList.map((g) => (
                    <option
                      key={g.code}
                      value={g.code}
                      className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {g.code} · {g.label} ({g.actsCount} spé.)
                    </option>
                  ))}
                </select>
              </div>

              {/* Chapitre CSAR */}
              <div className="space-y-1">
                <label
                  htmlFor="csar-chapter"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
                >
                  <BookOpen className="h-3 w-3" />
                  Chapitre CSAR (CIF)
                </label>
                <select
                  id="csar-chapter"
                  value={chapter}
                  onChange={(e) => setChapter(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    Tous les chapitres (01–11)
                  </option>
                  {chapters.map((ch) => (
                    <option
                      key={ch.code}
                      value={ch.code}
                      className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {ch.code} · {ch.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Type d'acte */}
              <div className="space-y-1">
                <span
                  title="3e lettre du code CSAR (ex. 01E01, 07S01, 09M01) : E = Évaluation (61), S = Séance (75), M = Mise à disposition d’appareillage (6), P = Préparation / suivi de dossier (4)"
                  className="inline-flex cursor-help items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-slate-500 underline decoration-dotted underline-offset-2 dark:text-slate-400"
                >
                  Type d’acte
                </span>
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  {(
                    [
                      ["", "Tous", "Afficher tous les types d’actes CSAR (146 actes)"],
                      ["E", "Éval (E)", "E — Évaluation : bilans et évaluations (61 actes)"],
                      ["S", "Séance (S)", "S — Séance : séances de réadaptation (75 actes)"],
                      ["M", "Appar. (M)", "M — Mise à disposition / adaptation initiale d’appareillage (6 actes, chap. 09)"],
                      ["P", "Prép. (P)", "P — Préparation / suivi de dossier (4 actes)"],
                    ] as const
                  ).map(([val, lbl, tip]) => (
                    <button
                      key={val || "all"}
                      type="button"
                      title={tip}
                      onClick={() => setActType(val)}
                      className={`flex-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold transition ${
                        actType === val
                          ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                      }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2.5 py-1 text-xs dark:border-sky-800/70 dark:bg-sky-950/50">
                <label
                  htmlFor="csar-acte-coll"
                  className="font-semibold text-sky-800 dark:text-sky-200"
                >
                  acte_coll :
                </label>
                <select
                  id="csar-acte-coll"
                  value={collFilter}
                  onChange={(e) => setCollFilter(e.target.value as "" | "0" | "1" | "2")}
                  className="rounded-md border border-sky-200/80 bg-white px-2 py-0.5 text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-sky-700/80 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    Tous (0, 1, 2)
                  </option>
                  <option value="0" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    0 = individuel
                  </option>
                  <option value="1" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    1 = collectif
                  </option>
                  <option value="2" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                    2 = individuel et/ou collectif
                  </option>
                </select>
              </div>

              {intervenant && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1.5 text-xs font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-200">
                  <input
                    type="checkbox"
                    checked={onlyExpected}
                    onChange={(e) => setOnlyExpected(e.target.checked)}
                    className="accent-teal-600"
                  />
                  Attendus (inter_actes) uniquement ({expectedMatchCount})
                </label>
              )}

              {gnFilter && (
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <input
                    type="checkbox"
                    checked={onlySpe}
                    onChange={(e) => setOnlySpe(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Spécialisés GN {gnFilter} uniquement ({speMatchCount})
                </label>
              )}

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1.5 text-xs font-semibold text-rose-800 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200">
                <input
                  type="checkbox"
                  checked={onlyExcl}
                  onChange={(e) => setOnlyExcl(e.target.checked)}
                  className="accent-rose-600"
                />
                Avec exclusions ({exclusionsCount})
              </label>
            </div>
            {gnFilter && (
              <p className="rounded-lg border border-emerald-200/80 bg-emerald-50/50 px-3 py-1.5 text-[11px] text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200">
                <strong>GN {gnFilter}</strong>
                {gnLabelMap[gnFilter] ? ` (${gnLabelMap[gnFilter]})` : ""} : les actes{" "}
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">en vert</span>{" "}
                sont retenus comme <strong>spécialisés</strong> (ils héritent du caractère spécialisé des actes CSARR de référence lors du transcodage).
              </p>
            )}
          </div>

          {/* Results list */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>
                <strong className="text-slate-800 dark:text-slate-100">{csarTotal}</strong> acte(s) CSAR
                {intervenant && intervenantLabelMap[intervenant] && (
                  <>
                    {" "}
                    pour <strong className="text-teal-700 dark:text-teal-300">{intervenantLabelMap[intervenant]}</strong>
                  </>
                )}
                {gnFilter && (
                  <>
                    {" · "}
                    <strong className="text-emerald-700 dark:text-emerald-300">{speMatchCount} spécialisé(s)</strong>
                    {!onlySpe && (
                      <> · {csarTotal - speMatchCount} non spécialisé(s)</>
                    )}
                  </>
                )}
              </span>
              {csarLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
            </div>

            <div className="scrollbar-thin max-h-[680px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {csarRows.length === 0 && !csarLoading && (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucun acte CSAR ne correspond à ces filtres.
                </div>
              )}

              {csarRows.map((act) => {
                const isOpen = Boolean(expanded[act.code]);
                const typeStyle = TYPE_META[act.type] || TYPE_META.E;
                const descItems = splitDescription(act.description);
                const mods = act.mods;
                const hasMods =
                  mods &&
                  (mods.temps || mods.L1 || mods.L2 || mods.L3 || mods.tech?.length > 0 || mods.nivTech);
                const gnEval = gnFilter
                  ? evaluateActGnSpe(act, gnFilter, intervenant, collFilter)
                  : null;
                const isSpeForGn = Boolean(gnEval?.specialized);
                const isExcludedForGn = Boolean(gnEval?.excludedByIntervenant);
                const inSimCount = simCountByCode[act.code] || 0;
                const justAdded = lastAdded?.code === act.code;
                const rowTone = gnFilter
                  ? isSpeForGn
                    ? "border-l-4 border-l-emerald-500 bg-emerald-50/40 dark:border-l-emerald-400 dark:bg-emerald-950/20"
                    : isExcludedForGn
                      ? "border-l-4 border-l-amber-500 bg-amber-50/40 dark:border-l-amber-400 dark:bg-amber-950/20"
                      : "border-l-4 border-l-slate-200 opacity-85 dark:border-l-slate-700"
                  : "";

                return (
                  <div key={act.code} className={`space-y-2.5 p-4 transition-colors ${rowTone}`}>
                    {/* Header row: clickable title to expand/collapse + sibling action buttons */}
                    <div className="flex w-full flex-wrap items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => toggleExpand(act.code)}
                        aria-expanded={isOpen}
                        className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-2 rounded-lg text-left transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <span className={`rounded px-2 py-0.5 font-mono text-xs font-bold ${typeStyle.badge}`}>
                          {act.code}
                        </span>
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {act.label}
                        </span>
                        {gnFilter &&
                          (isSpeForGn ? (
                            <span
                              title={
                                gnEval?.matchedLists.length
                                  ? `Liste(s) : ${gnEval.matchedLists.join(", ")}`
                                  : undefined
                              }
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white dark:bg-emerald-500 dark:text-slate-950"
                            >
                              <Sparkles className="h-2.5 w-2.5" />
                              Spécialisé GN {gnFilter}
                            </span>
                          ) : isExcludedForGn ? (
                            <span
                              title={`Exception sans_objet pour l'intervenant ${intervenant} sur ce GN`}
                              className="inline-flex items-center gap-1 rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 dark:bg-amber-400"
                            >
                              <Ban className="h-2.5 w-2.5" />
                              Non spé. (int. {intervenant} exclu · GN {gnFilter})
                            </span>
                          ) : (
                            <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                              Non spé. GN {gnFilter}
                            </span>
                          ))}
                        {intervenant && !act.intervenants.includes(intervenant) && (
                          <span
                            title="Liste indicative inter_actes : cet intervenant n'est pas marqué comme attendu (1) pour cet acte dans CSARR-CSAR/latest/csar_fichier_associe.xlsx"
                            className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            Hors liste indicative int. {intervenant}
                          </span>
                        )}
                        {act.coll === "0" && (
                          <span
                            title="acte_coll = 0 : acte réalisé en individuel"
                            className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          >
                            0 · Individuel
                          </span>
                        )}
                        {act.coll === "1" && (
                          <span
                            title="acte_coll = 1 : acte réalisé en collectif"
                            className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                          >
                            1 · Collectif
                          </span>
                        )}
                        {act.coll === "2" && (
                          <span
                            title="acte_coll = 2 : acte réalisable en individuel et/ou collectif"
                            className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-800 dark:bg-purple-950/60 dark:text-purple-300"
                          >
                            2 · Ind. et/ou coll.
                          </span>
                        )}
                        {act.exclusions && act.exclusions.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <Ban className="h-2.5 w-2.5" />
                            Excl. {act.exclusions.join(", ")}
                          </span>
                        )}
                      </button>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleAddToSimulator(act)}
                          title={
                            intervenant &&
                            (act.intervenants.includes(intervenant) ||
                              act.ponderations.some((p) => p.intervenant === intervenant))
                              ? `Ajouter ${act.code} au simulateur de points (intervenant ${intervenant})`
                              : `Ajouter ${act.code} au simulateur de points`
                          }
                          aria-label={`Ajouter ${act.code} au simulateur de points`}
                          className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                            justAdded
                              ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "border-teal-200 bg-teal-50/80 text-teal-800 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/50 dark:text-teal-200 dark:hover:bg-teal-900/60"
                          }`}
                        >
                          {justAdded ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              Ajouté
                            </>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              Simu
                              {inSimCount > 0 && (
                                <span className="ml-0.5 font-mono text-[10px] opacity-80">
                                  ({inSimCount})
                                </span>
                              )}
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => toggleExpand(act.code)}
                          aria-expanded={isOpen}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        >
                          {isOpen ? (
                            <>
                              Réduire <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Détail <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Subtitle meta: chapter + intervenants count + CSARR count */}
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        Ch. <strong className="font-mono">{act.chapter}</strong>
                        {chapterLabelMap[act.chapter] ? ` · ${chapterLabelMap[act.chapter]}` : ""}
                      </span>
                      <span>
                        <strong className="text-slate-700 dark:text-slate-200">{act.intervenants.length}</strong>{" "}
                        intervenant(s) attendu(s)
                      </span>
                      <span>
                        <strong className="text-slate-700 dark:text-slate-200">{act.csarr.length}</strong>{" "}
                        code(s) CSARR
                      </span>
                      {act.gnSpe.length > 0 && (
                        <span>
                          Spé GN : <strong className="font-mono">{act.gnSpe.slice(0, 5).join(", ")}</strong>
                          {act.gnSpe.length > 5 ? ` +${act.gnSpe.length - 5}` : ""}
                        </span>
                      )}
                    </div>

                    {/* Modulateurs autorisés (pills) */}
                    {hasMods && (
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                        <span className="font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                          Modulateurs :
                        </span>
                        {mods.temps && (
                          <span className="rounded border border-teal-200 bg-teal-50 px-1.5 py-0.5 font-mono font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-200">
                            Temps (T0–T4)
                          </span>
                        )}
                        {mods.L1 && (
                          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                            L1
                          </span>
                        )}
                        {mods.L2 && (
                          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                            L2
                          </span>
                        )}
                        {mods.L3 && (
                          <span className="rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 font-mono font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                            L3
                          </span>
                        )}
                        {mods.tech.map((t) => (
                          <span
                            key={`${act.code}-${t}`}
                            className="rounded border border-purple-200 bg-purple-50 px-1.5 py-0.5 font-mono font-semibold text-purple-800 dark:border-purple-800/70 dark:bg-purple-950/50 dark:text-purple-200"
                          >
                            {t}
                          </span>
                        ))}
                        {mods.nivTech && (
                          <span className="rounded border border-purple-200/70 bg-purple-50/50 px-1.5 py-0.5 font-mono text-purple-700 dark:border-purple-800/50 dark:bg-purple-950/30 dark:text-purple-300">
                            niv. 0/1/2
                          </span>
                        )}
                      </div>
                    )}

                    {/* 2027 update note */}
                    {act.note2027 && (
                      <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-[11px] text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:text-indigo-200">
                        {act.note2027}
                      </div>
                    )}

                    {/* Expanded official details */}
                    {isOpen && (
                      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs dark:border-slate-700/80 dark:bg-slate-800/40">
                        {act.definition && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Définition officielle
                            </div>
                            <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-200">
                              {act.definition}
                            </p>
                          </div>
                        )}

                        {act.cif && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Correspondance CIF
                            </div>
                            <p className="mt-1 text-slate-700 dark:text-slate-200">{act.cif}</p>
                          </div>
                        )}

                        {descItems.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Contenu &amp; description de l’acte
                            </div>
                            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-700 dark:text-slate-200">
                              {descItems.map((line, i) => (
                                <li key={`${act.code}-d-${i}`}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {act.exclusions && act.exclusions.length > 0 && (
                          <div className="rounded-lg border border-rose-200 bg-rose-50/70 p-2.5 dark:border-rose-800/60 dark:bg-rose-950/35">
                            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-rose-800 dark:text-rose-200">
                              <Ban className="h-3.5 w-3.5" />
                              Exclusions / non cumulable avec :
                            </div>
                            <div className="mt-1.5 flex flex-wrap gap-1.5">
                              {act.exclusions.map((ex) => (
                                <button
                                  key={`${act.code}-ex-${ex}`}
                                  type="button"
                                  onClick={() => jumpToCode(ex)}
                                  className="rounded border border-rose-300 bg-white px-2 py-0.5 font-mono text-[11px] font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-700 dark:bg-slate-900 dark:text-rose-300 dark:hover:bg-rose-950"
                                >
                                  {ex}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {act.related && act.related.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Actes apparentés
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {act.related.map((rel) => (
                                <button
                                  key={`${act.code}-rel-${rel}`}
                                  type="button"
                                  onClick={() => jumpToCode(rel)}
                                  className="rounded border border-teal-200 bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-teal-700 hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950"
                                >
                                  {rel}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {act.intervenants.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Intervenants attendus ({act.intervenants.length})
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5">
                              {act.intervenants.map((ic) => {
                                const isSel = ic === intervenant;
                                return (
                                  <button
                                    key={`${act.code}-int-${ic}`}
                                    type="button"
                                    onClick={() => setIntervenant(ic)}
                                    className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                                      isSel
                                        ? "border-teal-500 bg-teal-600 font-semibold text-white dark:bg-teal-500 dark:text-slate-950"
                                        : "border-slate-200 bg-white text-slate-700 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                    }`}
                                  >
                                    <span className="font-mono font-semibold">{ic}</span>{" "}
                                    {intervenantLabelMap[ic] || ""}
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {act.ponderations.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Pondérations indicatives (transcodage 2026)
                            </div>
                            <div className="mt-1 flex flex-wrap gap-1.5 text-[10px]">
                              {act.ponderations.map((p, idx) => (
                                <span
                                  key={`${act.code}-${p.intervenant}-${p.coll}-${idx}`}
                                  className="rounded border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                                >
                                  int.{p.intervenant} ({p.coll === "1" ? "coll." : "ind."}) ·{" "}
                                  <strong>{p.points} pts</strong>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        {act.csarr.length > 0 && (
                          <div>
                            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                              Correspondances CSARR ({act.csarr.length})
                            </div>
                            <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                              {act.csarr.map((m) => (
                                <div
                                  key={`${act.code}-${m.code}`}
                                  className="rounded-lg border border-slate-200/80 bg-white px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                                      {m.code}
                                    </span>
                                    {m.intervenants.length > 0 && (
                                      <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                        int. {m.intervenants.slice(0, 5).join(", ")}
                                        {m.intervenants.length > 5 ? "…" : ""}
                                      </span>
                                    )}
                                  </div>
                                  <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                                    {m.label}
                                  </p>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Compact CSARR preview when collapsed */}
                    {!isOpen && act.csarr.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">
                          CSARR :
                        </span>
                        {act.csarr.slice(0, 6).map((m) => (
                          <span
                            key={`${act.code}-chip-${m.code}`}
                            title={m.label}
                            className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          >
                            {m.code}
                          </span>
                        ))}
                        {act.csarr.length > 6 && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(act.code)}
                            className="text-[10px] font-semibold text-teal-700 hover:underline dark:text-teal-300"
                          >
                            +{act.csarr.length - 6} autres…
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Simulateur de points CSAR */}
      {sub === "simulator" && (
        <CsarPointsSimulator lines={simLines} setLines={setSimLines} />
      )}

      {/* Sub-tab 3: Modulateurs, Modalités, Extensions & Transcodage CSARR -> CSAR */}
      {sub === "modulateurs" && (
        <div className="space-y-4">
          {/* Notions supprimées (Addendum 2 du Guide CSAR 2027) — replié par défaut */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/70">
            <button
              type="button"
              onClick={() => setShowRemovedNotions((v) => !v)}
              aria-expanded={showRemovedNotions}
              className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-slate-100/70 dark:hover:bg-slate-800/40"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                <Info className="h-3.5 w-3.5 shrink-0 text-teal-600" />
                Notions CSARR supprimées dans le CSAR (Guide CSAR 2027, Addendum 2)
              </h3>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${showRemovedNotions ? "rotate-180" : ""}`}
              />
            </button>

            {showRemovedNotions && (
              <ul className="grid gap-2 border-t border-slate-200/80 p-4 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300 sm:grid-cols-2">
                <li className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <strong>Intervenant dédié / non dédié</strong> — Supprimé, laissé à l’appréciation du professionnel.
                </li>
                <li className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <strong>Nombre réel de patients</strong> — Remplacé par la modalité collective (<code className="font-mono">0/1</code>).
                </li>
                <li className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <strong>Nombre d’intervenants</strong> — Remplacé par la modalité pluri-professionnelle (<code className="font-mono">0/1</code>).
                </li>
                <li className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <strong>Étapes appareillage A / B / C</strong> — Seule la mise à disposition (ex-C) est codée (<code className="font-mono">M</code>), 1 fois par appareillage.
                </li>
                <li className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <strong>Temporalité des évaluations</strong> — Initiale / intermédiaire / finale disparaissent du libellé (à tracer au dossier).
                </li>
                <li className="rounded-lg border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
                  <strong>Modulateur patient EZ</strong> — Réalisation fractionnée supprimée.
                </li>
              </ul>
            )}
          </div>

          {/* Transcodage modulateurs CSARR -> CSAR */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Table de transcodage des modulateurs CSARR → CSAR
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Source : <code className="font-mono">data/input/CSARR-CSAR/latest/csar_fichier_associe.xlsx</code> (onglet{" "}
              <code className="font-mono">transcodage_modulateurs</code>).
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 dark:border-slate-700 dark:text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Type</th>
                    <th className="py-2 pr-3 font-semibold">CSARR</th>
                    <th className="py-2 pr-3 font-semibold">Libellé CSARR</th>
                    <th className="py-2 px-2 text-center font-semibold"></th>
                    <th className="py-2 pr-3 font-semibold">CSAR</th>
                    <th className="py-2 font-semibold">Libellé CSAR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {modulateursTranscodage.map((row, idx) => {
                    const isDeleted = row.csarCode.toLowerCase() === "suppression";
                    return (
                      <tr key={`${row.type}-${row.csarrCode}-${row.csarCode}-${idx}`}>
                        <td className="py-2 pr-3 capitalize text-slate-600 dark:text-slate-400">
                          {row.type}
                        </td>
                        <td className="py-2 pr-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {row.csarrCode || "—"}
                        </td>
                        <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                          {row.csarrLabel || "Nouveau en CSAR"}
                        </td>
                        <td className="py-2 px-2 text-center text-slate-400">
                          <ArrowRight className="inline h-3.5 w-3.5" />
                        </td>
                        <td className="py-2 pr-3">
                          {isDeleted ? (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                              Supprimé
                            </span>
                          ) : (
                            <span className="rounded bg-teal-100 px-1.5 py-0.5 font-mono text-[11px] font-bold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200">
                              {row.csarCode}
                            </span>
                          )}
                        </td>
                        <td className="py-2 text-slate-700 dark:text-slate-200">
                          {row.csarLabel || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Référentiel complet modulateurs, modalités & extensions */}
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {groupedMods.map((group) => (
              <div
                key={group.title}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
              >
                <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {group.title}
                </h3>
                <div className="space-y-2">
                  {group.items.map((m, i) => (
                    <div
                      key={`${m.variable}-${m.modalite}-${m.niveau}-${i}`}
                      className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {m.type === "Modalité" && m.variable && (
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                m.variable.toLowerCase().includes("collective")
                                  ? "bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                                  : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              }`}
                            >
                              {m.variable}
                            </span>
                          )}
                          <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-teal-700 dark:bg-slate-900 dark:text-teal-300">
                            {m.modalite || "Vide"}
                          </code>
                          {m.niveau &&
                            !["non accepté", "non applicable"].includes(m.niveau.toLowerCase()) && (
                              <span className="rounded bg-purple-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-purple-800 dark:bg-purple-950/60 dark:text-purple-200">
                                niv. {m.niveau}
                              </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-600 dark:text-slate-300">
                          {m.pond !== null && <span>{m.pond} pts</span>}
                          {m.majInd !== null && <span>+{m.majInd} ind.</span>}
                          {m.majColl !== null && <span>+{m.majColl} coll.</span>}
                        </div>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">{m.label}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Sub-tab 4: Historique des évolutions CSAR / CSARR */}
      {sub === "history" && (
        historyLoading || !csarHistory ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
            Chargement de l’historique CSAR / CSARR…
          </div>
        ) : (
          <CsarHistoryView history={csarHistory} onSelectCode={jumpToCode} />
        )
      )}

      {/* Sub-tab 5: Référentiel CCAM 2026 */}
      {sub === "ccam" && <CcamCatalogView />}
    </div>
  );
}
