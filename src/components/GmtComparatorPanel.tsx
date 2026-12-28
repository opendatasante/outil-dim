"use client";

import {
  ArrowLeftRight,
  ChevronDown,
  Download,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  computeGmtValuation,
  formatEur as fmtEur,
  isShortStayGmt,
  isSingleDayForfait,
  ONC_DAILY_AMOUNT,
  SHORT_STAY_MAX_DAYS,
} from "@/lib/smrCalc";
import {
  buildCompareCsv,
  buildCompareSummary,
  COMPARISON_MILESTONES,
  MAX_COMPARE_ITEMS,
  type ComparableGmtRow,
  type ComparedGmtEntry,
} from "@/lib/smrCompare";
import { useTheme } from "./ThemeProvider";

type CurveMode = "total" | "perDay" | "delta";
type MatrixView = "all" | "valorisation" | "parametres" | "jalons";

function fmtSignedEur(val: number, digits = 2): string {
  if (Math.abs(val) < 0.005) return "0,00 €";
  return `${val > 0 ? "+" : ""}${fmtEur(val, digits)}`;
}

function fmtSignedPct(val: number | null): string {
  if (val === null || !Number.isFinite(val)) return "—";
  if (Math.abs(val) < 0.05) return "0,0 %";
  return `${val > 0 ? "+" : ""}${val.toFixed(1).replace(".", ",")} %`;
}

