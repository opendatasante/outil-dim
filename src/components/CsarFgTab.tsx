"use client";

import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Ban,
  BookOpen,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  Info,
  Loader2,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { evaluateActGnSpe } from "@/lib/csarLogic";
import type {
  CsarAct,
  CsarChapter,
  CsarGnRef,
  CsarIntervenantRef,
  CsarModTranscode,
  CsarModulateurRef,
} from "@/lib/pmsiExtras";

type SubTab = "csar" | "modulateurs" | "pmsi2027";
type ActTypeFilter = "" | "E" | "S" | "M";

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
  const [sub, setSub] = useState<SubTab>("csar");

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
  const [only2027, setOnly2027] = useState(false);

  // Données
  const [csarRows, setCsarRows] = useState<CsarAct[]>([]);
  const [csarTotal, setCsarTotal] = useState(0);
  const [speMatchCount, setSpeMatchCount] = useState(0);
  const [expectedMatchCount, setExpectedMatchCount] = useState(0);
  const [actsCount, setActsCount] = useState(146);
  const [updates2027Count, setUpdates2027Count] = useState(7);
  const [exclusionsCount, setExclusionsCount] = useState(10);
  const [csarLoading, setCsarLoading] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  // Référentiels chargés une fois
  const [chapters, setChapters] = useState<CsarChapter[]>([]);
  const [intervenantsList, setIntervenantsList] = useState<CsarIntervenantRef[]>([]);
  const [gnList, setGnList] = useState<CsarGnRef[]>([]);
  const [modulateurs, setModulateurs] = useState<CsarModulateurRef[]>([]);
  const [modulateursTranscodage, setModulateursTranscodage] = useState<CsarModTranscode[]>([]);
  const csarAbortRef = useRef<AbortController | null>(null);
  const csarRefsLoadedRef = useRef(false);

  const loadCsar = useCallback(async () => {
    csarAbortRef.current?.abort();
    const ctrl = new AbortController();
    csarAbortRef.current = ctrl;
    const withRefs = !csarRefsLoadedRef.current;
    if (withRefs) csarRefsLoadedRef.current = true;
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
      if (only2027) sp.set("only2027", "1");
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
      if (typeof data.updates2027Count === "number") setUpdates2027Count(data.updates2027Count);
      if (typeof data.exclusionsCount === "number") setExclusionsCount(data.exclusionsCount);
      if (data.chapters) setChapters(data.chapters);
      if (data.intervenantsList) setIntervenantsList(data.intervenantsList);
      if (data.gnList) setGnList(data.gnList);
      if (data.modulateurs) setModulateurs(data.modulateurs);
      if (data.modulateursTranscodage) setModulateursTranscodage(data.modulateursTranscodage);
    } catch {
      // aborted
    } finally {
      if (!ctrl.signal.aborted) setCsarLoading(false);
    }
  }, [csarQ, chapter, actType, intervenant, onlyExpected, collFilter, gnFilter, onlySpe, onlyExcl, only2027]);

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
    csarQ.trim() || chapter || actType || intervenant || collFilter || gnFilter || onlyExcl || only2027,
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
    setOnly2027(false);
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
    setOnly2027(false);
    setCsarQ(code);
    setExpanded((prev) => ({ ...prev, [code]: true }));
  };

  const toggleExpand = (code: string) => {
    setExpanded((prev) => ({ ...prev, [code]: !prev[code] }));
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
              ["modulateurs", "Modulateurs & Transcodage", SlidersHorizontal],
              ["pmsi2027", "Repères PMSI 2027", CalendarClock],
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
            </button>
          ))}
        </div>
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
                <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Type d’acte
                </span>
                <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  {(
                    [
                      ["", "Tous"],
                      ["E", "Éval (E)"],
                      ["S", "Séance (S)"],
                      ["M", "Appar. (M)"],
                    ] as const
                  ).map(([val, lbl]) => (
                    <button
                      key={val || "all"}
                      type="button"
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

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-1.5 text-xs font-semibold text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={only2027}
                  onChange={(e) => setOnly2027(e.target.checked)}
                  className="accent-indigo-600"
                />
                Évolutions intervenants 2027 ({updates2027Count})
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
                const rowTone = gnFilter
                  ? isSpeForGn
                    ? "border-l-4 border-l-emerald-500 bg-emerald-50/40 dark:border-l-emerald-400 dark:bg-emerald-950/20"
                    : isExcludedForGn
                      ? "border-l-4 border-l-amber-500 bg-amber-50/40 dark:border-l-amber-400 dark:bg-amber-950/20"
                      : "border-l-4 border-l-slate-200 opacity-85 dark:border-l-slate-700"
                  : "";

                return (
                  <div key={act.code} className={`space-y-2.5 p-4 transition-colors ${rowTone}`}>
                    {/* Header row */}
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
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
                            title="Liste indicative inter_actes : cet intervenant n'est pas marqué comme attendu (1) pour cet acte dans v2027_fichier_associe_CSAR.xlsx"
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
                        {mods?.pp && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                            Pluri-pro
                          </span>
                        )}
                        {act.exclusions && act.exclusions.length > 0 && (
                          <span className="inline-flex items-center gap-1 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                            <Ban className="h-2.5 w-2.5" />
                            Excl. {act.exclusions.join(", ")}
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleExpand(act.code)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                      >
                        {isOpen ? (
                          <>
                            Réduire <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Fiche complète <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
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

      {/* Sub-tab 2: Modulateurs, Modalités, Extensions & Transcodage CSARR -> CSAR */}
      {sub === "modulateurs" && (
        <div className="space-y-4">
          {/* Transcodage modulateurs CSARR -> CSAR */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Table de transcodage des modulateurs CSARR → CSAR
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Source : <code className="font-mono">v2027_fichier_associe_CSAR.xlsx</code> (onglet{" "}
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
          <div className="grid gap-4 lg:grid-cols-2">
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
                        <div className="flex items-center gap-1.5">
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

          {/* Notions supprimées (Addendum 2 du Guide CSAR 2027) */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/70">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-700 dark:text-slate-200">
              <Info className="h-3.5 w-3.5 text-teal-600" />
              Notions CSARR supprimées dans le CSAR (Guide CSAR 2027, Addendum 2)
            </h3>
            <ul className="mt-2 grid gap-2 text-xs text-slate-700 dark:text-slate-300 sm:grid-cols-2">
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
          </div>
        </div>
      )}

      {/* Sub-tab 3: Repères PMSI 2027 */}
      {sub === "pmsi2027" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm dark:border-amber-800/70 dark:bg-amber-950/30">
            <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Semaine à cheval 2026–2027 (28 déc. 2026 → 3 janv. 2027)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-100/90">
              Double transmission obligatoire au <strong>M12 2026</strong> et au{" "}
              <strong>M1 2027</strong> pour tout séjour actif sur cette semaine (Notice
              ATIH-274-8-2026 p. 17) :
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-rose-700 dark:bg-slate-900 dark:text-rose-300">
                  R810 / R811
                </code>{" "}
                — HC absent en M12 2026 / M1 2027 (groupage en <strong>CM 90</strong>).
              </li>
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-rose-700 dark:bg-slate-900 dark:text-rose-300">
                  R808 / R809
                </code>{" "}
                — HTP absent en M12 2026 / M1 2027 (journées non transmises non valorisées).
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Évolutions CSAR 2027 — Accès rapides
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              7 actes bénéficient d’ajouts d’intervenants en 2027 (Notice technique ATIH-274-8-2026,
              Annexe 5, p. 26). Cliquez sur un code pour ouvrir sa fiche complète :
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {["05E02", "05S02", "10S04", "11E10", "11E12", "11E13", "11S13"].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => jumpToCode(code)}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 font-mono text-xs font-bold text-indigo-800 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200 dark:hover:bg-indigo-900"
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
