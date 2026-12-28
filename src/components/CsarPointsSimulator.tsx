"use client";

import {
  AlertTriangle,
  Ban,
  Bookmark,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Info,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  computeCsarActUnitPoints,
  computeOccurrenceCount,
  evaluateActGnSpe,
  LIEU_MOD_OPTIONS,
  TIME_MOD_OPTIONS,
  type CsarFreq,
  type CsarLieuMod,
  type CsarTimeMod,
} from "@/lib/csarLogic";
import { normSearch } from "@/lib/normalize";
import type { CsarAct, CsarIntervenantRef, GrThresholdRow } from "@/lib/pmsiExtras";
import { useLocalStorage } from "@/lib/useLocalStorage";

interface SimLine {
  id: string;
  code: string;
  intervenant: string;
  coll: "0" | "1";
  timeMod: CsarTimeMod;
  lieuMod: CsarLieuMod;
  qty: number;
  freq: CsarFreq;
}

interface SimPreset {
  id: string;
  name: string;
  mode: "hc" | "htp";
  stayDays: number;
  selectedGn: string;
  lines: Omit<SimLine, "id">[];
}

const DEFAULT_PRESETS: SimPreset[] = [
  {
    id: "preset-avc",
    name: "AVC · 21 j",
    mode: "hc",
    stayDays: 21,
    selectedGn: "0147",
    lines: [
      { code: "07E04", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "07S06", intervenant: "22", coll: "0", timeMod: "T1", lieuMod: "", qty: 5, freq: "week" },
      { code: "01E01", intervenant: "24", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "11S01", intervenant: "27", coll: "0", timeMod: "", lieuMod: "", qty: 3, freq: "week" },
      { code: "07S08", intervenant: "70", coll: "1", timeMod: "", lieuMod: "", qty: 2, freq: "week" },
    ],
  },
  {
    id: "preset-ortho",
    name: "Ortho hanche · 21 j",
    mode: "hc",
    stayDays: 21,
    selectedGn: "0840",
    lines: [
      { code: "07E03", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "07S03", intervenant: "22", coll: "0", timeMod: "T0", lieuMod: "", qty: 5, freq: "week" },
      { code: "07S07", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 5, freq: "week" },
      { code: "11S01", intervenant: "27", coll: "0", timeMod: "", lieuMod: "", qty: 2, freq: "week" },
    ],
  },
  {
    id: "preset-neuro",
    name: "Neuro · 28 j",
    mode: "hc",
    stayDays: 28,
    selectedGn: "0109",
    lines: [
      { code: "07E04", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "07S06", intervenant: "22", coll: "0", timeMod: "T1", lieuMod: "", qty: 5, freq: "week" },
      { code: "01E01", intervenant: "33", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "01S01", intervenant: "24", coll: "0", timeMod: "", lieuMod: "", qty: 3, freq: "week" },
      { code: "11S01", intervenant: "27", coll: "0", timeMod: "", lieuMod: "", qty: 3, freq: "week" },
    ],
  },
];

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function fmtNum(v: number, digits = 0): string {
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(v);
}

