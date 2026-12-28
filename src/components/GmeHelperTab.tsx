"use client";

import {
  AlertTriangle,
  Calculator,
  ChevronDown,
  FileWarning,
  GitBranch,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { normSearch } from "@/lib/normalize";
import type { FgErrorItem, GlRuleRow, GnTestRow, GrThresholdRow } from "@/lib/pmsiExtras";
import { evaluateGlLevel } from "@/lib/pmsiLogic";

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
  const [speActs, setSpeActs] = useState<string[]>([]);
  const [speLoading, setSpeLoading] = useState(false);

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
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedGn) return;
    let active = true;
    setSpeLoading(true);
    fetch(`/api/gme-ref?gn=${encodeURIComponent(selectedGn)}`)
      .then((r) => r.json())
      .then((json: { speActs?: string[] }) => {
        if (active) setSpeActs(json.speActs || []);
      })
      .finally(() => {
        if (active) setSpeLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedGn]);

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

  const activeGlRule = useMemo(() => {
    if (!availableGlRules.length) return null;
    return (
      availableGlRules.find((r) => r.gr === `${selectedGn}${grLetter}`) ||
      availableGlRules[0]
    );
  }, [availableGlRules, selectedGn, grLetter]);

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
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-8 pr-3 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
                    Autre (U) : <strong>{currentGrRow.hcAutres ? "Oui" : "Non"}</strong> · Pédiatrie :{" "}
                    <strong>{currentGrRow.hcPed ? "Oui" : "Non"}</strong>
                  </li>
                </ul>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/40">
                <div className="font-semibold text-slate-800 dark:text-slate-100">
                  Seuils GR — Hospitalisation à temps partiel (HTP)
                </div>
                <ul className="mt-1.5 space-y-1 text-slate-600 dark:text-slate-300">
                  <li>
                    {currentGrRow.htpIndiff
                      ? "Groupe indifférencié (A / L)"
                      : `Très intense / Intense / Modérée (seuils : ${currentGrRow.htpSeuilBas ?? "—"} / ${currentGrRow.htpSeuilHaut ?? "—"} pts/j)`}
                  </li>
                  <li>
                    Pédiatrie HTP : <strong>{currentGrRow.htpPed ? "Oui" : "Non"}</strong>
                  </li>
                </ul>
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
                      onClick={() => setGrLetter(letter)}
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
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={hasCma}
                  onChange={(e) => setHasCma(e.target.checked)}
                  className="accent-teal-600"
                />
                CMA active (niv. 2)
              </label>
            </div>
          </div>

          {glResult && (
            <div
              className={`mt-4 rounded-xl border p-4 ${
                glResult.notApplicable
                  ? "border-slate-300 bg-slate-100/80 dark:border-slate-700 dark:bg-slate-800/60"
                  : "border-teal-200 bg-teal-50/70 dark:border-teal-800/70 dark:bg-teal-950/40"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div
                    className={`text-xs ${
                      glResult.notApplicable
                        ? "text-slate-600 dark:text-slate-400"
                        : "text-teal-800 dark:text-teal-300"
                    }`}
                  >
                    Dépendance physique : <strong className="font-mono">{phyScore}/16</strong> · Cognitive :{" "}
                    <strong className="font-mono">{cogScore}/8</strong>
                    {glResult.isCombined && (
                      <span className="ml-2 rounded bg-indigo-100 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                        Règle combinée âge × phy
                      </span>
                    )}
                    {glResult.notApplicable && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        <AlertTriangle className="h-3 w-3" />
                        Non applicable
                      </span>
                    )}
                  </div>
                  <ul
                    className={`mt-1.5 space-y-0.5 text-xs ${
                      glResult.notApplicable
                        ? "text-slate-600 dark:text-slate-300"
                        : "text-slate-700 dark:text-slate-200"
                    }`}
                  >
                    {glResult.reasons.map((r, i) => (
                      <li key={i}>• {r}</li>
                    ))}
                  </ul>
                </div>

                <div className="text-right">
                  <div
                    className={`text-[10px] font-semibold uppercase ${
                      glResult.notApplicable
                        ? "text-slate-500 dark:text-slate-400"
                        : "text-teal-700 dark:text-teal-300"
                    }`}
                  >
                    {glResult.notApplicable ? "GME non applicable" : "GME estimé (HC)"}
                  </div>
                  <div
                    className={`font-mono text-2xl font-bold ${
                      glResult.notApplicable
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
        </div>

        {/* Actes spéciaux CSAR du GN */}
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Actes spécialisés CSAR du GN {selectedGn} ({speActs.length})
          </h3>
          {speLoading ? (
            <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
          ) : speActs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aucune liste spécialisée distincte pour ce GN (groupe spécialisé unique ou hors liste).
            </p>
          ) : (
            <div className="scrollbar-thin max-h-48 space-y-1 overflow-y-auto text-xs text-slate-700 dark:text-slate-300">
              {speActs.map((line) => (
                <div key={line} className="truncate rounded bg-slate-50 px-2.5 py-1 dark:bg-slate-800/50">
                  {line}
                </div>
              ))}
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
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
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
      </div>
    </div>
  );
}
