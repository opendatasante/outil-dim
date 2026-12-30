"use client";

import {
  AlertTriangle,
  Ban,
  Calculator,
  CalendarClock,
  ChevronDown,
  FileWarning,
  GitBranch,
  Info,
  Loader2,
  RotateCcw,
  Search,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  classifyHtpGr,
  computeCsarActUnitPoints,
  computeHcWeekdayDenominator,
  computeOccurrenceCount,
  evaluateActGnSpe,
  getHtpGrBands,
  parseIsoDateWeekday,
  WEEKDAY_OPTIONS,
  type WeekdayIndex,
} from "@/lib/csarLogic";
import {
  DEFAULT_PRESETS,
  SIM_LINES_KEY,
  SIM_MODE_KEY,
  SIM_PRESETS_KEY,
  SIM_STAY_DAYS_KEY,
  type SimLine,
  type SimPreset,
} from "@/lib/csarPresets";
import { normSearch } from "@/lib/normalize";
import type {
  CsarAct,
  CsarIntervenantRef,
  FgErrorItem,
  GlRuleRow,
  GnTestRow,
  GrThresholdRow,
} from "@/lib/pmsiExtras";
import { evaluateGlLevel } from "@/lib/pmsiLogic";
import { useLocalStorage } from "@/lib/useLocalStorage";

interface GmePayload {
  gnTests: GnTestRow[];
  grThresholds: GrThresholdRow[];
  glRules: GlRuleRow[];
  speActsCountByGn: Record<string, number>;
}