export function CsarPointsSimulator() {
  const [acts, setActs] = useState<CsarAct[]>([]);
  const [intervenants, setIntervenants] = useState<CsarIntervenantRef[]>([]);
  const [grRows, setGrRows] = useState<GrThresholdRow[]>([]);
  const [loading, setLoading] = useState(true);

  // Paramètres globaux du séjour (persistés dans localStorage)
  const [mode, setMode] = useLocalStorage<"hc" | "htp">("dim:csar:sim:mode", "hc");
  const [stayDays, setStayDays] = useLocalStorage<number>("dim:csar:sim:stayDays", 21);
  const [selectedGn, setSelectedGn] = useLocalStorage<string>("dim:csar:sim:gn", "0147");
  const [showGuide, setShowGuide] = useState(false);

  // Lignes persistées + presets utilisateur
  const [actSearch, setActSearch] = useState("");
  const [lines, setLines] = useLocalStorage<SimLine[]>("dim:csar:sim:lines", []);
  const [presets, setPresets] = useLocalStorage<SimPreset[]>(
    "dim:csar:sim:presets",
    DEFAULT_PRESETS,
  );
  const [activePresetId, setActivePresetId] = useLocalStorage<string | null>(
    "dim:csar:sim:activePreset",
    null,
  );
  const [newPresetName, setNewPresetName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [flashMsg, setFlashMsg] = useState<string | null>(null);

  const showFlash = (msg: string) => {
    setFlashMsg(msg);
    setTimeout(() => {
      setFlashMsg((curr) => (curr === msg ? null : curr));
    }, 2200);
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      fetch("/api/csar?refs=1").then((r) => r.json()),
      fetch("/api/gme-ref").then((r) => r.json()),
    ])
      .then(([csarJson, gmeJson]) => {
        if (!active) return;
        setActs(csarJson.results || []);
        setIntervenants(csarJson.intervenantsList || []);
        setGrRows(gmeJson.grThresholds || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const actMap = useMemo(() => {
    const m: Record<string, CsarAct> = {};
    for (const a of acts) m[a.code] = a;
    return m;
  }, [acts]);

  const intervenantLabelMap = useMemo(() => {
    const m: Record<string, string> = {};
    for (const it of intervenants) m[it.code] = it.label;
    return m;
  }, [intervenants]);

  const currentGr = useMemo(
    () => grRows.find((g) => g.gn === selectedGn) || null,
    [grRows, selectedGn],
  );

  const searchMatches = useMemo(() => {
    const q = normSearch(actSearch.trim());
    if (!q) return [];
    const tokens = q.split(/\s+/).filter(Boolean);
    return acts
      .filter((a) => {
        const hay = normSearch(`${a.code} ${a.label}`);
        return tokens.every((t) => hay.includes(t));
      })
      .slice(0, 12);
  }, [acts, actSearch]);

  const addAct = (act: CsarAct) => {
    const defaultColl: "0" | "1" = act.coll === "1" ? "1" : "0";
    const defaultInt =
      act.intervenants.length > 0
        ? act.intervenants[0]
        : act.ponderations[0]?.intervenant || "00";
    setLines((prev) => [
      ...prev,
      {
        id: makeId(),
        code: act.code,
        intervenant: defaultInt,
        coll: defaultColl,
        timeMod: "",
        lieuMod: "",
        qty: 1,
        freq: act.type === "E" || act.type === "M" ? "total" : "week",
      },
    ]);
    setActSearch("");
  };

  const updateLine = (id: string, patch: Partial<SimLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const removeLine = (id: string) => {
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const loadPreset = (preset: SimPreset) => {
    setMode(preset.mode);
    setStayDays(preset.stayDays);
    setSelectedGn(preset.selectedGn);
    setLines(preset.lines.map((l) => ({ ...l, id: makeId() })));
    setActivePresetId(preset.id);
    showFlash(`Preset « ${preset.name} » chargé`);
  };

  const saveNewPreset = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    const id = `preset-${makeId()}`;
    const preset: SimPreset = {
      id,
      name: trimmed,
      mode,
      stayDays,
      selectedGn,
      lines: lines.map(({ id: _id, ...rest }) => rest),
    };
    setPresets((prev) => [...prev, preset]);
    setActivePresetId(id);
    setNewPresetName("");
    showFlash(`Preset « ${trimmed} » enregistré`);
  };

  const updateActivePreset = () => {
    if (!activePresetId) return;
    const target = presets.find((p) => p.id === activePresetId);
    if (!target) return;
    setPresets((prev) =>
      prev.map((p) =>
        p.id === activePresetId
          ? {
              ...p,
              mode,
              stayDays,
              selectedGn,
              lines: lines.map(({ id: _id, ...rest }) => rest),
            }
          : p,
      ),
    );
    showFlash(`Preset « ${target.name} » mis à jour`);
  };

  const deletePreset = (id: string) => {
    const target = presets.find((p) => p.id === id);
    setPresets((prev) => prev.filter((p) => p.id !== id));
    if (activePresetId === id) setActivePresetId(null);
    if (target) showFlash(`Preset « ${target.name} » supprimé`);
  };

  const commitRename = (id: string) => {
    const trimmed = renameValue.trim();
    if (trimmed) {
      setPresets((prev) => prev.map((p) => (p.id === id ? { ...p, name: trimmed } : p)));
      showFlash(`Preset renommé en « ${trimmed} »`);
    }
    setRenamingId(null);
    setRenameValue("");
  };

  // Calculs détaillés ligne par ligne
  const computedLines = useMemo(() => {
    return lines.map((line) => {
      const act = actMap[line.code];
      if (!act) {
        return {
          line,
          act: null,
          unitPoints: 0,
          basePoints: 0,
          effectiveBase: 0,
          lieuBonus: 0,
          usedTimeMod: false,
          usedLieuMod: false,
          occurrences: 0,
          totalPoints: 0,
          isSpe: false,
          isExcluded: false,
          matchedLists: [] as string[],
          missingPond: true,
        };
      }
      const calc = computeCsarActUnitPoints({
        ponderations: act.ponderations,
        coll: line.coll,
        intervenant: line.intervenant,
        timeMod: line.timeMod,
        lieuMod: line.lieuMod,
        modsFlags: act.mods,
      });
      const occurrences = computeOccurrenceCount(line.freq, line.qty, stayDays);
      const totalPoints = calc.totalUnit * occurrences;
      const gnEval = selectedGn
        ? evaluateActGnSpe(act, selectedGn, line.intervenant, line.coll)
        : { specialized: false, excludedByIntervenant: false, matchedLists: [] };

      return {
        line,
        act,
        unitPoints: calc.totalUnit,
        basePoints: calc.basePoints,
        effectiveBase: calc.effectiveBase,
        lieuBonus: calc.lieuBonus,
        usedTimeMod: calc.usedTimeMod,
        usedLieuMod: calc.usedLieuMod,
        occurrences,
        totalPoints,
        isSpe: gnEval.specialized,
        isExcluded: gnEval.excludedByIntervenant,
        matchedLists: gnEval.matchedLists,
        missingPond: !calc.matchedRule,
      };
    });
  }, [lines, actMap, stayDays, selectedGn]);

  const totals = useMemo(() => {
    let totalGlob = 0;
    let totalSpe = 0;
    let totalOcc = 0;
    for (const c of computedLines) {
      totalGlob += c.totalPoints;
      if (c.isSpe) totalSpe += c.totalPoints;
      totalOcc += c.occurrences;
    }
    const safeDays = Math.max(1, stayDays);
    return {
      totalGlob,
      totalSpe,
      totalNonSpe: totalGlob - totalSpe,
      perDayGlob: totalGlob / safeDays,
      perDaySpe: totalSpe / safeDays,
      totalOcc,
    };
  }, [computedLines, stayDays]);

  // Évaluation du GR estimé selon les seuils officiels
  const grEstimate = useMemo(() => {
    if (!currentGr) return null;
    if (mode === "hc") {
      const speSejourOk =
        currentGr.hcSeuilSejourSpe === null || totals.totalSpe >= currentGr.hcSeuilSejourSpe;
      const speJourOk =
        currentGr.hcSeuilJourSpe === null || totals.perDaySpe >= currentGr.hcSeuilJourSpe;
      const globSejourOk =
        currentGr.hcSeuilSejourGlob === null || totals.totalGlob >= currentGr.hcSeuilSejourGlob;
      const globJourOk =
        currentGr.hcSeuilJourGlob === null || totals.perDayGlob >= currentGr.hcSeuilJourGlob;

      const qualifiesSpe = currentGr.hcSpe && speSejourOk && speJourOk;
      const qualifiesGlob = currentGr.hcGlob && globSejourOk && globJourOk;

      let grLabel = "Autres (U / P / M)";
      let grCode = "U";
      let tone: "emerald" | "sky" | "slate" = "slate";
      if (qualifiesSpe) {
        grLabel = "Réadaptation spécialisée";
        grCode = "S";
        tone = "emerald";
      } else if (qualifiesGlob) {
        grLabel = "Réadaptation globale";
        grCode = "T";
        tone = "sky";
      }

      const missSpeSejour =
        currentGr.hcSeuilSejourSpe !== null
          ? Math.max(0, currentGr.hcSeuilSejourSpe - totals.totalSpe)
          : 0;
      const missSpeJour =
        currentGr.hcSeuilJourSpe !== null
          ? Math.max(0, currentGr.hcSeuilJourSpe - totals.perDaySpe)
          : 0;
      const missGlobSejour =
        currentGr.hcSeuilSejourGlob !== null
          ? Math.max(0, currentGr.hcSeuilSejourGlob - totals.totalGlob)
          : 0;
      const missGlobJour =
        currentGr.hcSeuilJourGlob !== null
          ? Math.max(0, currentGr.hcSeuilJourGlob - totals.perDayGlob)
          : 0;

      return {
        mode: "hc" as const,
        grCode,
        grLabel,
        tone,
        qualifiesSpe,
        qualifiesGlob,
        missSpeSejour,
        missSpeJour,
        missGlobSejour,
        missGlobJour,
      };
    }

    // Mode HTP (points / venue)
    const ptsPerVenue = totals.perDayGlob;
    const bas = currentGr.htpSeuilBas;
    const haut = currentGr.htpSeuilHaut;
    let grLabel = "Réadaptation modérée / indifférenciée";
    let grCode = "A/L";
    let tone: "emerald" | "sky" | "slate" = "slate";

    if (currentGr.htpTresIntense && haut !== null && ptsPerVenue >= haut) {
      grLabel = "Réadaptation très intense";
      grCode = "HTP haut";
      tone = "emerald";
    } else if (currentGr.htpIntense && bas !== null && ptsPerVenue >= bas) {
      grLabel = "Réadaptation intense";
      grCode = "HTP interm.";
      tone = "sky";
    } else if (currentGr.htpModeree) {
      grLabel = "Réadaptation modérée";
      grCode = "HTP bas";
      tone = "slate";
    }

    return {
      mode: "htp" as const,
      grCode,
      grLabel,
      tone,
      missBas: bas !== null ? Math.max(0, bas - ptsPerVenue) : 0,
      missHaut: haut !== null ? Math.max(0, haut - ptsPerVenue) : 0,
    };
  }, [currentGr, mode, totals]);

  if (loading) {
    return (
      <div className="flex min-h-[220px] items-center justify-center rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <Loader2 className="h-5 w-5 animate-spin text-teal-600" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Guide pédagogique rétractable */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          aria-expanded={showGuide}
          className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
        >
          <span className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
            <Info className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            Comprendre le calcul des points CSAR et leur rôle dans le GME / GMT
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${showGuide ? "rotate-180" : ""}`}
          />
        </button>

        {showGuide && (
          <div className="grid gap-3 border-t border-slate-100 p-4 text-xs text-slate-700 dark:border-slate-800 dark:text-slate-300 md:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <div className="font-semibold text-teal-700 dark:text-teal-300">
                1. Points d’un acte CSAR (transcodage 2026)
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>
                  Chaque acte hérite d’une <strong>pondération de base</strong> selon la modalité
                  (<code>0</code> ind. / <code>1</code> coll.) et parfois l’<strong>intervenant</strong>{" "}
                  (ex. <code>01E01</code> = 75 pts en orthophonie, 70 pts en psy/neuropsy).
                </li>
                <li>
                  <strong>Modulateur de temps</strong> (si autorisé) : <strong>remplace</strong> la
                  pondération de base (<code className="font-mono">T0=25</code>,{" "}
                  <code className="font-mono">T1=50</code>, <code className="font-mono">T2=80</code>,{" "}
                  <code className="font-mono">T3=110</code>, <code className="font-mono">T4=140</code>).
                </li>
                <li>
                  <strong>Modulateur de lieu</strong> (si autorisé) : <strong>s’ajoute</strong> en
                  majoration (<code className="font-mono">L1/L3 = +30 ind. / +5 coll.</code>,{" "}
                  <code className="font-mono">L2 = +60 ind.</code>).
                </li>
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50">
              <div className="font-semibold text-teal-700 dark:text-teal-300">
                2. Du score de points au GME / GMT
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>
                  En <strong>HC</strong>, le groupeur vérifie deux conditions{" "}
                  <strong>cumulatives</strong> : le <strong>total du séjour</strong> ET la{" "}
                  <strong>moyenne par jour</strong> (total ÷ durée de séjour).
                </li>
                <li>
                  Pour passer en <strong>réadaptation spécialisée (S)</strong>, seuls comptent les
                  actes <strong>spécialisés</strong> pour ce GN (hors exceptions{" "}
                  <code className="font-mono">sans_objet</code> de l’intervenant).
                </li>
                <li>
                  Pour passer en <strong>réadaptation globale (T)</strong>, tous les actes comptent.
                </li>
                <li>
                  En <strong>HTP</strong>, ce sont les <strong>points par venue</strong> qui déterminent
                  le niveau d’intensité (modérée / intense / très intense).
                </li>
                <li>
                  Les points fixent le <strong>GR</strong> (intensité). L’âge, les scores AVQ et le
                  statut post-chir fixent ensuite le <strong>GL</strong> (A/B/C), puis les CMA le
                  niveau de sévérité (1/2).
                </li>
              </ul>
            </div>
          </div>
        )}
      </div>

      {/* Paramètres du séjour & Presets */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <Calculator className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            Paramètres du séjour / de la simulation
            {flashMsg && (
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200">
                {flashMsg}
              </span>
            )}
          </h3>
          <div className="flex flex-wrap gap-2">
            {lines.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setLines([]);
                  setActivePresetId(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50/70 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-200 dark:hover:bg-rose-900/50"
              >
                <RotateCcw className="h-3 w-3" />
                Vider les actes
              </button>
            )}
          </div>
        </div>

        {/* Barre de presets sauvegardés */}
        <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-700/70 dark:bg-slate-800/40">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Bookmark className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              Presets sauvegardés ({presets.length})
            </span>
            {activePresetId && presets.some((p) => p.id === activePresetId) && (
              <button
                type="button"
                onClick={updateActivePreset}
                className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-700 dark:bg-teal-950/60 dark:text-teal-200 dark:hover:bg-teal-900/60"
              >
                <Save className="h-3 w-3" />
                Mettre à jour « {presets.find((p) => p.id === activePresetId)?.name} »
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {presets.map((p) => {
              const isActive = p.id === activePresetId;
              if (renamingId === p.id) {
                return (
                  <div key={p.id} className="inline-flex items-center gap-1 rounded-lg border border-teal-400 bg-white px-1.5 py-0.5 dark:bg-slate-900">
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={(e) => setRenameValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") commitRename(p.id);
                        if (e.key === "Escape") setRenamingId(null);
                      }}
                      className="w-32 bg-transparent text-xs text-slate-900 focus:outline-none dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(p.id)}
                      className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-teal-700 hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-950"
                    >
                      OK
                    </button>
                  </div>
                );
              }
              return (
                <div
                  key={p.id}
                  className={`inline-flex items-center overflow-hidden rounded-lg border text-xs transition ${
                    isActive
                      ? "border-teal-500 bg-teal-600 text-white dark:border-teal-400 dark:bg-teal-500 dark:text-slate-950"
                      : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => loadPreset(p)}
                    className="px-2.5 py-1 font-semibold hover:opacity-90"
                    title={`${p.mode.toUpperCase()} · ${p.stayDays} j · GN ${p.selectedGn || "aucun"} · ${p.lines.length} acte(s)`}
                  >
                    {p.name}
                  </button>
                  <button
                    type="button"
                    aria-label={`Renommer ${p.name}`}
                    onClick={() => {
                      setRenamingId(p.id);
                      setRenameValue(p.name);
                    }}
                    className={`border-l px-1.5 py-1 hover:opacity-80 ${
                      isActive ? "border-teal-500/50 dark:border-slate-900/20" : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Pencil className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Supprimer ${p.name}`}
                    onClick={() => deletePreset(p.id)}
                    className={`border-l px-1.5 py-1 hover:text-rose-500 ${
                      isActive ? "border-teal-500/50 dark:border-slate-900/20" : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <input
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") saveNewPreset();
              }}
              placeholder="Nom du nouveau preset (ex: Ortho genou, Cardio…)"
              className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
            <button
              type="button"
              disabled={!newPresetName.trim()}
              onClick={saveNewPreset}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <Save className="h-3.5 w-3.5" />
              Enregistrer preset
            </button>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-12">
          <div className="space-y-1 md:col-span-3">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Mode de prise en charge
            </span>
            <div className="flex gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setMode("hc")}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                  mode === "hc"
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                HC (jours)
              </button>
              <button
                type="button"
                onClick={() => setMode("htp")}
                className={`flex-1 rounded-lg px-2 py-1.5 text-xs font-semibold transition ${
                  mode === "htp"
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                HTP (venues)
              </button>
            </div>
          </div>

          <div className="space-y-1 md:col-span-4">
            <label
              htmlFor="sim-stay-days"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              {mode === "hc" ? "Durée de séjour (jours)" : "Nombre de venues HTP"}
            </label>
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                id="sim-stay-days"
                type="number"
                min={1}
                max={365}
                value={stayDays}
                onChange={(e) => setStayDays(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono text-sm font-bold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
              />
              {[1, 7, 14, 21, 28, 35, 60].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setStayDays(d)}
                  className={`rounded-lg border px-2 py-1 font-mono text-[11px] font-semibold transition ${
                    stayDays === d
                      ? "border-teal-500 bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {d}j
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1 md:col-span-5">
            <label
              htmlFor="sim-gn"
              className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
            >
              GN de référence (seuils GR &amp; actes spécialisés)
            </label>
            <select
              id="sim-gn"
              value={selectedGn}
              onChange={(e) => setSelectedGn(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
            >
              <option value="" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                Aucun GN (calcul brut des points uniquement)
              </option>
              {grRows.map((g) => (
                <option
                  key={g.gn}
                  value={g.gn}
                  className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                >
                  {g.gn} · {g.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Résumé KPI & estimation GR */}
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-2xl border border-sky-200 bg-sky-50/60 p-4 dark:border-sky-800/60 dark:bg-sky-950/30">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-800 dark:text-sky-300">
            Points totaux (global)
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-slate-900 dark:text-white">
              {fmtNum(totals.totalGlob, totals.totalGlob % 1 ? 1 : 0)}
            </span>
            <span className="text-xs font-medium text-slate-600 dark:text-slate-300">pts</span>
          </div>
          <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
            Moyenne :{" "}
            <strong className="font-mono">{fmtNum(totals.perDayGlob, 1)}</strong> pts /{" "}
            {mode === "hc" ? "jour" : "venue"} · {fmtNum(totals.totalOcc, 1)} acte(s)
          </div>
          {mode === "hc" && currentGr && (currentGr.hcSeuilSejourGlob || currentGr.hcSeuilJourGlob) && (
            <div className="mt-2 text-[11px] text-sky-900 dark:text-sky-200">
              Seuil global (T) :{" "}
              <strong className="font-mono">{currentGr.hcSeuilSejourGlob ?? "—"}</strong> pts/séj. &amp;{" "}
              <strong className="font-mono">{currentGr.hcSeuilJourGlob ?? "—"}</strong> pts/j
              {grEstimate?.mode === "hc" && !grEstimate.qualifiesGlob && (
                <div className="mt-0.5 text-amber-800 dark:text-amber-300">
                  Manque :{" "}
                  {grEstimate.missGlobSejour > 0 ? `${fmtNum(grEstimate.missGlobSejour, 0)} pts/séj.` : ""}
                  {grEstimate.missGlobSejour > 0 && grEstimate.missGlobJour > 0 ? " · " : ""}
                  {grEstimate.missGlobJour > 0 ? `${fmtNum(grEstimate.missGlobJour, 1)} pts/j` : ""}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-800/60 dark:bg-emerald-950/30">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
            Points spécialisés {selectedGn ? `(GN ${selectedGn})` : ""}
          </div>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-emerald-900 dark:text-emerald-100">
              {fmtNum(totals.totalSpe, totals.totalSpe % 1 ? 1 : 0)}
            </span>
            <span className="text-xs font-medium text-emerald-800/80 dark:text-emerald-200/80">
              pts
            </span>
          </div>
          <div className="mt-1 text-xs text-slate-700 dark:text-slate-300">
            Moyenne :{" "}
            <strong className="font-mono">{fmtNum(totals.perDaySpe, 1)}</strong> pts /{" "}
            {mode === "hc" ? "jour" : "venue"}
          </div>
          {mode === "hc" && currentGr && currentGr.hcSpe && (
            <div className="mt-2 text-[11px] text-emerald-900 dark:text-emerald-200">
              Seuil spé. (S) :{" "}
              <strong className="font-mono">{currentGr.hcSeuilSejourSpe ?? "—"}</strong> pts/séj. &amp;{" "}
              <strong className="font-mono">{currentGr.hcSeuilJourSpe ?? "—"}</strong> pts/j
              {grEstimate?.mode === "hc" && !grEstimate.qualifiesSpe && (
                <div className="mt-0.5 text-amber-800 dark:text-amber-300">
                  Manque :{" "}
                  {grEstimate.missSpeSejour > 0 ? `${fmtNum(grEstimate.missSpeSejour, 0)} pts/séj.` : ""}
                  {grEstimate.missSpeSejour > 0 && grEstimate.missSpeJour > 0 ? " · " : ""}
                  {grEstimate.missSpeJour > 0 ? `${fmtNum(grEstimate.missSpeJour, 1)} pts/j` : ""}
                </div>
              )}
            </div>
          )}
        </div>

        <div
          className={`rounded-2xl border p-4 ${
            grEstimate?.tone === "emerald"
              ? "border-emerald-300 bg-emerald-100/60 dark:border-emerald-700 dark:bg-emerald-950/50"
              : grEstimate?.tone === "sky"
                ? "border-sky-300 bg-sky-100/60 dark:border-sky-700 dark:bg-sky-950/50"
                : "border-slate-200 bg-slate-50/80 dark:border-slate-700 dark:bg-slate-800/60"
          }`}
        >
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Orientation GR estimée ({mode.toUpperCase()})
          </div>
          {grEstimate ? (
            <>
              <div className="mt-1 flex items-center gap-2">
                {grEstimate.tone === "slate" ? (
                  <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                )}
                <span className="font-mono text-xl font-bold text-slate-900 dark:text-white">
                  {selectedGn}
                  {mode === "hc" ? grEstimate.grCode : ""}
                </span>
              </div>
              <div className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-200">
                {grEstimate.grLabel}
              </div>
              {grEstimate.mode === "htp" && currentGr && (
                <div className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                  Seuils HTP : bas{" "}
                  <strong className="font-mono">{currentGr.htpSeuilBas ?? "—"}</strong> · haut{" "}
                  <strong className="font-mono">{currentGr.htpSeuilHaut ?? "—"}</strong> pts/venue
                </div>
              )}
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
              Sélectionnez un GN ci-dessus pour comparer aux seuils officiels.
            </p>
          )}
        </div>
      </div>

      {/* Ajout d'acte CSAR */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <label
          htmlFor="sim-add-act"
          className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-200"
        >
          Ajouter un acte CSAR à la simulation
        </label>
        <div className="relative">
          <Plus className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-teal-600" />
          <input
            id="sim-add-act"
            value={actSearch}
            onChange={(e) => setActSearch(e.target.value)}
            placeholder="Tapez un code (ex: 07S06, 01E01, 11S03) ou un libellé (marche, déglutition, cognition)…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
          />
        </div>

        {searchMatches.length > 0 && (
          <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50/70 dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-800/60">
            {searchMatches.map((act) => {
              const ev = selectedGn ? evaluateActGnSpe(act, selectedGn) : null;
              return (
                <button
                  key={act.code}
                  type="button"
                  onClick={() => addAct(act)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-teal-50 dark:hover:bg-teal-950/40"
                >
                  <div className="min-w-0 flex-1">
                    <span className="mr-2 font-mono font-bold text-teal-700 dark:text-teal-300">
                      {act.code}
                    </span>
                    <span className="text-slate-800 dark:text-slate-100">{act.label}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[10px]">
                    {ev?.specialized && (
                      <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-bold text-white dark:bg-emerald-500 dark:text-slate-950">
                        Spé.
                      </span>
                    )}
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {act.ponderations[0]?.points ?? 0} pts+
                    </span>
                    <Plus className="h-3.5 w-3.5 text-teal-600" />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Tableau des actes simulés */}
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {computedLines.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucun acte dans la simulation. Recherchez un acte CSAR ci-dessus ou cliquez sur un{" "}
            <strong className="text-teal-700 dark:text-teal-300">preset sauvegardé</strong> ci-dessus
            (ex. <em>AVC · 21 j</em>, <em>Ortho hanche · 21 j</em>, <em>Neuro · 28 j</em>).
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {computedLines.map((c) => {
              const { line, act } = c;
              if (!act) return null;
              const canColl0 = act.coll === "0" || act.coll === "2" || act.ponderations.some((p) => p.coll === "0" || p.coll === "2");
              const canColl1 = act.coll === "1" || act.coll === "2" || act.ponderations.some((p) => p.coll === "1" || p.coll === "2");
              const canTps = act.mods?.temps || act.ponderations.some((p) => p.modTps);
              const canL1 = act.mods?.L1 || act.ponderations.some((p) => p.modL1);
              const canL2 = act.mods?.L2 || act.ponderations.some((p) => p.modL2);
              const canL3 = act.mods?.L3 || act.ponderations.some((p) => p.modL3);

              // Liste d'intervenants pertinente (tous ceux ayant une pondération spécifique + liste attendue)
              const specInts = Array.from(
                new Set([
                  ...act.ponderations.map((p) => p.intervenant).filter((x) => x !== "00"),
                  ...act.intervenants,
                ]),
              ).sort((a, b) => Number(a) - Number(b));

              return (
                <div
                  key={line.id}
                  className={`space-y-2.5 p-4 ${
                    selectedGn
                      ? c.isSpe
                        ? "border-l-4 border-l-emerald-500 bg-emerald-50/20 dark:border-l-emerald-400"
                        : c.isExcluded
                          ? "border-l-4 border-l-amber-500 bg-amber-50/20 dark:border-l-amber-400"
                          : "border-l-4 border-l-slate-200 dark:border-l-slate-700"
                      : ""
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                      <span className="rounded bg-teal-600 px-2 py-0.5 font-mono text-xs font-bold text-white dark:bg-teal-500 dark:text-slate-950">
                        {act.code}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {act.label}
                      </span>
                      {selectedGn &&
                        (c.isSpe ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white dark:bg-emerald-500 dark:text-slate-950">
                            <Sparkles className="h-2.5 w-2.5" />
                            Spé.
                          </span>
                        ) : c.isExcluded ? (
                          <span className="inline-flex items-center gap-0.5 rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-slate-950 dark:bg-amber-400">
                            <Ban className="h-2.5 w-2.5" />
                            Exclu int. {line.intervenant}
                          </span>
                        ) : (
                          <span className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                            Non spé.
                          </span>
                        ))}
                    </div>

                    <div className="flex shrink-0 items-center gap-3">
                      <div className="text-right">
                        <div className="font-mono text-sm font-bold text-slate-900 dark:text-white">
                          {fmtNum(c.totalPoints, c.totalPoints % 1 ? 1 : 0)} pts
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                          {c.unitPoints} pts × {fmtNum(c.occurrences, c.occurrences % 1 ? 1 : 0)}
                          {c.usedTimeMod ? ` (${line.timeMod})` : ""}
                          {c.usedLieuMod ? ` (+${c.lieuBonus} ${line.lieuMod})` : ""}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label={`Supprimer ${act.code}`}
                        onClick={() => removeLine(line.id)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {/* Contrôles de la ligne */}
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                    <select
                      aria-label="Intervenant"
                      value={line.intervenant}
                      onChange={(e) => updateLine(line.id, { intervenant: e.target.value })}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="00" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                        00 · Tous intervenants
                      </option>
                      {specInts.map((ic) => (
                        <option
                          key={ic}
                          value={ic}
                          className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                        >
                          {ic} · {intervenantLabelMap[ic] || `Int. ${ic}`}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Modalité collective"
                      value={line.coll}
                      onChange={(e) => updateLine(line.id, { coll: e.target.value as "0" | "1" })}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option
                        value="0"
                        disabled={!canColl0}
                        className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                      >
                        0 · Individuel
                      </option>
                      <option
                        value="1"
                        disabled={!canColl1}
                        className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                      >
                        1 · Collectif
                      </option>
                    </select>

                    <select
                      aria-label="Modulateur de temps"
                      value={canTps ? line.timeMod : ""}
                      disabled={!canTps}
                      onChange={(e) => updateLine(line.id, { timeMod: e.target.value as CsarTimeMod })}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {canTps ? (
                        TIME_MOD_OPTIONS.map((t) => (
                          <option
                            key={t.value || "none"}
                            value={t.value}
                            className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                          >
                            {t.label}
                            {t.points !== null ? ` → ${t.points} pts` : ` (${c.basePoints} pts)`}
                          </option>
                        ))
                      ) : (
                        <option value="">Temps non applicable</option>
                      )}
                    </select>

                    <select
                      aria-label="Modulateur de lieu"
                      value={line.lieuMod}
                      disabled={!canL1 && !canL2 && !canL3}
                      onChange={(e) => updateLine(line.id, { lieuMod: e.target.value as CsarLieuMod })}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {!canL1 && !canL2 && !canL3 ? (
                        <option value="">Lieu non applicable</option>
                      ) : (
                        LIEU_MOD_OPTIONS.filter((l) => {
                          if (!l.value) return true;
                          if (l.value === "L1") return canL1;
                          if (l.value === "L2") return canL2 && line.coll === "0";
                          if (l.value === "L3") return canL3;
                          return false;
                        }).map((l) => {
                          const bonus = line.coll === "1" ? l.collBonus : l.indBonus;
                          return (
                            <option
                              key={l.value || "none"}
                              value={l.value}
                              className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100"
                            >
                              {l.label}
                              {bonus ? ` (+${bonus})` : ""}
                            </option>
                          );
                        })
                      )}
                    </select>

                    <div className="flex items-center gap-1.5">
                      <input
                        aria-label="Quantité"
                        type="number"
                        min={0}
                        step={0.5}
                        value={line.qty}
                        onChange={(e) =>
                          updateLine(line.id, { qty: Math.max(0, Number(e.target.value) || 0) })
                        }
                        className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs font-bold text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                      <select
                        aria-label="Fréquence"
                        value={line.freq}
                        onChange={(e) => updateLine(line.id, { freq: e.target.value as CsarFreq })}
                        className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-[11px] text-slate-900 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      >
                        <option value="day" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                          / jour
                        </option>
                        <option value="week" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                          / semaine
                        </option>
                        <option value="total" className="bg-white text-slate-900 dark:bg-slate-800 dark:text-slate-100">
                          au total
                        </option>
                      </select>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Sources : <code>ACTES_ponderations_CSAR_transcodage.xlsx</code>,{" "}
        <code>ACTES_listes_SPE_CSAR_transcodage_26012026.xlsx</code>,{" "}
        <code>CSAR_infos.xlsx</code> (pondérations des modulateurs Temps/Lieu) et{" "}
        <code>GR_infos.xlsx</code> (seuils HC/HTP). Estimation indicative hors règles particulières
        de plafonnement ou d’exclusions de cumul dans le même RHS.
      </p>
    </div>
  );
}