function MultiCurveChart({
  items,
  refItem,
  days,
  factor,
  oncSupplement,
  horizon,
  curveMode,
  onSelectDay,
  onChangeHorizon,
  onChangeCurveMode,
}: {
  items: ComparedGmtEntry[];
  refItem: ComparedGmtEntry;
  days: number;
  factor: number;
  oncSupplement: boolean;
  horizon: number;
  curveMode: CurveMode;
  onSelectDay: (d: number) => void;
  onChangeHorizon: (h: number) => void;
  onChangeCurveMode: (m: CurveMode) => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [hoverDay, setHoverDay] = useState<number | null>(null);

  const effectiveMax = Math.max(horizon, days);
  const startDay = 1;
  const sampleDays = useMemo(
    () => Array.from({ length: effectiveMax - startDay + 1 }, (_, i) => startDay + i),
    [effectiveMax],
  );

  const seriesData = useMemo(() => {
    const refMap = new Map<number, number>();
    for (const d of sampleDays) {
      const rv = computeGmtValuation(refItem.row, d, factor, {
        weeklyGmt: refItem.row.weeklyGmt,
        oncSupplement,
      });
      refMap.set(d, rv.adjustedAmount);
    }

    return items.map((entry) => {
      const shortStay = isShortStayGmt(entry.row);
      const pts = sampleDays
        .filter((d) => !shortStay || d <= SHORT_STAY_MAX_DAYS)
        .map((d) => {
          const v = computeGmtValuation(entry.row, d, factor, {
            weeklyGmt: entry.row.weeklyGmt,
            oncSupplement,
          });
          const total = v.adjustedAmount;
          const perDay = v.isSingleDayHtp ? v.perUnitAmount : total / Math.max(1, d);
          const delta = total - (refMap.get(d) ?? 0);
          const val = curveMode === "total" ? total : curveMode === "perDay" ? perDay : delta;
          return { d, val, total, perDay, delta, zone: v.zone };
        });
      return { entry, pts, shortStay };
    });
  }, [items, refItem, sampleDays, factor, oncSupplement, curveMode]);

  const { minVal, maxVal } = useMemo(() => {
    const allVals = seriesData.flatMap((s) => s.pts.map((p) => p.val));
    if (curveMode === "delta") {
      const rawMin = Math.min(0, ...allVals);
      const rawMax = Math.max(0, ...allVals);
      const pad = Math.max(200, (rawMax - rawMin) * 0.12);
      return { minVal: rawMin - pad, maxVal: rawMax + pad };
    }
    const rawMax = Math.max(100, ...allVals);
    return { minVal: 0, maxVal: rawMax * 1.08 };
  }, [seriesData, curveMode]);

  const W = 680;
  const H = 268;
  const PAD = { top: 20, right: 18, bottom: 32, left: 68 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const x = (d: number) =>
    PAD.left + ((d - startDay) / Math.max(1, effectiveMax - startDay)) * innerW;
  const y = (v: number) =>
    PAD.top + innerH - ((v - minVal) / Math.max(1, maxVal - minVal)) * innerH;

  const gridStroke = isDark ? "#334155" : "#e2e8f0";
  const zeroStroke = isDark ? "#94a3b8" : "#475569";
  const axisText = isDark ? "#94a3b8" : "#64748b";
  const cursorStroke = isDark ? "#e2e8f0" : "#0f172a";
  const haloFill = isDark ? "#0f172a" : "#ffffff";
  const j90Color = isDark ? "#c084fc" : "#7e22ce";

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => minVal + (maxVal - minVal) * t);
  const xTickStep = effectiveMax <= 60 ? 10 : effectiveMax <= 120 ? 20 : 30;
  const xTicks: number[] = [1];
  for (let d = xTickStep; d < effectiveMax; d += xTickStep) {
    if (effectiveMax - d >= xTickStep * 0.45) xTicks.push(d);
  }
  xTicks.push(effectiveMax);

  const inspectDay = Math.min(effectiveMax, Math.max(startDay, hoverDay ?? days));
  const inspectRows = useMemo(() => {
    return seriesData
      .map((s) => {
        const pt = s.pts.find((p) => p.d === inspectDay) || null;
        return { entry: s.entry, pt, outOfRange: s.shortStay && inspectDay > SHORT_STAY_MAX_DAYS };
      })
      .sort((a, b) => {
        if (a.pt && !b.pt) return -1;
        if (!a.pt && b.pt) return 1;
        return (b.pt?.val ?? 0) - (a.pt?.val ?? 0);
      });
  }, [seriesData, inspectDay]);

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = (relX - PAD.left) / innerW;
    const d = Math.round(startDay + ratio * (effectiveMax - startDay));
    setHoverDay(Math.min(effectiveMax, Math.max(startDay, d)));
  };

  const formatYTick = (v: number) => {
    if (curveMode === "perDay") return `${Math.round(v)} €/j`;
    const k = v / 1000;
    const sign = curveMode === "delta" && v > 0 ? "+" : "";
    const formatted = Math.abs(k) >= 10 ? String(Math.round(k)) : k.toFixed(1).replace(".", ",");
    return `${sign}${formatted} k€`;
  };

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <div className="flex items-center gap-2">
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            Courbes superposées
          </h4>
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium dark:bg-slate-800">
            {([
              ["total", "Total (€)"],
              ["perDay", "Tarif / j"],
              ["delta", "Écart vs réf."],
            ] as const).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeCurveMode(m)}
                className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                  curveMode === m
                    ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 text-[11px]">
          <span className="mr-1 text-slate-500 dark:text-slate-400">Horizon :</span>
          {[45, 60, 90, 120, 150].map((h) => (
            <button
              key={h}
              type="button"
              onClick={() => onChangeHorizon(h)}
              className={`whitespace-nowrap rounded px-2 py-0.5 font-mono transition ${
                horizon === h
                  ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                  : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
              }`}
            >
              {h}j
            </button>
          ))}
        </div>
      </div>

      {/* Live readout bar for hovered / active day */}
      <div className="mb-2 flex flex-wrap items-center gap-x-4 gap-y-1 border-y border-slate-100 py-1.5 text-[11px] dark:border-slate-800">
        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
          J{inspectDay}
          {hoverDay === null && " (actif)"}
        </span>
        {inspectRows.map(({ entry, pt, outOfRange }) => (
          <span
            key={entry.key}
            className="inline-flex items-center gap-1.5 font-mono tabular-nums text-slate-700 dark:text-slate-300"
          >
            <span className={`h-2 w-2 rounded-full ${entry.color.dotClass}`} />
            <span className="font-semibold">{entry.color.tag}</span>
            <span className="text-slate-500 dark:text-slate-400">{entry.row.gmt}</span>
            {outOfRange || !pt ? (
              <strong className="text-rose-600 dark:text-rose-400">N/A (&gt; 7 j)</strong>
            ) : (
              <strong>
                {curveMode === "total"
                  ? fmtEur(pt.total, 0)
                  : curveMode === "perDay"
                    ? `${fmtEur(pt.perDay, 0)}/j`
                    : fmtSignedEur(pt.delta, 0)}
              </strong>
            )}
          </span>
        ))}
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full cursor-crosshair select-none"
        role="img"
        aria-label="Graphique comparatif des courbes tarifaires GMT"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverDay(null)}
        onClick={() => {
          if (hoverDay !== null) onSelectDay(hoverDay);
        }}
      >
        {/* Horizontal grid */}
        {yTicks.map((tv, i) => (
          <g key={i}>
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
              x={PAD.left - 8}
              y={y(tv) + 3.5}
              textAnchor="end"
              fontSize={10}
              fill={axisText}
              style={{ fontVariantNumeric: "tabular-nums" }}
            >
              {formatYTick(tv)}
            </text>
          </g>
        ))}

        {/* Zero line in delta mode */}
        {curveMode === "delta" && minVal < 0 && maxVal > 0 && (
          <line
            x1={PAD.left}
            x2={W - PAD.right}
            y1={y(0)}
            y2={y(0)}
            stroke={zeroStroke}
            strokeWidth={1.3}
          />
        )}

        {/* J90 cap line */}
        {effectiveMax > 90 && (
          <g>
            <line
              x1={x(90)}
              x2={x(90)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke={j90Color}
              strokeDasharray="4 3"
              strokeWidth={1.1}
              opacity={0.75}
            />
            <text
              x={x(90)}
              y={PAD.top - 5}
              textAnchor="middle"
              fontSize={9.5}
              fontWeight="600"
              fill={j90Color}
            >
              J90 (hebdo 7xxx)
            </text>
          </g>
        )}

        {/* Curves */}
        {seriesData.map(({ entry, pts, shortStay }) => {
          const stroke = isDark ? entry.color.darkStroke : entry.color.lightStroke;
          const d = pts
            .map((p, idx) => `${idx === 0 ? "M" : "L"}${x(p.d).toFixed(1)},${y(p.val).toFixed(1)}`)
            .join(" ");
          const lastPt = pts[pts.length - 1];
          return (
            <g key={entry.key}>
              <path
                d={d}
                fill="none"
                stroke={stroke}
                strokeWidth={entry.isRef ? 2.8 : 2.1}
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity={entry.isRef ? 1 : 0.9}
              />
              {shortStay && lastPt && effectiveMax > SHORT_STAY_MAX_DAYS && (
                <circle
                  cx={x(lastPt.d)}
                  cy={y(lastPt.val)}
                  r={3.2}
                  fill={haloFill}
                  stroke={stroke}
                  strokeWidth={1.8}
                />
              )}
            </g>
          );
        })}

        {/* Vertical inspect cursor */}
        <line
          x1={x(inspectDay)}
          x2={x(inspectDay)}
          y1={PAD.top}
          y2={PAD.top + innerH}
          stroke={cursorStroke}
          strokeWidth={1.1}
          strokeDasharray="2 3"
          opacity={0.65}
        />

        {/* Points at inspect day */}
        {seriesData.map(({ entry, pts }) => {
          const pt = pts.find((p) => p.d === inspectDay);
          if (!pt) return null;
          const stroke = isDark ? entry.color.darkStroke : entry.color.lightStroke;
          return (
            <circle
              key={`pt-${entry.key}`}
              cx={x(pt.d)}
              cy={y(pt.val)}
              r={entry.isRef ? 4.8 : 4}
              fill={stroke}
              stroke={haloFill}
              strokeWidth={1.8}
            />
          );
        })}

        {/* X axis ticks */}
        {xTicks.map((d) => (
          <text
            key={d}
            x={x(d)}
            y={H - 10}
            textAnchor={d === 1 ? "start" : d === effectiveMax ? "end" : "middle"}
            fontSize={10}
            fill={axisText}
            style={{ fontVariantNumeric: "tabular-nums" }}
          >
            J{d}
          </text>
        ))}
      </svg>

      <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
        Survolez pour lire les valeurs exactes · cliquez sur le graphique pour caler la durée simulée sur un jour précis.
      </p>
    </div>
  );
}

