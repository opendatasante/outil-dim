"use client";

import {
  AlertCircle,
  Calculator,
  Euro,
  Loader2,
  Search,
  SlidersHorizontal,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeGmtValuation,
  defaultSegurIndexForSector,
  formatEur as fmtEur,
  getForfaitPeriods,
  isSingleDayForfait,
  type GmtRow,
} from "@/lib/smrCalc";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { useTheme } from "./ThemeProvider";

interface RefTables {
  coefGeo: { label: string; value: number }[];
  coefSegur: { label: string; value: number }[];
  pts: { name: string; amount: number }[];
  transportDaf: { group: string; label: string; tarif: number }[];
  transportOqn: { group: string; label: string; tarif: number }[];
}

function computeAtDay(row: GmtRow, d: number, factor: number) {
  return computeGmtValuation(row, d, factor);
}

function ForfaitCurveChart({
  row,
  days,
  factor,
  chartMode,
  onChangeChartMode,
}: {
  row: GmtRow;
  days: number;
  factor: number;
  chartMode: "total" | "perDay";
  onChangeChartMode: (m: "total" | "perDay") => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  const isSingleDay = isSingleDayForfait(row);

  if (isSingleDay) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
        Forfait à la journée / séance (HTP) : montant fixe de{" "}
        <strong className="font-mono text-teal-800 dark:text-teal-300">
          {fmtEur((row.tzf1 ?? 0) * factor)}
        </strong>{" "}
        par venue (pas de zone basse ni haute).
      </div>
    );
  }

  const periods = getForfaitPeriods(row);
  const maxDay = Math.max(
    days + 5,
    fzf + Math.max(10, Math.round(fzf * 0.4)),
  );

  // Échantillonnage jour par jour pour voir chaque saut à 1 jour près
  const allPoints = Array.from({ length: maxDay }, (_, i) => {
    const d = i + 1;
    const res = computeAtDay(row, d, factor);
    const val = chartMode === "perDay" ? res.adjustedAmount / d : res.adjustedAmount;
    return { d, val, ...res };
  });

  const maxVal = Math.max(...allPoints.map((p) => p.val), 10);
  const W = 460;
  const H = 210;
  const PAD = { top: 20, right: 16, bottom: 32, left: 62 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const x = (d: number) => PAD.left + ((d - 1) / Math.max(1, maxDay - 1)) * innerW;
  const y = (v: number) => PAD.top + innerH - (v / maxVal) * innerH;

  const toPath = (arr: typeof allPoints) =>
    arr
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${x(p.d).toFixed(1)},${y(p.val).toFixed(1)}`)
      .join(" ");

  const lowPts = allPoints.filter((p) => p.d < dzf);
  const midPts = allPoints.filter((p) => p.d >= dzf && p.d <= fzf);
  const highPts = allPoints.filter((p) => p.d > fzf);

  const curDay = Math.min(Math.max(1, hoverDay ?? days), maxDay);
  const curPt = allPoints[curDay - 1];
  const prevPt = curDay > 1 ? allPoints[curDay - 2] : null;
  const yTicks = [0, 0.5, 1].map((t) => maxVal * t);
  const periodFills = isDark
    ? ["#134e4a", "#115e59", "#0f766e"]
    : ["#ccfbf1", "#99f6e4", "#5eead4"];
  const zbFill = isDark ? "#78350f" : "#fef3c7";
  const zhFill = isDark ? "#0c4a6e" : "#e0f2fe";
  const gridStroke = isDark ? "#334155" : "#cbd5e1";
  const axisText = isDark ? "#94a3b8" : "#64748b";
  const tealText = isDark ? "#5eead4" : "#0f766e";
  const cursorStroke = isDark ? "#f1f5f9" : "#0f172a";
  const cursorHalo = isDark ? "#0f172a" : "#ffffff";
  const zbLine = isDark ? "#fbbf24" : "#d97706";
  const zfLine = isDark ? "#2dd4bf" : "#0d9488";
  const zhLine = isDark ? "#38bdf8" : "#0284c7";

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = (relX - PAD.left) / innerW;
    const d = Math.round(1 + ratio * (maxDay - 1));
    setHoverDay(Math.min(maxDay, Math.max(1, d)));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700 dark:text-slate-200">Courbe tarifaire</span>
          <div className="flex rounded-md bg-slate-100 p-0.5 text-[10px] font-semibold dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangeChartMode("total")}
              className={`rounded px-2 py-0.5 transition ${chartMode === "total"
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
            >
              Total
            </button>
            <button
              type="button"
              onClick={() => onChangeChartMode("perDay")}
              className={`rounded px-2 py-0.5 transition ${chartMode === "perDay"
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
            >
              Tarif / jour
            </button>
          </div>
        </div>
        <div className="flex items-center gap-2.5 text-[10px] font-medium">
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            ZB
          </span>
          <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
            <span className="h-2 w-2 rounded-full bg-teal-600 dark:bg-teal-400" />
            {periods.length > 1 ? "TZF1/2/3" : "ZF"}
          </span>
          <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400">
            <span className="h-2 w-2 rounded-full bg-sky-600 dark:bg-sky-400" />
            ZH
          </span>
        </div>
      </div>

      {/* Live readout bar for hovered/selected day */}
      {curPt && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <span>
            <strong className="text-slate-900 dark:text-white">J{curPt.d}</strong> · {curPt.zone}
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span>
              Total : <strong>{fmtEur(curPt.adjustedAmount, 0)}</strong>
            </span>
            <span className="text-teal-700 dark:text-teal-300">
              /jour : <strong>{fmtEur(curPt.adjustedAmount / curPt.d)}</strong>
            </span>
            {prevPt && (
              <span
                className={
                  curPt.adjustedAmount / curPt.d >= prevPt.adjustedAmount / prevPt.d
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }
              >
                Δ/j vs J{prevPt.d} :{" "}
                {curPt.adjustedAmount / curPt.d - prevPt.adjustedAmount / prevPt.d >= 0
                  ? "+"
                  : ""}
                {(
                  curPt.adjustedAmount / curPt.d -
                  prevPt.adjustedAmount / prevPt.d
                ).toFixed(1)}
                €
              </span>
            )}
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverDay(null)}
      >
        {/* Background zone bands */}
        <rect
          x={x(1)}
          y={PAD.top}
          width={Math.max(0, x(dzf) - x(1))}
          height={innerH}
          fill={zbFill}
          opacity={isDark ? 0.35 : 0.45}
        />
        {periods.map((p, idx) => (
          <g key={p.key}>
            <rect
              x={x(p.start)}
              y={PAD.top}
              width={Math.max(
                0,
                x(idx < periods.length - 1 ? periods[idx + 1].start : fzf) - x(p.start),
              )}
              height={innerH}
              fill={periodFills[idx] || periodFills[0]}
              opacity={isDark ? 0.42 : 0.5}
            />
            {periods.length > 1 && (
              <text
                x={(x(p.start) + x(p.end)) / 2}
                y={PAD.top + 11}
                textAnchor="middle"
                fontSize={8.5}
                fontWeight="bold"
                fill={tealText}
              >
                {p.key}
              </text>
            )}
          </g>
        ))}
        <rect
          x={x(fzf)}
          y={PAD.top}
          width={Math.max(0, x(maxDay) - x(fzf))}
          height={innerH}
          fill={zhFill}
          opacity={isDark ? 0.35 : 0.45}
        />

        {/* Horizontal grid lines */}
        {yTicks.map((tv) => (
          <g key={tv}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tv)}
              y2={y(tv)}
              stroke={gridStroke}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <text
              x={PAD.left - 6}
              y={y(tv) + 3}
              textAnchor="end"
              fontSize={9}
              fill={axisText}
            >
              {chartMode === "perDay"
                ? `${Math.round(tv)}€/j`
                : `${Math.round((tv / 1000) * 10) / 10}k€`}
            </text>
          </g>
        ))}

        {/* Period dashed vertical markers */}
        {periods.map((p) => (
          <line
            key={`line-${p.key}`}
            x1={x(p.start)}
            x2={x(p.start)}
            y1={PAD.top}
            y2={PAD.top + innerH}
            stroke={tealText}
            strokeDasharray="3 3"
            strokeWidth={0.9}
            opacity={0.7}
          />
        ))}
        <line
          x1={x(fzf)}
          x2={x(fzf)}
          y1={PAD.top}
          y2={PAD.top + innerH}
          stroke={tealText}
          strokeDasharray="3 3"
          strokeWidth={1}
        />

        {/* Curves (day-by-day exact polyline, showing 1-day transitions clearly) */}
        {lowPts.length > 0 && (
          <path
            d={toPath([...lowPts, allPoints[dzf - 1]].filter(Boolean))}
            fill="none"
            stroke={zbLine}
            strokeWidth={2.2}
          />
        )}
        {midPts.length > 0 && (
          <path d={toPath(midPts)} fill="none" stroke={zfLine} strokeWidth={2.5} />
        )}
        {highPts.length > 0 && (
          <path
            d={toPath([allPoints[fzf - 1], ...highPts].filter(Boolean))}
            fill="none"
            stroke={zhLine}
            strokeWidth={2.2}
          />
        )}

        {/* Active / hovered day marker */}
        {curPt && (
          <>
            <line
              x1={x(curPt.d)}
              x2={x(curPt.d)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke={cursorStroke}
              strokeWidth={1.2}
              strokeDasharray="2 2"
            />
            <circle
              cx={x(curPt.d)}
              cy={y(curPt.val)}
              r={5}
              fill={hoverDay !== null ? cursorStroke : tealText}
              stroke={cursorHalo}
              strokeWidth={2}
            />
          </>
        )}

        {/* X axis labels */}
        <text x={x(1)} y={H - 12} textAnchor="start" fontSize={9} fill={axisText}>
          1j
        </text>
        {periods.map((p, idx) => (
          <text
            key={`lbl-${p.key}`}
            x={x(p.start)}
            y={H - 12}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={idx === 0 ? "bold" : "normal"}
            fill={tealText}
          >
            {p.start}j
          </text>
        ))}
        {fzf !== dzf && (
          <text x={x(fzf)} y={H - 12} textAnchor="middle" fontSize={9} fontWeight="bold" fill={tealText}>
            {fzf}j
          </text>
        )}
        <text x={x(maxDay)} y={H - 12} textAnchor="end" fontSize={9} fill={axisText}>
          {maxDay}j
        </text>
      </svg>
    </div>
  );
}

export function MedicoEcoTab() {
  const [sector, setSector] = useLocalStorage<"daf" | "oqn">("dim:eco:sector", "daf");
  const [mode, setMode] = useLocalStorage<"all" | "htp" | "hc">("dim:eco:mode", "all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<GmtRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refs, setRefs] = useState<RefTables | null>(null);
  const refsRequestedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const [selected, setSelected] = useState<GmtRow | null>(null);
  const [days, setDays] = useLocalStorage<number>("dim:eco:days", 30);
  const [chartMode, setChartMode] = useLocalStorage<"total" | "perDay">("dim:eco:chartMode", "perDay");
  const [geoIdx, setGeoIdx] = useLocalStorage<number>("dim:eco:geoIdx", -1);
  const [segurIdx, setSegurIdx] = useLocalStorage<number>("dim:eco:segurIdx", 0);

  const fetchTarifs = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const withRefs = !refsRequestedRef.current;
    if (withRefs) refsRequestedRef.current = true;

    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({
        sector,
        mode,
        limit: "60",
      });
      if (q.trim()) sp.set("q", q.trim());
      if (withRefs) sp.set("refs", "1");
      const res = await fetch(`/api/tarifs-smr?${sp.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        if (withRefs) refsRequestedRef.current = false;
        setError(`Impossible de charger les tarifs SMR (${res.status}).`);
        return;
      }
      const data = await res.json();
      const nextRows = (data.results || []) as GmtRow[];
      setRows(nextRows);
      setTotal(data.total || 0);
      if (data.refs) {
        setRefs(data.refs);
      }
      setSelected((prev) => {
        if (prev && nextRows.some((r) => r.gmt === prev.gmt)) return prev;
        return nextRows[0] || null;
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (withRefs) refsRequestedRef.current = false;
      setError("Erreur réseau lors du chargement des tarifs SMR.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [sector, mode, q]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTarifs();
    }, 180);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [fetchTarifs]);

  const coefGeo =
    geoIdx >= 0 && refs?.coefGeo[geoIdx] ? refs.coefGeo[geoIdx].value : 0;
  const coefSegur =
    segurIdx >= 0 && refs?.coefSegur[segurIdx] ? refs.coefSegur[segurIdx].value : 0;
  const totalFactor = (1 + coefGeo) * (1 + coefSegur);

  const valuation = useMemo(() => {
    if (!selected) return null;
    return computeAtDay(selected, Math.max(1, days), totalFactor);
  }, [selected, days, totalFactor]);

  const isSelectedSingleDay = selected ? isSingleDayForfait(selected) : false;

  const transportList = sector === "oqn" ? refs?.transportOqn : refs?.transportDaf;

  return (
    <div className="space-y-5">
      {/* Header / Search / Inline simulation parameters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Euro className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Tarifs GMT / GME SMR 2026
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Source :{" "}
              <code className="rounded bg-slate-100 px-1 font-mono text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                annexes_arrete_tarifaire_smr_2026_0.xlsx
              </code>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(["daf", "oqn"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    if (s === sector) return;
                    setSector(s);
                    setSelected(null);
                    if (refs?.coefSegur) {
                      setSegurIdx(defaultSegurIndexForSector(s, refs.coefSegur));
                    }
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-semibold uppercase transition ${sector === s
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                >
                  {s === "daf" ? "DAF (Public / EBNL)" : "OQN (Privé luc.)"}
                </button>
              ))}
            </div>

            <select
              value={mode}
              onChange={(e) => setMode(e.target.value as "all" | "htp" | "hc")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous modes (HC & HTP)</option>
              <option value="hc">Hospitalisation complète (HC)</option>
              <option value="htp">Hospitalisation à temps partiel (HTP)</option>
            </select>
          </div>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un GMT (ex: 0006), un GME (ex: 0106SA2) ou un libellé (ex: tumeurs, AVC, orthopédie)…"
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

        {/* Dedicated simulation parameters bar (like Search filters) */}
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            Paramètres de simulation :
          </span>

          <div className="flex items-center gap-1.5">
            <label htmlFor="eco-units-input" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isSelectedSingleDay ? "Venues" : "Durée (j)"}
            </label>
            <input
              id="eco-units-input"
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => setDays(Math.max(1, Number(e.target.value) || 1))}
              className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            />
            {selected?.dzf && !isSelectedSingleDay && (
              <button
                type="button"
                onClick={() =>
                  setDays(Math.round((selected.dzf! + (selected.fzf || selected.dzf!)) / 2))
                }
                title="Caler la durée au milieu de la zone forfaitaire du GMT sélectionné"
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
              >
                Milieu ZF
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Coef. géo</label>
            <select
              value={geoIdx}
              onChange={(e) => setGeoIdx(Number(e.target.value))}
              className="max-w-[230px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value={-1}>France métro. (0 %)</option>
              {(refs?.coefGeo || []).map((c, idx) => (
                <option key={c.label} value={idx}>
                  {c.label} (+{(c.value * 100).toFixed(0)} %)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-300">Coef. Ségur</label>
            <select
              value={segurIdx}
              onChange={(e) => setSegurIdx(Number(e.target.value))}
              className="max-w-[260px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value={-1}>Aucun (0 %)</option>
              {(refs?.coefSegur || []).map((c, idx) => (
                <option key={c.label} value={idx}>
                  {c.label} ({(c.value * 100).toFixed(2)} %)
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Main Split: GMT Table + Valuation & Curve */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              <strong className="text-slate-800 dark:text-slate-100">{total.toLocaleString("fr-FR")}</strong> GMT
              {total > rows.length ? ` · affichage des ${rows.length} premiers` : ""}
            </span>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600 dark:text-teal-400" />}
          </div>
          <div className="scrollbar-thin max-h-[540px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {error && (
              <div className="flex items-start gap-2 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {!error && rows.length === 0 && !loading && (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucun GMT ne correspond à votre recherche.
              </div>
            )}
            {rows.map((r) => {
              const active = selected?.gmt === r.gmt;
              return (
                <button
                  key={`${sector}-${r.gmt}`}
                  onClick={() => setSelected(r)}
                  className={`block w-full px-4 py-3 text-left transition ${active
                    ? "border-l-4 border-l-teal-600 bg-teal-50/60 pl-3 dark:border-l-teal-400 dark:bg-teal-950/40"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-teal-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                        GMT {r.gmt}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        GME {r.gme}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 font-mono text-xs">
                      <span className="text-slate-500 dark:text-slate-400">
                        ZF: {r.dzf ?? "—"}-{r.fzf ?? "—"}j
                      </span>
                      <span className="font-bold text-teal-700 dark:text-teal-300">{fmtEur(r.tzf1)}</span>
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-700 dark:text-slate-200">{r.label}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Detail + Curve */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-[76px] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Calculator className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Valorisation estimée ({sector.toUpperCase()}) · {days}{" "}
              {isSelectedSingleDay
                ? `venue${days > 1 ? "s" : ""}`
                : `jour${days > 1 ? "s" : ""}`}
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Facteur × {totalFactor.toFixed(4)}
            </span>
          </div>

          {!selected || !valuation ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Sélectionnez un GMT dans la liste pour visualiser ses forfaits et simuler la recette brute.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-800/70 dark:bg-teal-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
                      GMT {selected.gmt} · GME {selected.gme}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${valuation.periodKey === "ZB"
                        ? "bg-amber-600 text-white"
                        : valuation.periodKey === "ZH"
                          ? "bg-sky-700 text-white"
                          : "bg-teal-700 text-white"
                        }`}
                    >
                      {valuation.zone}
                    </span>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-2xl font-bold text-teal-900 dark:text-teal-100">
                      {fmtEur(valuation.adjustedAmount)}
                    </p>
                    <p className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                      {fmtEur(valuation.perUnitAmount)} {valuation.unitLabel}
                    </p>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">{selected.label}</p>
                <p className="mt-1.5 text-[11px] text-teal-800 dark:text-teal-300">
                  Base : {valuation.formula}
                </p>
              </div>

              {/* Forfait visual curve */}
              <ForfaitCurveChart
                row={selected}
                days={days}
                factor={totalFactor}
                chartMode={chartMode}
                onChangeChartMode={setChartMode}
              />

              {/* Compact threshold grid */}
              <div
                className={`grid grid-cols-2 gap-2 ${valuation.periods.length > 1 ? "sm:grid-cols-5" : "sm:grid-cols-3"
                  }`}
              >
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 dark:border-amber-800/60 dark:bg-amber-950/35">
                  <div className="text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                    Zone basse (&lt; {selected.dzf ?? "—"}j)
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    {fmtEur(selected.tzb)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 dark:text-slate-400">
                    −{fmtEur(selected.szb)} / j
                  </div>
                </div>

                {valuation.periods.map((p) => {
                  const isActive = valuation.periodKey === p.key;
                  return (
                    <div
                      key={p.key}
                      className={`rounded-lg border p-2.5 ${isActive
                        ? "border-teal-500 bg-teal-100/70 ring-1 ring-teal-500/30 dark:border-teal-500 dark:bg-teal-950/70"
                        : "border-teal-200 bg-teal-50/60 dark:border-teal-800/60 dark:bg-teal-950/35"
                        }`}
                    >
                      <div className="text-[10px] font-semibold uppercase text-teal-800 dark:text-teal-300">
                        {p.key} ({p.start}–{p.end}j)
                      </div>
                      <div className="mt-1 font-mono text-xs font-bold text-teal-900 dark:text-teal-100">
                        {fmtEur(p.amount)}
                      </div>
                      <div className="font-mono text-[10px] text-teal-700 dark:text-teal-300">
                        Ajusté : {fmtEur(p.amount * totalFactor, 0)}
                      </div>
                    </div>
                  );
                })}

                <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2.5 dark:border-sky-800/60 dark:bg-sky-950/35">
                  <div className="text-[10px] font-semibold uppercase text-sky-800 dark:text-sky-300">
                    Zone haute (&gt; {selected.fzf ?? "—"}j)
                  </div>
                  <div className="mt-1 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                    +{fmtEur(selected.szh)}
                  </div>
                  <div className="font-mono text-[10px] text-slate-600 dark:text-slate-400">
                    SZH / jour suppl.
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Reference Tables (2 balanced columns: PTS + Suppléments transport) */}
      {refs && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Wrench className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Forfaits PTS ({refs.pts.length})
            </h3>
            <div className="scrollbar-thin max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs dark:divide-slate-800">
              {refs.pts.map((p) => (
                <div key={p.name} className="flex items-start justify-between gap-2 py-2">
                  <span className="text-slate-700 dark:text-slate-300">{p.name}</span>
                  <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {fmtEur(p.amount)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Truck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Suppléments transport ({sector.toUpperCase()})
            </h3>
            <div className="divide-y divide-slate-100 text-xs dark:divide-slate-800">
              {(transportList || []).map((t, i) => (
                <div
                  key={`${t.group}-${t.label}-${i}`}
                  className="flex items-center justify-between gap-2 py-2"
                >
                  <div>
                    <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {t.group}
                    </span>
                    <span className="text-slate-700 dark:text-slate-300">{t.label}</span>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {fmtEur(t.tarif)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