export function GmeHelperTab() {
  const [data, setData] = useState<GmePayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [gnQuery, setGnQuery] = useState("");
  const [selectedGn, setSelectedGn] = useState("0109");
  const [speRows, setSpeRows] = useState<CsarAct[]>([]);
  const [speLoading, setSpeLoading] = useState(false);
  const [intervenantsList, setIntervenantsList] = useState<CsarIntervenantRef[]>([]);
  const [speIntervenant, setSpeIntervenant] = useState("");
  const [speOnlyExpected, setSpeOnlyExpected] = useState(false);
  const [speOnlySpe, setSpeOnlySpe] = useState(true);
  const [speCollFilter, setSpeCollFilter] = useState<"" | "0" | "1" | "2">("");
  const speRefsLoadedRef = useRef(false);
  const speAbortRef = useRef<AbortController | null>(null);

  // AVQ / GL inputs
  const [grLetter, setGrLetter] = useState("S");
  const [age, setAge] = useState(65);
  const [habillage, setHabillage] = useState(3);
  const [deplacement, setDeplacement] = useState(3);
  const [alimentation, setAlimentation] = useState(2);
  const [continence, setContinence] = useState(2);
  const [comportement, setComportement] = useState(2);
  const [relation, setRelation] = useState(2);
  const [postChir, setPostChir] = useState(false);
  const [hasCma, setHasCma] = useState(false);
  const [showCmaInfo, setShowCmaInfo] = useState(false);

  // Estimation automatique du GR via presets CSAR du Simulateur
  const [allCsarActs, setAllCsarActs] = useState<CsarAct[]>([]);
  const [presets] = useLocalStorage<SimPreset[]>(SIM_PRESETS_KEY, DEFAULT_PRESETS);
  const [simLines] = useLocalStorage<SimLine[]>(SIM_LINES_KEY, []);
  const [simMode] = useLocalStorage<"hc" | "htp">(SIM_MODE_KEY, "hc");
  const [presetStayDays, setPresetStayDays] = useLocalStorage<number>(SIM_STAY_DAYS_KEY, 21);
  const [selectedPresetId, setSelectedPresetId] = useLocalStorage<string>("dim:gme:presetId", "");
  const [showRefineWeekdays, setShowRefineWeekdays] = useState(false);
  const [entryDate, setEntryDate] = useState("");
  const [entryWeekday, setEntryWeekday] = useState<WeekdayIndex | null>(null);

  // Erreurs FG (replié par défaut, chargement à la demande)
  const [showFgErrors, setShowFgErrors] = useState(false);
  const [fgQ, setFgQ] = useState("");
  const [fgSev, setFgSev] = useState<"all" | "blocking" | "nonblocking">("all");
  const [fgRows, setFgRows] = useState<FgErrorItem[]>([]);
  const [fgCounts, setFgCounts] = useState({ all: 0, blocking: 0, nonBlocking: 0 });
  const [fgLoading, setFgLoading] = useState(false);
  const fgAbortRef = useRef<AbortController | null>(null);

  const loadFg = useCallback(async () => {
    fgAbortRef.current?.abort();
    const ctrl = new AbortController();
    fgAbortRef.current = ctrl;
    setFgLoading(true);
    try {
      const sp = new URLSearchParams({ severity: fgSev });
      if (fgQ.trim()) sp.set("q", fgQ.trim());
      const res = await fetch(`/api/fg-errors?${sp.toString()}`, { signal: ctrl.signal });
      if (!res.ok) return;
      const json = await res.json();
      setFgRows(json.results || []);
      setFgCounts({
        all: json.allCount || 0,
        blocking: json.blockingCount || 0,
        nonBlocking: json.nonBlockingCount || 0,
      });
    } catch {
      // aborted
    } finally {
      if (!ctrl.signal.aborted) setFgLoading(false);
    }
  }, [fgQ, fgSev]);

  useEffect(() => {
    if (!showFgErrors) return;
    const t = setTimeout(() => void loadFg(), 150);
    return () => {
      clearTimeout(t);
      fgAbortRef.current?.abort();
    };
  }, [showFgErrors, loadFg]);

  useEffect(() => {
    let active = true;
    fetch("/api/gme-ref")
      .then((r) => r.json())
      .then((json: GmePayload) => {
        if (active) setData(json);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    fetch("/api/csar?refs=1")
      .then((r) => r.json())
      .then((json: { results?: CsarAct[]; intervenantsList?: CsarIntervenantRef[] }) => {
        if (!active) return;
        setAllCsarActs(json.results || []);
        if (json.intervenantsList) {
          speRefsLoadedRef.current = true;
          setIntervenantsList(json.intervenantsList);
        }
      })
      .catch(() => {
        // ignore
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedGn) return;
    speAbortRef.current?.abort();
    const ctrl = new AbortController();
    speAbortRef.current = ctrl;
    const withRefs = !speRefsLoadedRef.current;
    setSpeLoading(true);
    const sp = new URLSearchParams({ gn: selectedGn });
    if (speIntervenant) sp.set("intervenant", speIntervenant);
    if (speIntervenant && speOnlyExpected) sp.set("onlyExpected", "1");
    if (speCollFilter) sp.set("coll", speCollFilter);
    if (withRefs) sp.set("refs", "1");
    fetch(`/api/csar?${sp.toString()}`, { signal: ctrl.signal })
      .then((r) => r.json())
      .then((json: { results?: CsarAct[]; intervenantsList?: CsarIntervenantRef[] }) => {
        if (ctrl.signal.aborted) return;
        const all = json.results || [];
        setSpeRows(all);
        if (json.intervenantsList) {
          speRefsLoadedRef.current = true;
          setIntervenantsList(json.intervenantsList);
        }
      })
      .catch(() => {
        // aborted
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setSpeLoading(false);
      });
    return () => {
      ctrl.abort();
    };
  }, [selectedGn, speIntervenant, speOnlyExpected, speCollFilter]);

  const speSpecializedCount = useMemo(
    () =>
      speRows.filter(
        (act) => evaluateActGnSpe(act, selectedGn, speIntervenant, speCollFilter).specialized,
      ).length,
    [speRows, selectedGn, speIntervenant, speCollFilter],
  );

  const speExcludedCount = useMemo(
    () =>
      speRows.filter(
        (act) =>
          evaluateActGnSpe(act, selectedGn, speIntervenant, speCollFilter).excludedByIntervenant,
      ).length,
    [speRows, selectedGn, speIntervenant, speCollFilter],
  );

  const displayedSpeRows = useMemo(() => {
    if (!speOnlySpe) return speRows;
    return speRows.filter((act) => {
      const ev = evaluateActGnSpe(act, selectedGn, speIntervenant, speCollFilter);
      return ev.specialized || ev.excludedByIntervenant;
    });
  }, [speRows, speOnlySpe, selectedGn, speIntervenant, speCollFilter]);

  const filteredGns = useMemo(() => {
    if (!data) return [];
    const q = normSearch(gnQuery);
    if (!q) return data.grThresholds;
    return data.grThresholds.filter((g) => normSearch(`${g.gn} ${g.label}`).includes(q));
  }, [data, gnQuery]);

  const currentGrRow = useMemo(
    () => data?.grThresholds.find((g) => g.gn === selectedGn) || null,
    [data, selectedGn],
  );

  const currentGnTests = useMemo(
    () => (data?.gnTests || []).filter((t) => t.gn === selectedGn),
    [data, selectedGn],
  );

  const availableGlRules = useMemo(
    () => (data?.glRules || []).filter((r) => r.gr.startsWith(selectedGn)),
    [data, selectedGn],
  );

  const csarActMap = useMemo(() => {
    const m: Record<string, CsarAct> = {};
    for (const a of allCsarActs) m[a.code] = a;
    return m;
  }, [allCsarActs]);

  const activePresetInfo = useMemo<{ lines: SimLine[]; mode: "hc" | "htp" } | null>(() => {
    if (!selectedPresetId) return null;
    if (selectedPresetId === "__current__") {
      return simLines.length > 0 ? { lines: simLines, mode: simMode } : null;
    }
    const found = presets.find((p) => p.id === selectedPresetId);
    return found ? { lines: found.lines as SimLine[], mode: found.mode } : null;
  }, [selectedPresetId, simLines, simMode, presets]);

  const activePresetMode = activePresetInfo?.mode ?? null;

  const presetEstimate = useMemo(() => {
    if (!activePresetInfo || !currentGrRow || allCsarActs.length === 0) return null;
    let totalGlob = 0;
    let totalSpe = 0;
    for (const l of activePresetInfo.lines) {
      const act = csarActMap[l.code];
      if (!act) continue;
      const calc = computeCsarActUnitPoints({
        ponderations: act.ponderations,
        coll: l.coll,
        intervenant: l.intervenant,
        timeMod: l.timeMod,
        lieuMod: l.lieuMod,
        modsFlags: act.mods,
      });
      const occ = computeOccurrenceCount(l.freq, l.qty, presetStayDays);
      const pts = calc.totalUnit * occ;
      totalGlob += pts;
      const ev = evaluateActGnSpe(act, selectedGn, l.intervenant, l.coll);
      if (ev.specialized) totalSpe += pts;
    }

    if (activePresetInfo.mode === "htp") {
      const venues = Math.max(1, presetStayDays);
      const perVenueGlob = totalGlob / venues;
      const isPed = currentGrRow.htpPed && age < 18;
      const htpClass = isPed
        ? { code: "H" as const, label: "Réadaptation pédiatrique", tone: "sky" as const }
        : classifyHtpGr(currentGrRow, perVenueGlob);
      return {
        mode: "htp" as const,
        totalGlob,
        venues,
        perVenueGlob,
        htpClass,
      };
    }

    const weekdayDenom = computeHcWeekdayDenominator(presetStayDays, entryWeekday);
    const perDayGlob = totalGlob / weekdayDenom.days;
    const perDaySpe = totalSpe / weekdayDenom.days;

    const speSejourOk =
      currentGrRow.hcSeuilSejourSpe === null || totalSpe >= currentGrRow.hcSeuilSejourSpe;
    const speJourOk =
      currentGrRow.hcSeuilJourSpe === null || perDaySpe >= currentGrRow.hcSeuilJourSpe;
    const globSejourOk =
      currentGrRow.hcSeuilSejourGlob === null || totalGlob >= currentGrRow.hcSeuilSejourGlob;
    const globJourOk =
      currentGrRow.hcSeuilJourGlob === null || perDayGlob >= currentGrRow.hcSeuilJourGlob;

    const qualifiesSpe = currentGrRow.hcSpe && speSejourOk && speJourOk;
    const qualifiesGlob = currentGrRow.hcGlob && globSejourOk && globJourOk;

    let grLetterEst = "U";
    let grLabelEst = "Autres (U)";
    if (qualifiesSpe) {
      grLetterEst = "S";
      grLabelEst = "Spécialisé (S)";
    } else if (qualifiesGlob) {
      grLetterEst = "T";
      grLabelEst = "Global (T)";
    }

    const matchedRule = availableGlRules.find((r) => r.gr === `${selectedGn}${grLetterEst}`);
    return {
      mode: "hc" as const,
      totalGlob,
      totalSpe,
      perDayGlob,
      perDaySpe,
      weekdayDenom,
      grLetter: grLetterEst,
      grLabel: grLabelEst,
      ruleAvailable: Boolean(matchedRule),
    };
  }, [
    activePresetInfo,
    currentGrRow,
    allCsarActs.length,
    csarActMap,
    presetStayDays,
    entryWeekday,
    selectedGn,
    availableGlRules,
    age,
  ]);

  const effectiveGrLetter =
    presetEstimate?.mode === "hc" && presetEstimate.ruleAvailable
      ? presetEstimate.grLetter
      : grLetter;

  const activeGlRule = useMemo(() => {
    if (!availableGlRules.length) return null;
    return (
      availableGlRules.find((r) => r.gr === `${selectedGn}${effectiveGrLetter}`) ||
      availableGlRules[0]
    );
  }, [availableGlRules, selectedGn, effectiveGrLetter]);

  const phyScore = habillage + deplacement + alimentation + continence;
  const cogScore = comportement + relation;

  const glResult = useMemo(() => {
    if (!activeGlRule) return null;
    return evaluateGlLevel(activeGlRule, { age, phyScore, cogScore, postChir });
  }, [activeGlRule, age, phyScore, cogScore, postChir]);

  const previewGme = useMemo(() => {
    if (!activeGlRule || !glResult) return null;
    const isPalliatif = selectedGn === "2303";
    const severity = isPalliatif ? "1" : hasCma ? "2" : "1";
    return `${activeGlRule.gr}${glResult.level}${severity}`;
  }, [activeGlRule, glResult, hasCma, selectedGn]);

  const htpGmeEstimate = useMemo(() => {
    if (!currentGrRow) return null;
    const bands = getHtpGrBands(currentGrRow);
    const isIndiff = bands.length === 1 && bands[0].code === "L";

    if (currentGrRow.htpPed && age < 18) {
      return {
        gme: `${selectedGn}HA0`,
        label: "Réadaptation pédiatrique",
        tone: "sky" as const,
        note: "Âge < 18 ans (règle prioritaire HTP) · sans AVQ ni CMA",
        thresholds: null as string | null,
      };
    }

    if (presetEstimate?.mode === "htp") {
      return {
        gme: `${selectedGn}${presetEstimate.htpClass.code}A0`,
        label: presetEstimate.htpClass.label,
        tone: presetEstimate.htpClass.tone,
        note: `${presetEstimate.perVenueGlob.toFixed(1)} pts/venue`,
        thresholds: isIndiff
          ? "Groupe indifférencié (L), sans seuil de points."
          : `K < ${currentGrRow.htpSeuilBas} · J ≥ ${currentGrRow.htpSeuilBas} et < ${currentGrRow.htpSeuilHaut} · I ≥ ${currentGrRow.htpSeuilHaut} pts/venue`,
      };
    }

    if (isIndiff) {
      return {
        gme: `${selectedGn}LA0`,
        label: "Réadaptation indifférenciée",
        tone: "slate" as const,
        note: "Sans seuil de points · toujours A0 (sans AVQ ni CMA)",
        thresholds: null as string | null,
      };
    }

    return {
      gme: `${selectedGn}[I/J/K]A0`,
      label: "Selon intensité globale / venue",
      tone: "teal" as const,
      note: "Choisissez un preset HTP pour trancher · sans AVQ ni CMA",
      thresholds: `K < ${currentGrRow.htpSeuilBas} · J ≥ ${currentGrRow.htpSeuilBas} et < ${currentGrRow.htpSeuilHaut} · I ≥ ${currentGrRow.htpSeuilHaut} pts/venue`,
    };
  }, [currentGrRow, selectedGn, age, presetEstimate]);

  if (loading) {
    return (
      <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-12">
      {/* Left: GN selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
          <GitBranch className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          Groupes Nosologiques ({data?.grThresholds.length || 0})
        </h2>
        <div className="relative mt-2.5">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            value={gnQuery}
            onChange={(e) => setGnQuery(e.target.value)}
            placeholder="Filtrer GN (ex: 0109, AVC, 2303)…"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
          />
        </div>

        <div className="scrollbar-thin mt-3 max-h-[540px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {filteredGns.map((g) => {
            const active = g.gn === selectedGn;
            return (
              <button
                key={g.gn}
                type="button"
                onClick={() => setSelectedGn(g.gn)}
                className={`block w-full px-2.5 py-2 text-left text-xs transition ${active
                  ? "rounded-lg bg-teal-50 font-semibold text-teal-900 dark:bg-teal-950/60 dark:text-teal-200"
                  : "text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/60"
                  }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                    GN {g.gn}
                  </span>
                  {(data?.speActsCountByGn[g.gn] || 0) > 0 && (
                    <span className="text-[10px] text-slate-400">
                      {data?.speActsCountByGn[g.gn]} actes spé
                    </span>
                  )}
                </div>
                <p className="mt-0.5 line-clamp-2 font-normal text-slate-600 dark:text-slate-400">
                  {g.label}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: GR thresholds + AVQ/GL calculator */}
      <div className="space-y-4 lg:col-span-8">
        {currentGrRow && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="rounded bg-teal-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                  GN {currentGrRow.gn}
                </span>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {currentGrRow.label}
                </h3>
              </div>
              {currentGrRow.gn === "2303" && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Pas de niveau 2
                </span>
              )}
            </div>

            {/* Seuils GR */}
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Seuils GR — Hospitalisation complète (HC)
                </div>
                <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
                  <li>
                    Réad. spécialisée (S) :{" "}
                    <strong>
                      {currentGrRow.hcSpe
                        ? currentGrRow.hcSeuilSejourSpe
                          ? `≥ ${currentGrRow.hcSeuilSejourSpe} pts / séj. & ${currentGrRow.hcSeuilJourSpe} pts / j`
                          : "Oui (groupe unique)"
                        : "Non"}
                    </strong>
                  </li>
                  <li>
                    Réad. globale (T) :{" "}
                    <strong>
                      {currentGrRow.hcGlob
                        ? currentGrRow.hcSeuilSejourGlob
                          ? `≥ ${currentGrRow.hcSeuilSejourGlob} pts / séj. & ${currentGrRow.hcSeuilJourGlob} pts / j`
                          : "Oui"
                        : "Non"}
                    </strong>
                  </li>
                  <li>
                    Autre (U) : <strong>{currentGrRow.hcAutres ? "Oui" : "Non"}</strong> · Pédiatrie (P) :{" "}
                    <strong>{currentGrRow.hcPed ? "Oui" : "Non"}</strong>
                  </li>
                </ul>
                <p className="mt-1.5 border-t border-slate-200/80 pt-1.5 text-[11px] leading-snug text-slate-500 dark:border-slate-700/80 dark:text-slate-400">
                  Score R / j = actes ÷ jours de présence lun–ven (déf. 5j/7 ; actes du week-end inclus au numérateur).
                </p>
                {currentGrRow.hcComment && (
                  <p className="mt-1.5 rounded-lg border border-teal-200/80 bg-teal-50/70 px-2.5 py-1.5 text-[11px] leading-snug text-teal-900 dark:border-teal-800/70 dark:bg-teal-950/40 dark:text-teal-200">
                    {currentGrRow.hcComment}
                  </p>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Seuils GR — Hospitalisation à temps partiel (HTP)
                </div>
                {(() => {
                  const bands = getHtpGrBands(currentGrRow);
                  const isIndiff = bands.length === 1 && bands[0].code === "L";
                  return (
                    <div className="mt-1.5 space-y-2 text-slate-600 dark:text-slate-300">
                      {isIndiff ? (
                        <div>
                          Groupe indifférencié{" "}
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-800 dark:bg-slate-700 dark:text-slate-100">
                            L
                          </span>{" "}
                          — <strong>sans seuil de points</strong>
                        </div>
                      ) : (
                        <>
                          <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden="true">
                            <div className="h-full w-1/3 bg-slate-400 dark:bg-slate-500" />
                            <div className="h-full w-1/3 bg-sky-500 dark:bg-sky-400" />
                            <div className="h-full w-1/3 bg-emerald-500 dark:bg-emerald-400" />
                          </div>
                          <ul className="space-y-1">
                            {bands.map((b) => (
                              <li key={b.code} className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5">
                                  <span
                                    className={`inline-flex h-4 w-4 items-center justify-center rounded font-mono text-[10px] font-bold ${
                                      b.tone === "emerald"
                                        ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                                        : b.tone === "sky"
                                          ? "bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950"
                                          : "bg-slate-500 text-white dark:bg-slate-600"
                                    }`}
                                  >
                                    {b.code}
                                  </span>
                                  <span>{b.label}</span>
                                </span>
                                <strong className="font-mono text-[11px] text-slate-800 dark:text-slate-100">
                                  {b.rangeText}
                                </strong>
                              </li>
                            ))}
                          </ul>
                          <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                            Score R globale / j = tous les actes CSAR(R) / CCAM de la semaine ÷ nb de
                            jours (lun–ven), spécialisés ou non.
                          </p>
                        </>
                      )}
                      <div className="border-t border-slate-200/80 pt-1.5 text-[11px] dark:border-slate-700/80">
                        Pédiatrie (H, &lt; 18 ans) :{" "}
                        <strong>{currentGrRow.htpPed ? "Oui (prioritaire)" : "Non"}</strong>
                      </div>
                    </div>
                  );
                })()}
              </div>
            </div>

            {currentGnTests.length > 0 && (
              <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/40 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/30">
                <div className="mb-1.5 font-semibold text-slate-700 dark:text-slate-200">
                  Critères d’entrée dans le GN ({currentGnTests.length} test(s))
                </div>
                <ul className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {currentGnTests.map((t, i) => (
                    <li key={`${t.gn}-${t.order}-${i}`}>
                      • {t.test1}
                      {t.test2 ? ` ET ${t.test2}` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        {/* Calculateur AVQ / GL */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Calculator className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Calculateur AVQ &amp; Niveau de lourdeur (GL)
            </h3>
            {availableGlRules.length > 0 && (
              <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5 text-xs font-semibold dark:bg-slate-800">
                {availableGlRules.map((r) => {
                  const letter = r.gr.slice(4);
                  const active = activeGlRule?.gr === r.gr;
                  return (
                    <button
                      key={r.gr}
                      type="button"
                      onClick={() => {
                        setSelectedPresetId("");
                        setGrLetter(letter);
                      }}
                      className={`rounded-md px-2.5 py-1 font-mono transition ${active
                        ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                        : "text-slate-600 dark:text-slate-300"
                        }`}
                    >
                      {r.gr}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs text-slate-700 dark:text-slate-300">
              <span className="font-semibold">Âge (ans)</span>
              <input
                type="number"
                min={0}
                max={120}
                value={age}
                onChange={(e) => setAge(Math.max(0, Math.min(120, Number(e.target.value) || 0)))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </label>

            {[
              ["Habillage", habillage, setHabillage],
              ["Déplacement", deplacement, setDeplacement],
              ["Alimentation", alimentation, setAlimentation],
              ["Continence", continence, setContinence],
              ["Comportement", comportement, setComportement],
              ["Relation", relation, setRelation],
            ].map(([lbl, val, setter]) => (
              <label key={lbl as string} className="text-xs text-slate-700 dark:text-slate-300">
                <span className="font-semibold">{lbl as string} (1–4)</span>
                <select
                  value={val as number}
                  onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value={1}>1 · Autonome</option>
                  <option value={2}>2 · Supervision</option>
                  <option value={3}>3 · Aide partielle</option>
                  <option value={4}>4 · Aide totale</option>
                </select>
              </label>
            ))}

            <div className="flex flex-col justify-end gap-1.5">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={postChir}
                  onChange={(e) => setPostChir(e.target.checked)}
                  className="accent-teal-600"
                />
                Post-chir. ≤ 90 j
              </label>
              <div className="flex items-center gap-1.5">
                <label
                  className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                    selectedGn === "2303"
                      ? "cursor-not-allowed text-slate-400 dark:text-slate-500"
                      : "cursor-pointer text-slate-700 dark:text-slate-300"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedGn === "2303" ? false : hasCma}
                    disabled={selectedGn === "2303"}
                    onChange={(e) => setHasCma(e.target.checked)}
                    className="accent-teal-600 disabled:opacity-50"
                  />
                  <span>
                    CMA active (niv. 2)
                    {selectedGn === "2303" ? " — N/A" : ""}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowCmaInfo((v) => !v)}
                  aria-expanded={showCmaInfo}
                  aria-label="Critères de CMA active et sévérité niveau 2"
                  title="Afficher les critères CMA active (sévérité niveau 2)"
                  className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full transition ${
                    showCmaInfo
                      ? "bg-teal-100 text-teal-800 dark:bg-teal-900/70 dark:text-teal-200"
                      : "text-slate-400 hover:bg-slate-100 hover:text-teal-700 dark:hover:bg-slate-800 dark:hover:text-teal-300"
                  }`}
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {showCmaInfo && (
            <div className="mt-3 rounded-xl border border-teal-200/80 bg-teal-50/50 p-3 text-xs text-slate-700 dark:border-teal-800/60 dark:bg-teal-950/30 dark:text-slate-300">
              <div className="flex items-start justify-between gap-2">
                <div className="font-semibold text-teal-900 dark:text-teal-200">
                  CMA active — Niveau de sévérité 2 (7ᵉ caractère du GME)
                </div>
                <button
                  type="button"
                  aria-label="Fermer les critères CMA"
                  onClick={() => setShowCmaInfo(false)}
                  className="rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="mt-1 text-[11px] leading-snug">
                En <strong>HC</strong>, le 7ᵉ caractère du GME vaut <strong>1</strong> sans CMA active et{" "}
                <strong>2</strong> si au moins une CMA active est validée (en <strong>HTP</strong>, il
                reste toujours à <strong>0</strong>). Pour passer en niveau <strong>2</strong>, ces
                conditions sont cumulatives :
              </p>
              <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-snug">
                <li>
                  <strong>Hospitalisation complète (HC)</strong> dans un GN ouvert au niveau 2 (91/92 GN ;
                  seul le <strong>GN 2303 · Soins palliatifs</strong> n’a pas de niveau 2).
                </li>
                <li>
                  <strong>Au moins 1 marqueur de sévérité</strong> : un <strong>DAS CIM-10</strong>{" "}
                  inscrit dans la liste officielle des <strong>794 CMA SMR</strong>, ou l’un des{" "}
                  <strong>21 actes CCAM marqueurs</strong> (liste <code>9100</code>, ex.{" "}
                  <code className="font-mono">EBLA003</code>, <code className="font-mono">EPLF002</code>,{" "}
                  <code className="font-mono">FELF004</code>).
                </li>
                <li>
                  <strong>Absence d’exclusion</strong> : la CMA ne doit pas figurer dans une liste
                  d’exclusion liée à la <strong>MMP</strong> (ou à l’<strong>AE</strong>) du séjour.
                </li>
                <li>
                  <strong>Pas d’effet cumulatif</strong> : une seule CMA active suffit pour passer au
                  niveau 2 (plusieurs CMA ne font pas monter au-delà).
                </li>
              </ul>
              <p className="mt-2 border-t border-teal-200/70 pt-1.5 text-[11px] text-slate-600 dark:border-teal-800/50 dark:text-slate-400">
                Pour vérifier un séjour réel (MMP, AE, DAS et actes CCAM), utilisez l’onglet{" "}
                <strong>CIM-10 → Vérificateur CMA</strong>.
              </p>
            </div>
          )}

          {/* Estimation automatique du GR via preset CSAR */}
          <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700/80 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-end gap-3">
              <label className="min-w-[220px] flex-1 text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1 font-semibold">
                  <Sparkles className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                  Estimer le GR avec un preset CSAR (optionnel)
                </span>
                <select
                  value={selectedPresetId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedPresetId(val);
                    const found = presets.find((p) => p.id === val);
                    if (found) setPresetStayDays(found.stayDays);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                    Aucun (choix manuel {availableGlRules.map((r) => r.gr.slice(4)).join(" / ") || "S / T / U"})
                  </option>
                  {simLines.length > 0 && (
                    <option
                      value="__current__"
                      className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                    >
                      Simulation en cours · {simMode.toUpperCase()} ({simLines.length} acte(s))
                    </option>
                  )}
                  {presets.map((p) => (
                    <option
                      key={p.id}
                      value={p.id}
                      className="bg-white text-slate-900 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {p.name} · {p.mode.toUpperCase()} ({p.lines.length} acte(s) · déf. {p.stayDays} j)
                    </option>
                  ))}
                </select>
              </label>

              {selectedPresetId && (
                <>
                  <label className="text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">
                      {activePresetMode === "htp" ? "Venues HTP" : "Durée séjour (j)"}
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={365}
                      value={presetStayDays}
                      onChange={(e) => setPresetStayDays(Math.max(1, Number(e.target.value) || 1))}
                      className="mt-1 block w-20 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  {activePresetMode === "hc" && (
                    <button
                      type="button"
                      aria-expanded={showRefineWeekdays}
                      onClick={() => setShowRefineWeekdays((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition ${
                        entryWeekday !== null || showRefineWeekdays
                          ? "border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      <CalendarClock className="h-3.5 w-3.5" />
                      {entryWeekday !== null
                        ? `Entrée : ${WEEKDAY_OPTIONS.find((w) => w.value === entryWeekday)?.short}`
                        : "Affiner lun–ven"}
                    </button>
                  )}
                </>
              )}
            </div>

            {selectedPresetId && activePresetMode === "hc" && showRefineWeekdays && (
              <div className="flex flex-wrap items-end gap-3 rounded-lg border border-slate-200/80 bg-white p-2.5 text-[11px] dark:border-slate-700/80 dark:bg-slate-900/70">
                <label className="text-slate-700 dark:text-slate-300">
                  <span className="block font-semibold">Date d’entrée (optionnel)</span>
                  <input
                    type="date"
                    aria-label="Date d’entrée"
                    value={entryDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEntryDate(val);
                      setEntryWeekday(val ? parseIsoDateWeekday(val) : null);
                    }}
                    className="mt-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </label>
                <div className="space-y-1">
                  <span className="block font-semibold text-slate-700 dark:text-slate-300">
                    ou jour d’entrée
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {WEEKDAY_OPTIONS.map((w) => {
                      const active = entryWeekday === w.value;
                      return (
                        <button
                          key={w.value}
                          type="button"
                          onClick={() => {
                            setEntryDate("");
                            setEntryWeekday(w.value);
                          }}
                          className={`rounded-md border px-2 py-1 font-semibold transition ${
                            active
                              ? "border-teal-500 bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                          }`}
                        >
                          {w.short}
                        </button>
                      );
                    })}
                    {entryWeekday !== null && (
                      <button
                        type="button"
                        onClick={() => {
                          setEntryDate("");
                          setEntryWeekday(null);
                        }}
                        className="rounded-md border border-slate-200 bg-white px-2 py-1 text-slate-500 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                      >
                        Déf. 5j/7
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {presetEstimate && presetEstimate.mode === "hc" && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-[11px] dark:border-slate-700/80">
                <div className="space-y-0.5 text-slate-700 dark:text-slate-300">
                  <div>
                    Global :{" "}
                    <strong className="font-mono text-sky-700 dark:text-sky-300">
                      {Math.round(presetEstimate.totalGlob)} pts
                    </strong>{" "}
                    ({presetEstimate.perDayGlob.toFixed(1)}/j) · Spé. GN {selectedGn} :{" "}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-300">
                      {Math.round(presetEstimate.totalSpe)} pts
                    </strong>{" "}
                    ({presetEstimate.perDaySpe.toFixed(1)}/j)
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    {presetEstimate.weekdayDenom.usedWeekendFallback
                      ? `Base : ${presetEstimate.weekdayDenom.days} j week-end (repli ATIH — 0 j lun–ven)`
                      : presetEstimate.weekdayDenom.isExact
                        ? `Base exacte : ${presetEstimate.weekdayDenom.days} j lun–ven (${
                            entryDate
                              ? `entrée ${entryDate.split("-").reverse().join("/")}`
                              : `entrée ${WEEKDAY_OPTIONS.find((w) => w.value === entryWeekday)?.label.toLowerCase()}`
                          })`
                        : `Base estimée : ${presetEstimate.weekdayDenom.days} j lun–ven (5j/7)`}
                  </div>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                    presetEstimate.grLetter === "S"
                      ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                      : presetEstimate.grLetter === "T"
                        ? "bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950"
                        : "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100"
                  }`}
                >
                  GR HC : {selectedGn}
                  {presetEstimate.grLetter} · {presetEstimate.grLabel}
                </span>
              </div>
            )}

            {presetEstimate && presetEstimate.mode === "htp" && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-[11px] dark:border-slate-700/80">
                <div className="space-y-0.5 text-slate-700 dark:text-slate-300">
                  <div>
                    Global :{" "}
                    <strong className="font-mono text-sky-700 dark:text-sky-300">
                      {Math.round(presetEstimate.totalGlob)} pts
                    </strong>{" "}
                    ({presetEstimate.perVenueGlob.toFixed(1)} pts/venue)
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400">
                    Base : {presetEstimate.venues} venue(s) HTP (score global uniquement, pas de 5j/7)
                  </div>
                </div>
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-bold ${
                    presetEstimate.htpClass.tone === "emerald"
                      ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                      : presetEstimate.htpClass.tone === "sky"
                        ? "bg-sky-600 text-white dark:bg-sky-500 dark:text-slate-950"
                        : "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100"
                  }`}
                >
                  GR HTP : {selectedGn}
                  {presetEstimate.htpClass.code} · {presetEstimate.htpClass.label}
                </span>
              </div>
            )}
          </div>

          {(glResult || htpGmeEstimate) && (
            <div className="mt-4 grid gap-3 md:grid-cols-12">
              {glResult && (
                <div
                  className={`rounded-xl border p-4 transition-colors md:col-span-7 ${
                    activePresetMode === "htp"
                      ? "border-slate-200/90 bg-slate-100/70 opacity-60 dark:border-slate-700/70 dark:bg-slate-800/40"
                      : glResult.notApplicable
                        ? "border-slate-300 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-800/60"
                        : "border-teal-200 bg-teal-50/70 dark:border-teal-800/70 dark:bg-teal-950/40"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div
                        className={`text-xs ${
                          activePresetMode === "htp" || glResult.notApplicable
                            ? "text-slate-500 dark:text-slate-400"
                            : "text-teal-800 dark:text-teal-300"
                        }`}
                      >
                        Dépendance phy. : <strong className="font-mono">{phyScore}/16</strong> · Cogn. :{" "}
                        <strong className="font-mono">{cogScore}/8</strong>
                        {glResult.isCombined && (
                          <span className="ml-1.5 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                            Combinée âge × phy
                          </span>
                        )}
                        {glResult.notApplicable && (
                          <span className="ml-1.5 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            <AlertTriangle className="h-3 w-3" />
                            Non applicable
                          </span>
                        )}
                      </div>
                      <ul
                        className={`mt-1.5 space-y-0.5 text-xs ${
                          activePresetMode === "htp"
                            ? "text-slate-500 dark:text-slate-400"
                            : glResult.notApplicable
                              ? "text-slate-600 dark:text-slate-300"
                              : "text-slate-700 dark:text-slate-200"
                        }`}
                      >
                        {glResult.reasons.map((r, i) => (
                          <li key={i}>• {r}</li>
                        ))}
                      </ul>
                      {activePresetMode === "htp" && (
                        <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                          Preset HTP sélectionné (non concerné par l’AVQ/CMA).
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className={`text-[10px] font-semibold uppercase ${
                          activePresetMode === "htp" || glResult.notApplicable
                            ? "text-slate-500 dark:text-slate-400"
                            : "text-teal-700 dark:text-teal-300"
                        }`}
                      >
                        {glResult.notApplicable ? "Non applicable" : "GME estimé (HC)"}
                      </div>
                      <div
                        className={`font-mono text-2xl font-bold ${
                          activePresetMode === "htp"
                            ? "text-slate-500 dark:text-slate-400"
                            : glResult.notApplicable
                              ? "text-slate-400 line-through dark:text-slate-500"
                              : "text-teal-900 dark:text-teal-100"
                        }`}
                      >
                        {previewGme}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {htpGmeEstimate && (
                <div
                  className={`rounded-xl border p-4 transition-colors ${
                    glResult ? "md:col-span-5" : "md:col-span-12"
                  } ${
                    activePresetMode === "hc"
                      ? "border-slate-200/90 bg-slate-100/70 opacity-60 dark:border-slate-700/70 dark:bg-slate-800/40"
                      : htpGmeEstimate.tone === "emerald"
                        ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-800/70 dark:bg-emerald-950/40"
                        : htpGmeEstimate.tone === "sky"
                          ? "border-sky-200 bg-sky-50/70 dark:border-sky-800/70 dark:bg-sky-950/40"
                          : htpGmeEstimate.tone === "slate"
                            ? "border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/50"
                            : "border-teal-200 bg-teal-50/50 dark:border-teal-800/60 dark:bg-teal-950/30"
                  }`}
                >
                  <div className="flex flex-col justify-between gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-[10px] font-semibold uppercase ${
                          activePresetMode === "hc"
                            ? "text-slate-500 dark:text-slate-400"
                            : "text-slate-600 dark:text-slate-300"
                        }`}
                      >
                        GME estimé (HTP)
                      </span>
                      {activePresetMode === "hc" && (
                        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                          Preset HC actif
                        </span>
                      )}
                    </div>
                    <div
                      className={`font-mono text-xl font-bold tracking-tight ${
                        activePresetMode === "hc"
                          ? "text-slate-500 dark:text-slate-400"
                          : "text-slate-900 dark:text-white"
                      }`}
                    >
                      {htpGmeEstimate.gme}
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        activePresetMode === "hc"
                          ? "text-slate-500 dark:text-slate-400"
                          : "text-slate-700 dark:text-slate-200"
                      }`}
                    >
                      {htpGmeEstimate.label}
                    </div>
                    {htpGmeEstimate.thresholds && (
                      <div className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                        {htpGmeEstimate.thresholds}
                      </div>
                    )}
                    <div className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
                      {htpGmeEstimate.note}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Actes CSAR du GN */}
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Actes CSAR du GN {selectedGn}{" "}
              <span className="text-slate-800 dark:text-slate-100">({displayedSpeRows.length})</span>
              {speSpecializedCount > 0 && (
                <span className="ml-1.5 text-[11px] font-medium normal-case text-emerald-700 dark:text-emerald-300">
                  · {speSpecializedCount} spé.
                </span>
              )}
              {speExcludedCount > 0 && (
                <span className="ml-1.5 text-[11px] font-medium normal-case text-amber-700 dark:text-amber-300">
                  · {speExcludedCount} exclu(s) int. {speIntervenant}
                </span>
              )}
            </h3>
            {(speIntervenant || speCollFilter || speOnlyExpected || !speOnlySpe) && (
              <button
                type="button"
                onClick={() => {
                  setSpeIntervenant("");
                  setSpeOnlyExpected(false);
                  setSpeOnlySpe(true);
                  setSpeCollFilter("");
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                <RotateCcw className="h-3 w-3" />
                Réinitialiser
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex min-w-[220px] flex-1 items-center gap-1.5">
              <Users className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <select
                aria-label="Filtrer les actes spécialisés par intervenant"
                value={speIntervenant}
                onChange={(e) => {
                  const val = e.target.value;
                  setSpeIntervenant(val);
                  if (!val) setSpeOnlyExpected(false);
                }}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              >
                <option value="" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                  Tous les intervenants ({intervenantsList.length || 34})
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

            <div className="inline-flex items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50/70 px-2 py-1 text-xs dark:border-sky-800/70 dark:bg-sky-950/50">
              <label
                htmlFor="gme-spe-coll"
                className="font-semibold text-sky-800 dark:text-sky-200"
              >
                acte_coll :
              </label>
              <select
                id="gme-spe-coll"
                value={speCollFilter}
                onChange={(e) => setSpeCollFilter(e.target.value as "" | "0" | "1" | "2")}
                className="rounded-md border border-sky-200/80 bg-white px-1.5 py-0.5 text-xs font-medium text-slate-900 focus:border-teal-500 focus:outline-none dark:border-sky-700/80 dark:bg-slate-800 dark:text-slate-100"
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

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-200">
              <input
                type="checkbox"
                checked={speOnlySpe}
                onChange={(e) => setSpeOnlySpe(e.target.checked)}
                className="accent-emerald-600"
              />
              Spécialisés uniquement
            </label>

            {speIntervenant && (
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/70 px-2.5 py-1.5 text-xs font-semibold text-teal-800 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-200">
                <input
                  type="checkbox"
                  checked={speOnlyExpected}
                  onChange={(e) => setSpeOnlyExpected(e.target.checked)}
                  className="accent-teal-600"
                />
                Attendus (inter_actes) uniquement
              </label>
            )}
          </div>

          {speLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
          ) : displayedSpeRows.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {speIntervenant || speCollFilter
                ? "Aucun acte CSAR ne correspond à ces filtres pour ce GN."
                : "Aucune liste spécialisée distincte pour ce GN (groupe spécialisé unique ou hors liste). Décochez « Spécialisés uniquement » pour afficher tous les actes CSAR."}
            </p>
          ) : (
            <div className="scrollbar-thin max-h-64 space-y-1.5 overflow-y-auto text-xs">
              {displayedSpeRows.map((act) => {
                const ev = evaluateActGnSpe(act, selectedGn, speIntervenant, speCollFilter);
                const isExcluded = ev.excludedByIntervenant;
                const isSpecialized = ev.specialized;
                const isOutOfExpected =
                  Boolean(speIntervenant) && !act.intervenants.includes(speIntervenant);
                return (
                  <div
                    key={act.code}
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 ${
                      isExcluded
                        ? "border-amber-200 bg-amber-50/60 dark:border-amber-800/60 dark:bg-amber-950/30"
                        : isSpecialized
                          ? "border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-800/50 dark:bg-emerald-950/20"
                          : "border-slate-200/80 bg-slate-50/60 opacity-85 dark:border-slate-800 dark:bg-slate-800/40"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <span className="mr-1.5 font-mono font-bold text-slate-900 dark:text-slate-100">
                        {act.code}
                      </span>
                      <span className="text-slate-700 dark:text-slate-200">{act.label}</span>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1 text-[10px]">
                      {isExcluded ? (
                        <span
                          title={`Exception sans_objet pour l'intervenant ${speIntervenant} sur le GN ${selectedGn}`}
                          className="inline-flex items-center gap-1 rounded bg-amber-500 px-1.5 py-0.5 font-bold text-slate-950 dark:bg-amber-400"
                        >
                          <Ban className="h-2.5 w-2.5" />
                          Exclu int. {speIntervenant}
                        </span>
                      ) : isSpecialized ? (
                        <span
                          title={
                            ev.matchedLists.length
                              ? `Liste(s) : ${ev.matchedLists.join(", ")}`
                              : undefined
                          }
                          className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 font-bold text-white dark:bg-emerald-500 dark:text-slate-950"
                        >
                          <Sparkles className="h-2.5 w-2.5" />
                          Spé.
                        </span>
                      ) : (
                        <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                          Non spé.
                        </span>
                      )}
                      {isOutOfExpected && (
                        <span className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Hors inter_actes
                        </span>
                      )}
                      <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {act.coll === "1" ? "1 · Coll." : act.coll === "2" ? "2 · Ind./Coll." : "0 · Ind."}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Erreurs FG (replié par défaut) */}
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setShowFgErrors((v) => !v)}
            aria-expanded={showFgErrors}
            className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
          >
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <FileWarning className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Codes erreurs FG {fgCounts.all > 0 ? `(${fgCounts.all})` : ""}
            </h3>
            <ChevronDown
              className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${showFgErrors ? "rotate-180" : ""}`}
            />
          </button>

          {showFgErrors && (
            <div className="space-y-3 border-t border-slate-100 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    value={fgQ}
                    onChange={(e) => setFgQ(e.target.value)}
                    placeholder="Rechercher un code erreur FG (ex: 130, 154, 300) ou un motif…"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-800"
                  />
                  {fgQ && (
                    <button
                      aria-label="Effacer la recherche d'erreurs FG"
                      onClick={() => setFgQ("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-semibold dark:bg-slate-800">
                  {(
                    [
                      ["all", `Toutes (${fgCounts.all})`],
                      ["blocking", `Bloquantes (${fgCounts.blocking})`],
                      ["nonblocking", `Non-bloquant (${fgCounts.nonBlocking})`],
                    ] as const
                  ).map(([k, lbl]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => setFgSev(k)}
                      className={`rounded-md px-2 py-1 transition ${fgSev === k
                        ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                        : "text-slate-600 dark:text-slate-300"
                        }`}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800">
                <div className="flex items-center justify-between border-b border-slate-100 px-3 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    <strong className="text-slate-800 dark:text-slate-100">{fgRows.length}</strong> code(s)
                    erreur · source <code>FG_erreurs.TXT</code>
                  </span>
                  {fgLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
                </div>
                <div className="scrollbar-thin max-h-[360px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
                  {fgRows.map((err) => (
                    <div
                      key={`${err.code}-${err.label}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="w-11 rounded bg-slate-100 px-1.5 py-0.5 text-center font-mono font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                          {err.code}
                        </span>
                        <span className="text-slate-700 dark:text-slate-200">{err.label}</span>
                      </div>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${err.blocking
                          ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                          }`}
                      >
                        {err.severity}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
        {/* Semaine à cheval 2026-2027 */}
        <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 shadow-sm dark:border-amber-800/70 dark:bg-amber-950/30">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-900 dark:text-amber-200">
            <CalendarClock className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
            Semaine à cheval 2026–2027 (28 déc. 2026 → 3 janv. 2027)
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-100/90">
            Double transmission obligatoire au <strong>M12 2026</strong> et au{" "}
            <strong>M1 2027</strong> pour tout séjour actif sur cette semaine (Notice
            ATIH-274-8-2026 p. 17) :
          </p>
          <ul className="mt-2 space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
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
      </div>
    </div>
  );
}