function StackedBarsChart({
  items,
  maxTotal,
  onSetRef,
}: {
  items: ComparedGmtEntry[];
  maxTotal: number;
  onSetRef: (key: string) => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const safeMax = Math.max(1, maxTotal);
  const sorted = useMemo(
    () => [...items].sort((a, b) => b.grandTotalAdjusted - a.grandTotalAdjusted),
    [items],
  );
  const hasWeekly = items.some((i) => i.weeklyExtraAdjusted > 0);
  const hasOnc = items.some((i) => i.oncAdjusted > 0);
  const hasTransport = items.some((i) => i.transportAdjusted > 0);

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5">
        <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
          Classement &amp; décomposition
        </h4>
        <div className="flex flex-wrap items-center gap-2.5 text-[10px] text-slate-500 dark:text-slate-400">
          <span>Principal GMT</span>
          {hasWeekly && <span className="text-purple-700 dark:text-purple-300">· &gt;J90 (7xxx)</span>}
          {hasOnc && <span className="text-fuchsia-700 dark:text-fuchsia-300">· ONC</span>}
          {hasTransport && <span className="text-slate-600 dark:text-slate-300">· Transport</span>}
        </div>
      </div>

      <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
        {sorted.map((entry) => {
          const wMain = (entry.mainAdjusted / safeMax) * 100;
          const wWeekly = (entry.weeklyExtraAdjusted / safeMax) * 100;
          const wOnc = (entry.oncAdjusted / safeMax) * 100;
          const wTrans = (entry.transportAdjusted / safeMax) * 100;
          const barColor = isDark ? entry.color.darkStroke : entry.color.lightStroke;
          return (
            <div key={entry.key} className="py-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className="font-mono text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    #{entry.rank}
                  </span>
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${entry.color.dotClass}`} />
                  <button
                    type="button"
                    onClick={() => onSetRef(entry.key)}
                    title={entry.isRef ? "GMT de référence actuel" : "Définir comme référence des écarts"}
                    className="truncate text-left font-mono text-xs font-semibold text-slate-900 hover:underline dark:text-slate-100"
                  >
                    {entry.color.tag} · GMT {entry.row.gmt}
                    <span className="ml-1.5 font-normal text-slate-500 dark:text-slate-400">
                      {entry.row.gme}
                    </span>
                  </button>
                  {entry.isRef && (
                    <span className="text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                      Réf.
                    </span>
                  )}
                </div>
                <div className="shrink-0 text-right font-mono tabular-nums">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {fmtEur(entry.grandTotalAdjusted)}
                  </span>
                </div>
              </div>

              {/* Stacked horizontal bar */}
              <div className="mt-1.5 flex h-3 w-full overflow-hidden rounded bg-slate-100 dark:bg-slate-800">
                <div
                  style={{ width: `${wMain}%`, backgroundColor: barColor }}
                  title={`Principal GMT : ${fmtEur(entry.mainAdjusted)}`}
                />
                {wWeekly > 0 && (
                  <div
                    style={{ width: `${wWeekly}%` }}
                    className="bg-purple-600 dark:bg-purple-400"
                    title={`Complément > J90 : ${fmtEur(entry.weeklyExtraAdjusted)}`}
                  />
                )}
                {wOnc > 0 && (
                  <div
                    style={{ width: `${wOnc}%` }}
                    className="bg-fuchsia-500 dark:bg-fuchsia-400"
                    title={`Supplément ONC : ${fmtEur(entry.oncAdjusted)}`}
                  />
                )}
                {wTrans > 0 && (
                  <div
                    style={{ width: `${wTrans}%` }}
                    className="bg-slate-400 dark:bg-slate-500"
                    title={`Transport : ${fmtEur(entry.transportAdjusted)}`}
                  />
                )}
              </div>

              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] tabular-nums text-slate-500 dark:text-slate-400">
                <span className={entry.valuation.isShortStayOutOfRange ? "text-rose-600 dark:text-rose-400" : ""}>
                  {fmtEur(entry.valuation.perUnitAmount)} {entry.valuation.unitLabel} ·{" "}
                  {entry.valuation.zone}
                </span>
                {entry.isRef ? (
                  <span className="text-indigo-700 dark:text-indigo-300">Base de comparaison</span>
                ) : (
                  <span
                    className={
                      entry.deltaVsRef > 0
                        ? "font-semibold text-emerald-700 dark:text-emerald-400"
                        : entry.deltaVsRef < 0
                          ? "font-semibold text-rose-600 dark:text-rose-400"
                          : ""
                    }
                  >
                    {fmtSignedEur(entry.deltaVsRef)} ({fmtSignedPct(entry.deltaPctVsRef)})
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function GmtComparatorPanel({
  items,
  activeRow,
  refKey,
  days,
  factor,
  sector,
  oncSupplement,
  transportAdjusted,
  onSetRefKey,
  onRemoveItem,
  onAddActive,
  onClearAll,
  onSelectDay,
}: {
  items: ComparableGmtRow[];
  activeRow: ComparableGmtRow | null;
  refKey: string | null;
  days: number;
  factor: number;
  sector: "daf" | "oqn";
  oncSupplement: boolean;
  transportAdjusted: number;
  onSetRefKey: (key: string) => void;
  onRemoveItem: (key: string) => void;
  onAddActive: () => void;
  onClearAll: () => void;
  onSelectDay: (d: number) => void;
}) {
  const [curveMode, setCurveMode] = useState<CurveMode>("total");
  const [horizon, setHorizon] = useState<number>(120);
  const [matrixView, setMatrixView] = useState<MatrixView>("all");
  const [showMilestoneDeltas, setShowMilestoneDeltas] = useState(true);
  const [isExpanded, setIsExpanded] = useState(false);

  const summary = useMemo(
    () =>
      buildCompareSummary(items, refKey, days, factor, {
        oncSupplement,
        transportAdjusted,
      }),
    [items, refKey, days, factor, oncSupplement, transportAdjusted],
  );

  const refItem = summary.items.find((i) => i.isRef) || summary.items[0] || null;
  const activeKey = activeRow ? `${activeRow.gmt}-${activeRow.gme}` : null;
  const activeAlreadyIn =
    activeKey !== null && summary.items.some((i) => i.key === activeKey);
  const canAddActive =
    activeRow !== null && !activeAlreadyIn && summary.items.length < MAX_COMPARE_ITEMS;

  const handleExportCsv = () => {
    const csv = buildCompareCsv(summary, days, factor, sector);
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `comparatif-gmt-${sector}-${days}j.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (summary.items.length === 0) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-slate-300 bg-white/60 px-4 py-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <ArrowLeftRight className="h-4 w-4 text-slate-400" />
          <span>
            Comparateur multi-GMT (jusqu&apos;à {MAX_COMPARE_ITEMS} sélections) : cliquez sur{" "}
            <strong>Comparer</strong> dans la liste pour superposer les courbes et comparer tous les
            paramètres.
          </span>
        </div>
        {canAddActive && activeRow && (
          <button
            type="button"
            onClick={onAddActive}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-600 dark:hover:text-teal-300"
          >
            <Plus className="h-3.5 w-3.5" />
            Ajouter GMT {activeRow.gmt}
          </button>
        )}
      </div>
    );
  }

  const showValSection = matrixView === "all" || matrixView === "valorisation";
  const showParamSection = matrixView === "all" || matrixView === "parametres";
  const showJalonsSection = matrixView === "all" || matrixView === "jalons";

  const minMaxAtRow = (values: (number | null)[]) => {
    const nums = values.filter((v): v is number => v !== null && Number.isFinite(v));
    if (nums.length < 2) return { min: null, max: null };
    const min = Math.min(...nums);
    const max = Math.max(...nums);
    if (Math.abs(max - min) < 0.01) return { min: null, max: null };
    return { min, max };
  };

  const renderNumberRow = (
    label: string,
    getVal: (e: ComparedGmtEntry) => number | null,
    formatFn: (v: number | null, e: ComparedGmtEntry) => string,
    options?: { highlightExtrema?: boolean; bold?: boolean; hint?: string },
  ) => {
    const vals = summary.items.map(getVal);
    const { min, max } = options?.highlightExtrema ? minMaxAtRow(vals) : { min: null, max: null };
    return (
      <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
        <th
          scope="row"
          className="sticky left-0 z-10 bg-white px-3 py-2 text-left text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300"
        >
          <div>{label}</div>
          {options?.hint && (
            <div className="text-[10px] font-normal text-slate-400 dark:text-slate-500">
              {options.hint}
            </div>
          )}
        </th>
        {summary.items.map((e, i) => {
          const v = vals[i];
          const isMax = max !== null && v !== null && Math.abs(v - max) < 0.01;
          const isMin = min !== null && v !== null && Math.abs(v - min) < 0.01;
          return (
            <td
              key={e.key}
              className={`px-3 py-2 text-right font-mono text-xs tabular-nums ${
                e.isRef ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
              } ${
                options?.bold
                  ? "font-bold text-slate-900 dark:text-slate-100"
                  : isMax
                    ? "font-semibold text-emerald-700 dark:text-emerald-400"
                    : isMin
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-slate-700 dark:text-slate-300"
              }`}
            >
              {formatFn(v, e)}
            </td>
          );
        })}
      </tr>
    );
  };

  const renderTextRow = (
    label: string,
    getVal: (e: ComparedGmtEntry) => string,
    opts?: { mono?: boolean },
  ) => (
    <tr className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
      <th
        scope="row"
        className="sticky left-0 z-10 bg-white px-3 py-2 text-left text-xs font-medium text-slate-600 dark:bg-slate-900 dark:text-slate-300"
      >
        {label}
      </th>
      {summary.items.map((e) => (
        <td
          key={e.key}
          className={`px-3 py-2 text-right text-xs text-slate-700 dark:text-slate-300 ${
            e.isRef ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
          } ${opts?.mono ? "font-mono tabular-nums" : ""}`}
        >
          {getVal(e)}
        </td>
      ))}
    </tr>
  );

  const unitWord = summary.items.every((i) => isSingleDayForfait(i.row))
    ? "venue(s)"
    : "jour(s)";

  return (
    <section
      aria-label="Comparateur multi-GMT"
      className="rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <ArrowLeftRight className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            Comparateur multi-GMT ({summary.items.length}/{MAX_COMPARE_ITEMS})
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {sector.toUpperCase()} · {days} {unitWord} · Facteur × {factor.toFixed(4)}
            {summary.items.length >= 2 && (
              <>
                {" "}
                · Écart min–max :{" "}
                <span className="font-mono font-semibold text-slate-700 dark:text-slate-200">
                  {fmtEur(summary.spreadTotal)}
                  {summary.spreadPct !== null
                    ? ` (${summary.spreadPct.toFixed(1).replace(".", ",")} %)`
                    : ""}
                </span>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canAddActive && activeRow && (
            <button
              type="button"
              onClick={onAddActive}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-600 dark:hover:text-teal-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Ajouter GMT {activeRow.gmt}
            </button>
          )}
          <button
            type="button"
            onClick={() => setIsExpanded((v) => !v)}
            aria-expanded={isExpanded}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-1.5 text-xs font-medium text-teal-800 transition hover:border-teal-300 hover:bg-teal-100/70 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:border-teal-700"
          >
            {isExpanded ? "Replier" : "Afficher le comparatif"}
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${isExpanded ? "rotate-180" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Download className="h-3.5 w-3.5" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-950/50 dark:hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Vider
          </button>
        </div>
      </div>

      {/* Selected GMT strip */}
      <div
        className={`flex flex-wrap items-center gap-2 bg-slate-50/50 px-5 py-2.5 dark:bg-slate-950/40 ${
          isExpanded ? "border-b border-slate-100 dark:border-slate-800" : "rounded-b-2xl"
        }`}
      >
        {summary.items.map((entry) => (
          <div
            key={entry.key}
            className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1 text-xs ${
              entry.isRef
                ? "border-indigo-300 bg-indigo-50/80 dark:border-indigo-700 dark:bg-indigo-950/50"
                : "border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900"
            }`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${entry.color.dotClass}`} />
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {entry.color.tag} · {entry.row.gmt}
            </span>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {entry.row.gme}
            </span>
            <button
              type="button"
              onClick={() => onSetRefKey(entry.key)}
              title={entry.isRef ? "Référence actuelle" : "Définir comme référence des écarts"}
              aria-label={`Définir GMT ${entry.row.gmt} comme référence`}
              className={`rounded p-0.5 transition ${
                entry.isRef
                  ? "text-indigo-600 dark:text-indigo-400"
                  : "text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400"
              }`}
            >
              <Star className={`h-3.5 w-3.5 ${entry.isRef ? "fill-current" : ""}`} />
            </button>
            <button
              type="button"
              onClick={() => onRemoveItem(entry.key)}
              aria-label={`Retirer GMT ${entry.row.gmt} du comparateur`}
              className="rounded p-0.5 text-slate-400 transition hover:text-rose-600 dark:hover:text-rose-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}

        {summary.hasMixedModes && (
          <span className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
            Attention : mélange HC (séjour) et HTP (venue × durée).
          </span>
        )}
      </div>

      {isExpanded && (
        <>
      {/* Charts Section */}
      {refItem && summary.items.length >= 2 ? (
        <div className="grid gap-6 border-b border-slate-100 p-5 dark:border-slate-800 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <MultiCurveChart
              items={summary.items}
              refItem={refItem}
              days={days}
              factor={factor}
              oncSupplement={oncSupplement}
              horizon={horizon}
              curveMode={curveMode}
              onSelectDay={onSelectDay}
              onChangeHorizon={setHorizon}
              onChangeCurveMode={setCurveMode}
            />
          </div>
          <div className="lg:col-span-5 lg:border-l lg:border-slate-100 lg:pl-6 dark:lg:border-slate-800">
            <StackedBarsChart
              items={summary.items}
              maxTotal={summary.maxTotal}
              onSetRef={onSetRefKey}
            />
          </div>
        </div>
      ) : (
        <div className="border-b border-slate-100 px-5 py-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
          Sélectionnez au moins <strong>un 2e GMT</strong> (jusqu&apos;à {MAX_COMPARE_ITEMS}) dans la
          liste ci-dessous pour afficher les courbes comparatives superposées et le classement
          détaillé.
        </div>
      )}

      {/* Exhaustive Comparative Matrix */}
      <div className="p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Tableau comparatif exhaustif
            </h4>
            <div className="flex rounded-lg bg-slate-100 p-0.5 text-[11px] font-medium dark:bg-slate-800">
              {([
                ["all", "Tout afficher"],
                ["valorisation", "Valorisation"],
                ["parametres", "Paramètres arrêtés"],
                ["jalons", "Jalons J0–J120"],
              ] as const).map(([v, label]) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setMatrixView(v)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 transition ${
                    matrixView === v
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {showJalonsSection && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
              <input
                type="checkbox"
                checked={showMilestoneDeltas}
                onChange={(e) => setShowMilestoneDeltas(e.target.checked)}
                className="accent-teal-600"
              />
              Afficher les écarts (%) par jalon
            </label>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
          <table className="w-full min-w-[640px] border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 dark:border-slate-800 dark:bg-slate-800/70">
                <th className="sticky left-0 z-20 min-w-[210px] bg-slate-50 px-3 py-2.5 text-left text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  Indicateur
                </th>
                {summary.items.map((e) => (
                  <th
                    key={e.key}
                    className={`min-w-[148px] px-3 py-2.5 text-right ${
                      e.isRef ? "bg-indigo-50/70 dark:bg-indigo-950/40" : ""
                    }`}
                  >
                    <div className="flex items-center justify-end gap-1.5">
                      <span className={`h-2 w-2 rounded-full ${e.color.dotClass}`} />
                      <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                        {e.color.tag} · GMT {e.row.gmt}
                      </span>
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] font-normal text-slate-500 dark:text-slate-400">
                      {e.row.gme}
                      {e.isRef ? " · Réf." : ""}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {/* Identification */}
              <tr className="bg-slate-50/60 dark:bg-slate-800/30">
                <td
                  colSpan={summary.items.length + 1}
                  className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                >
                  Identification &amp; profil
                </td>
              </tr>
              {renderTextRow("Type de tarification", (e) => e.typeLabel)}
              {summary.items.some((i) => i.gn === "2303") &&
                renderTextRow("Déclinaison soins palliatifs", (e) => {
                  if (e.valuation.palliativeVariant) return e.valuation.palliativeVariant.shortLabel;
                  if (e.gn === "2303" && e.row.gmt.startsWith("7")) return "Tarif unique (> J90)";
                  return "—";
                })}
              {renderTextRow(
                "Décomposition GME",
                (e) =>
                  `GN\u00a0${e.gmeParts.gn} · GR\u00a0${e.gmeParts.gr} · Niv.\u00a0${e.gmeParts.gl} · Sév.\u00a0${e.gmeParts.gs}`,
                { mono: true },
              )}
              {renderTextRow("Éligibilité ONC (17 €/j)", (e) =>
                e.oncEligible ? "Oui (UM 62C / 56C)" : "Non",
              )}
              {renderTextRow("Libellé officiel", (e) => e.row.label)}

              {/* Valorisation */}
              {showValSection && (
                <>
                  <tr className="bg-slate-50/60 dark:bg-slate-800/30">
                    <td
                      colSpan={summary.items.length + 1}
                      className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Valorisation simulée à {days} {unitWord} (facteur × {factor.toFixed(4)})
                    </td>
                  </tr>
                  {renderTextRow("Rang (recette totale)", (e) => `#${e.rank} / ${summary.items.length}`, {
                    mono: true,
                  })}
                  {renderTextRow("Zone tarifaire active", (e) => e.valuation.zone)}
                  {renderNumberRow("Recette principale GMT", (e) => e.mainAdjusted, (v) => fmtEur(v), {
                    highlightExtrema: true,
                  })}
                  {summary.items.some((i) => i.weeklyExtraAdjusted > 0) &&
                    renderNumberRow(
                      "Complément > J90 (7xxx)",
                      (e) => e.weeklyExtraAdjusted,
                      (v) => (v && v > 0 ? fmtEur(v) : "—"),
                    )}
                  {oncSupplement &&
                    renderNumberRow(
                      `Supplément ONC (${ONC_DAILY_AMOUNT} €/j)`,
                      (e) => e.oncAdjusted,
                      (v) => (v && v > 0 ? fmtEur(v) : "—"),
                    )}
                  {transportAdjusted > 0 &&
                    renderNumberRow(
                      "Suppléments transport",
                      (e) => e.transportAdjusted,
                      (v) => fmtEur(v),
                    )}
                  {renderNumberRow(
                    "Total général ajusté",
                    (e) => e.grandTotalAdjusted,
                    (v) => fmtEur(v),
                    { bold: true, highlightExtrema: true },
                  )}
                  {renderNumberRow(
                    "Recette moyenne / unité",
                    (e) => e.valuation.perUnitAmount,
                    (v, e) => `${fmtEur(v)} ${e.valuation.unitLabel}`,
                    { highlightExtrema: true },
                  )}
                  {renderNumberRow(
                    "Écart vs référence (€)",
                    (e) => (e.isRef ? 0 : e.deltaVsRef),
                    (v, e) => (e.isRef ? "Référence" : fmtSignedEur(v ?? 0)),
                  )}
                  {renderNumberRow(
                    "Écart vs référence (%)",
                    (e) => (e.isRef ? 0 : e.deltaPctVsRef),
                    (v, e) => (e.isRef ? "—" : fmtSignedPct(v)),
                  )}
                  {renderNumberRow(
                    "Écart unitaire vs réf.",
                    (e) => (e.isRef ? 0 : e.deltaPerUnitVsRef),
                    (v, e) => (e.isRef ? "—" : `${fmtSignedEur(v ?? 0)} ${e.valuation.unitLabel}`),
                  )}
                  {renderTextRow(
                    "Seuil de croisement vs réf.",
                    (e) => {
                      if (e.isRef) return "Référence";
                      const maxLabel =
                        isShortStayGmt(e.row) || isShortStayGmt(refItem?.row ?? e.row)
                          ? `J1–J${SHORT_STAY_MAX_DAYS}`
                          : "J1–J150";
                      if (e.crossovers.length === 0) return `Aucun (${maxLabel})`;
                      return e.crossovers
                        .map((c) => `J${c.day} (${c.direction === "above" ? "passe >" : "passe <"})`)
                        .join(", ");
                    },
                    { mono: true },
                  )}
                  {renderTextRow("Formule appliquée", (e) => e.valuation.formula, { mono: true })}
                </>
              )}

              {/* Official raw parameters */}
              {showParamSection && (
                <>
                  <tr className="bg-slate-50/60 dark:bg-slate-800/30">
                    <td
                      colSpan={summary.items.length + 1}
                      className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Paramètres officiels bruts (arrêté SMR 2026)
                    </td>
                  </tr>
                  {renderNumberRow("DZF (début ZF)", (e) => e.row.dzf, (v) => (v !== null ? `${v} j` : "—"))}
                  {renderNumberRow("FZF (fin ZF)", (e) => e.row.fzf, (v) => (v !== null ? `${v} j` : "—"))}
                  {renderNumberRow("Largeur zone forfaitaire", (e) => e.zfWidth, (v) => (v !== null ? `${v} j` : "Sans ZF"))}
                  {renderNumberRow("TZB (tarif zone basse)", (e) => e.row.tzb, (v) => fmtEur(v), {
                    highlightExtrema: true,
                  })}
                  {renderNumberRow("SZB (suppl. / jour ZB)", (e) => e.row.szb, (v) => (v !== null ? `${fmtEur(v)} / j` : "—"), {
                    highlightExtrema: true,
                  })}
                  {renderNumberRow("TZF1 (semaine 1 ZF)", (e) => e.row.tzf1, (v) => fmtEur(v), {
                    highlightExtrema: true,
                  })}
                  {renderNumberRow("TZF2 (semaine 2 ZF)", (e) => e.row.tzf2, (v) => fmtEur(v))}
                  {renderNumberRow("TZF3 (semaine 3 ZF)", (e) => e.row.tzf3, (v) => fmtEur(v))}
                  {renderNumberRow("SZH (suppl. / jour ZH)", (e) => e.row.szh, (v) => (v !== null ? `${fmtEur(v)} / j` : "—"), {
                    highlightExtrema: true,
                  })}
                  {renderTextRow(
                    "GMT hebdomadaire (> J90)",
                    (e) =>
                      e.row.weeklyGmt
                        ? `GMT ${e.row.weeklyGmt.gmt} (${fmtEur(e.row.weeklyGmt.szb)} / j)`
                        : "—",
                    { mono: true },
                  )}
                </>
              )}

              {/* Milestones */}
              {showJalonsSection && (
                <>
                  <tr className="bg-slate-50/60 dark:bg-slate-800/30">
                    <td
                      colSpan={summary.items.length + 1}
                      className="px-3 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200"
                    >
                      Jalons comparatifs (recette GMT ajustée € hors transport)
                    </td>
                  </tr>
                  {COMPARISON_MILESTONES.map((md) => {
                    const mVals = summary.items.map((e) => {
                      const m = e.milestones.find((x) => x.day === md);
                      return m && m.applicable ? m.adjustedTotal : null;
                    });
                    const { min, max } = minMaxAtRow(mVals);
                    const isCurrent = md === days;
                    return (
                      <tr
                        key={`m-${md}`}
                        className={
                          isCurrent
                            ? "bg-teal-50/60 dark:bg-teal-950/30"
                            : "hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        }
                      >
                        <th
                          scope="row"
                          className={`sticky left-0 z-10 px-3 py-2 text-left text-xs font-medium ${
                            isCurrent
                              ? "bg-teal-50 font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-200"
                              : "bg-white text-slate-600 dark:bg-slate-900 dark:text-slate-300"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => onSelectDay(md)}
                            className="hover:underline"
                            title={`Simuler à ${md} jour(s)`}
                          >
                            {md === 0 ? "J0 (HC)" : `J${md}`}
                            {isCurrent ? " · actif" : ""}
                          </button>
                        </th>
                        {summary.items.map((e, i) => {
                          const m = e.milestones.find((x) => x.day === md);
                          const val = mVals[i];
                          const isMax = max !== null && val !== null && Math.abs(val - max) < 0.01;
                          const isMin = min !== null && val !== null && Math.abs(val - min) < 0.01;
                          return (
                            <td
                              key={`${e.key}-m-${md}`}
                              className={`px-3 py-2 text-right font-mono text-xs tabular-nums ${
                                e.isRef ? "bg-indigo-50/40 dark:bg-indigo-950/20" : ""
                              }`}
                            >
                              {!m || !m.applicable ? (
                                <span className="text-slate-400">
                                  {m?.zone.startsWith("N/A") ? m.zone : "N/A"}
                                </span>
                              ) : (
                                <>
                                  <div
                                    className={
                                      isMax
                                        ? "font-semibold text-emerald-700 dark:text-emerald-400"
                                        : isMin
                                          ? "text-rose-600 dark:text-rose-400"
                                          : "text-slate-800 dark:text-slate-200"
                                    }
                                  >
                                    {fmtEur(m.adjustedTotal, 0)}
                                  </div>
                                  {showMilestoneDeltas && !e.isRef && m.deltaPctVsRef !== null && (
                                    <div
                                      className={`text-[10px] ${
                                        m.deltaVsRef > 0
                                          ? "text-emerald-700/90 dark:text-emerald-400/90"
                                          : m.deltaVsRef < 0
                                            ? "text-rose-600/90 dark:text-rose-400/90"
                                            : "text-slate-400"
                                      }`}
                                    >
                                      {fmtSignedPct(m.deltaPctVsRef)}
                                    </div>
                                  )}
                                </>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </>
              )}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          Cliquez sur un jalon (J0, J7, …) pour caler la simulation. La hiérarchie HC entre niveaux de lourdeur et de sévérité s&apos;observe sur la recette moyenne au séjour, pas sur TZF1 seul.
        </p>
      </div>
        </>
      )}
    </section>
  );
}
