"use client";

import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildTemporalModel,
  getGranularityOptions,
  type TemporalGranularity,
  type TemporalKpiTimelineData,
  type TemporalMetricId,
  type TemporalMountainSeries,
  type TemporalUnit,
} from "@/lib/rhsTemporal";
import type { RhsCodeRefMap, RhsStay } from "@/lib/rhsTypes";
import {
  DistributionBarList,
  DmsHistogramChart,
  SeverityRingChart,
} from "./RhsCharts";
import {
  AvqStackedRow,
  DiagRankCard,
  WeekdayHcChart,
  WeekdayHtpChart,
} from "./RhsClinicalAnalysisView";

const AVQ_LEGEND = [
  { score: 1, label: "1 · Indépendant", dot: "bg-emerald-500" },
  { score: 2, label: "2 · Supervision", dot: "bg-sky-500" },
  { score: 3, label: "3 · Assist. partielle", dot: "bg-amber-500" },
  { score: 4, label: "4 · Dép. totale", dot: "bg-rose-600" },
] as const;

/**
 * Construit un chemin SVG lissé (courbe cubique à tangentes bornées) sans dépassement excessif.
 */
function buildSmoothCurvePath(pts: { x: number; y: number }[]): string {
  if (pts.length === 0) return "";
  if (pts.length === 1) return `M ${pts[0].x} ${pts[0].y}`;
  const parts = [`M ${pts[0].x.toFixed(2)} ${pts[0].y.toFixed(2)}`];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const dx = (p1.x - p0.x) * 0.42;
    parts.push(
      `C ${(p0.x + dx).toFixed(2)} ${p0.y.toFixed(2)}, ${(p1.x - dx).toFixed(2)} ${p1.y.toFixed(2)}, ${p1.x.toFixed(2)} ${p1.y.toFixed(2)}`,
    );
  }
  return parts.join(" ");
}

function formatAxisNumber(val: number, unit: TemporalUnit): string {
  const abs = Math.abs(val);
  if (unit === "€" && abs >= 1000) {
    const k = abs / 1000;
    const str = k.toLocaleString("fr-FR", {
      minimumFractionDigits: k < 10 && k % 1 !== 0 ? 1 : 0,
      maximumFractionDigits: k < 10 ? 1 : 0,
    });
    return `${val < 0 ? "−" : val > 0 ? "+" : ""}${str} k€`;
  }
  const sign = val > 0 ? "+" : val < 0 ? "−" : "";
  const body = abs.toLocaleString("fr-FR", {
    maximumFractionDigits: unit === "€" ? 0 : 1,
  });
  return unit === "nb" ? `${sign}${body}` : `${sign}${body} ${unit}`;
}

function formatDelta(delta: number, unit: TemporalUnit): string {
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "";
  const abs = Math.abs(delta).toLocaleString("fr-FR", {
    minimumFractionDigits: unit === "€" || Math.abs(delta) % 1 === 0 ? 0 : 1,
    maximumFractionDigits: unit === "€" ? 0 : 1,
  });
  return unit === "nb" ? `${sign}${abs}` : `${sign}${abs} ${unit}`;
}

function formatValue(val: number, unit: TemporalUnit): string {
  if (unit === "pts") return `${val.toLocaleString("fr-FR")}%`;
  if (unit === "€") return `${Math.round(val).toLocaleString("fr-FR")} €`;
  if (unit === "nb") return val.toLocaleString("fr-FR");
  return `${val.toLocaleString("fr-FR")} ${unit}`;
}

function isKpiTimelineKind(kind: string): boolean {
  return (
    kind === "kpiStays" ||
    kind === "kpiDays" ||
    kind === "kpiQuality" ||
    kind === "kpiCsar" ||
    kind === "kpiValorisation" ||
    kind === "kpiAge" ||
    kind === "kpiEntriesExits" ||
    kind === "kpiDmsIqr" ||
    kind === "kpiCsarActs" ||
    kind === "kpiNoCsar" ||
    kind === "kpiJpMismatch" ||
    kind === "kpiHtpWeekend"
  );
}

function KpiTimelineBarChart({
  data,
  selectedIdx,
  isGlobalMode,
  onSelectIndex,
}: {
  data: TemporalKpiTimelineData;
  selectedIdx: number;
  isGlobalMode: boolean;
  onSelectIndex: (idx: number) => void;
}) {
  const maxVal = Math.max(
    1,
    data.baseline * 1.15,
    ...data.items.map((it) => it.total),
  );
  const baselineBottomPct = Math.max(0, Math.min(100, (data.baseline / maxVal) * 100));

  const formatBarLabel = (val: number) => {
    if (data.unit === "€") {
      if (val >= 1000) {
        return `${(val / 1000).toLocaleString("fr-FR", { maximumFractionDigits: val < 10000 ? 1 : 0 })}k`;
      }
      return `${Math.round(val)}`;
    }
    if (data.unit === "pts") {
      return `${val.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}%`;
    }
    return val.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          {data.legend.map((l) => (
            <span key={l.key} className="inline-flex items-center gap-1.5">
              <span className={`h-2.5 w-2.5 rounded-xs ${l.colorClass}`} />
              {l.label}
            </span>
          ))}
        </div>
        <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
          {data.baselineLabel} : {formatValue(data.baseline, data.unit)}
        </span>
      </div>

      <div className="relative flex h-36 items-end gap-1.5 border-b border-slate-200 px-1 pb-0.5 pt-6 dark:border-slate-800">
        {/* Dashed baseline guide anchored strictly to the bar-height plot area */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0.5 top-6">
          <div
            className="absolute inset-x-0 border-t border-dashed border-slate-400/75 dark:border-slate-500/75"
            style={{ bottom: `${baselineBottomPct}%` }}
          />
        </div>

        {data.items.map((it, idx) => {
          const isSelected = !isGlobalMode && idx === selectedIdx;
          const totalPct = it.total > 0 ? Math.max(4, (it.total / maxVal) * 100) : 1.5;
          return (
            <button
              key={it.bucketKey}
              type="button"
              onClick={() => onSelectIndex(idx)}
              title={`${it.label} : ${formatValue(it.total, data.unit)}`}
              className={`group flex h-full flex-1 flex-col items-center justify-end focus:outline-none ${
                isGlobalMode
                  ? "opacity-90 hover:opacity-100"
                  : isSelected
                    ? "opacity-100"
                    : "opacity-45 hover:opacity-80"
              } transition-opacity`}
            >
              <div className="relative flex h-full w-full flex-col items-center justify-end gap-1">
                <span
                  className={`relative z-10 font-mono text-[10px] leading-none tabular-nums ${
                    isSelected
                      ? "font-bold text-slate-900 dark:text-slate-100"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                >
                  {it.total > 0 ? formatBarLabel(it.total) : ""}
                </span>
                <div
                  className={`flex w-full max-w-[44px] flex-col-reverse overflow-hidden rounded-t-md ${
                    isSelected
                      ? "ring-2 ring-teal-500/70 ring-offset-1 dark:ring-offset-slate-950"
                      : ""
                  }`}
                  style={{ height: `${totalPct}%` }}
                >
                  {it.total === 0 ? (
                    <div className="h-full w-full bg-slate-200 dark:bg-slate-800" />
                  ) : (
                    it.segments.map((seg) => {
                      if (seg.value <= 0) return null;
                      const segPct = (seg.value / it.total) * 100;
                      return (
                        <div
                          key={seg.key}
                          className={`w-full ${seg.colorClass}`}
                          style={{ height: `${segPct}%` }}
                        />
                      );
                    })
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {data.items.length <= 12 && (
        <div className="flex gap-1.5 px-1 text-center">
          {data.items.map((it, idx) => (
            <button
              key={it.bucketKey}
              type="button"
              onClick={() => onSelectIndex(idx)}
              className={`flex-1 truncate font-mono text-[10px] transition ${
                !isGlobalMode && idx === selectedIdx
                  ? "font-semibold text-teal-700 dark:text-teal-300"
                  : "text-slate-400 hover:text-slate-700 dark:text-slate-500 dark:hover:text-slate-200"
              }`}
            >
              {it.shortLabel}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function deltaToneClass(
  delta: number,
  polarity: TemporalMountainSeries["polarity"],
): string {
  if (Math.abs(delta) < 0.05) return "text-slate-500 dark:text-slate-400";
  if (polarity === "higher-better") {
    return delta > 0
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400";
  }
  if (polarity === "lower-better") {
    return delta < 0
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-rose-600 dark:text-rose-400";
  }
  return "text-teal-700 dark:text-teal-300";
}

function MountainDeltaChart({
  series,
  unit,
  bucketCount,
  selectedIdx,
  isGlobalMode,
  hiddenKeys,
  onSelectIndex,
}: {
  series: TemporalMountainSeries[];
  unit: TemporalUnit;
  bucketCount: number;
  selectedIdx: number;
  isGlobalMode: boolean;
  hiddenKeys: Set<string>;
  onSelectIndex: (idx: number) => void;
}) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const draggingRef = useRef(false);

  const visibleSeries = series.filter((s) => !hiddenKeys.has(s.key));
  const width = 780;
  const height = 136;
  const padLeft = 80;
  const padRight = 16;
  const padTop = 16;
  const padBottom = 16;
  const innerW = width - padLeft - padRight;
  const innerH = height - padTop - padBottom;
  const midY = padTop + innerH / 2;

  const maxAbsDelta = useMemo(() => {
    let m = 0;
    for (const s of visibleSeries) {
      for (const p of s.points) {
        const a = Math.abs(p.delta);
        if (a > m) m = a;
      }
    }
    if (m <= 0) {
      if (unit === "pts") return 10;
      if (unit === "€") return 5000;
      if (unit === "nb") return 10;
      if (unit === "ans") return 5;
      return 2;
    }
    if (unit === "pts") return Math.max(5, Math.ceil(m * 1.15));
    if (unit === "€") return Math.max(500, Math.ceil((m * 1.15) / 500) * 500);
    if (unit === "séj." || unit === "nb" || unit === "ans") return Math.max(1, Math.ceil(m * 1.15));
    return Math.max(1, Math.ceil(m * 1.2 * 10) / 10);
  }, [visibleSeries, unit]);

  const xAt = (idx: number) =>
    bucketCount <= 1 ? padLeft + innerW / 2 : padLeft + (idx / (bucketCount - 1)) * innerW;

  const yAt = (delta: number) => {
    const ratio = Math.max(-1, Math.min(1, delta / maxAbsDelta));
    return midY - ratio * (innerH / 2);
  };

  const resolveIndexFromClientX = (clientX: number) => {
    const svg = svgRef.current;
    if (!svg || bucketCount <= 1) return;
    const rect = svg.getBoundingClientRect();
    const relX = ((clientX - rect.left) / rect.width) * width;
    const ratio = Math.max(0, Math.min(1, (relX - padLeft) / innerW));
    const idx = Math.round(ratio * (bucketCount - 1));
    onSelectIndex(idx);
  };

  const activeX = xAt(Math.max(0, Math.min(bucketCount - 1, selectedIdx)));

  return (
    <div className="relative select-none">
      <div className="pointer-events-none absolute left-1.5 top-2 z-10 w-[72px] whitespace-nowrap text-right font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
        {formatAxisNumber(maxAbsDelta, unit)}
      </div>
      <div className="pointer-events-none absolute left-1.5 top-1/2 z-10 w-[72px] -translate-y-1/2 whitespace-nowrap text-right font-mono text-[10px] font-semibold text-slate-500 dark:text-slate-400">
        0 (moy.)
      </div>
      <div className="pointer-events-none absolute bottom-2 left-1.5 z-10 w-[72px] whitespace-nowrap text-right font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
        {formatAxisNumber(-maxAbsDelta, unit)}
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className={`h-[136px] w-full touch-none rounded-lg border border-slate-200/80 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-950/50 ${
          bucketCount > 1 ? "cursor-ew-resize" : "cursor-default"
        }`}
        onPointerDown={(e) => {
          if (bucketCount <= 1) return;
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          resolveIndexFromClientX(e.clientX);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          resolveIndexFromClientX(e.clientX);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
      >
        {/* Subtle horizontal guides */}
        <line
          x1={padLeft}
          y1={padTop}
          x2={width - padRight}
          y2={padTop}
          stroke="currentColor"
          strokeWidth="1"
          className="text-slate-200/70 dark:text-slate-800"
        />
        <line
          x1={padLeft}
          y1={height - padBottom}
          x2={width - padRight}
          y2={height - padBottom}
          stroke="currentColor"
          strokeWidth="1"
          className="text-slate-200/70 dark:text-slate-800"
        />

        {/* Zero baseline (global average) */}
        <line
          x1={padLeft}
          y1={midY}
          x2={width - padRight}
          y2={midY}
          stroke="currentColor"
          strokeWidth="1.25"
          strokeDasharray="4 4"
          className="text-slate-400 dark:text-slate-600"
        />

        {/* Mountain / valley area curves */}
        {visibleSeries.map((s) => {
          const coords = s.points.map((p, idx) => ({
            x: xAt(idx),
            y: yAt(p.delta),
          }));
          if (coords.length === 0) return null;
          if (coords.length === 1) {
            return (
              <circle
                key={s.key}
                cx={coords[0].x}
                cy={coords[0].y}
                r="5"
                fill={s.stroke}
              />
            );
          }
          const linePath = buildSmoothCurvePath(coords);
          const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(2)} ${midY.toFixed(2)} L ${coords[0].x.toFixed(2)} ${midY.toFixed(2)} Z`;
          return (
            <g key={s.key}>
              <path d={areaPath} fill={s.fill} />
              <path
                d={linePath}
                fill="none"
                stroke={s.stroke}
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          );
        })}

        {/* Active vertical slice line + marker dots */}
        {!isGlobalMode && bucketCount > 0 && (
          <g>
            <line
              x1={activeX}
              y1={padTop - 8}
              x2={activeX}
              y2={height - padBottom + 8}
              stroke="currentColor"
              strokeWidth="1.5"
              className="text-slate-700/75 dark:text-slate-200/75"
            />
            {visibleSeries.map((s) => {
              const p = s.points[selectedIdx];
              if (!p) return null;
              return (
                <circle
                  key={`${s.key}-dot`}
                  cx={activeX}
                  cy={yAt(p.delta)}
                  r="4.5"
                  fill={s.stroke}
                  stroke="#ffffff"
                  strokeWidth="1.75"
                />
              );
            })}
          </g>
        )}
      </svg>
    </div>
  );
}

export function RhsTemporalModal({
  metric,
  stays,
  codeRefs,
  onClose,
}: {
  metric: TemporalMetricId;
  stays: RhsStay[];
  codeRefs?: RhsCodeRefMap | null;
  onClose: () => void;
}) {
  const granularityOptions = useMemo(() => getGranularityOptions(stays), [stays]);

  const [granularity, setGranularity] = useState<TemporalGranularity>(() => {
    const opts = getGranularityOptions(stays);
    const week = opts.find((o) => o.key === "week");
    if (week && week.count >= 2) return "week";
    const month = opts.find((o) => o.key === "month");
    if (month && month.count >= 2) return "month";
    return "week";
  });

  const model = useMemo(
    () => buildTemporalModel(stays, granularity, metric, { codeRefs }),
    [stays, granularity, metric, codeRefs],
  );

  const [selectedIdx, setSelectedIdx] = useState(() => Math.max(0, model.buckets.length - 1));
  const [isGlobalMode, setIsGlobalMode] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hiddenKeys, setHiddenKeys] = useState<Set<string>>(() => new Set());

  // Clamp index and stop playback when granularity/metric changes
  useEffect(() => {
    setSelectedIdx((prev) =>
      Math.max(0, Math.min(Math.max(0, model.buckets.length - 1), prev)),
    );
  }, [model.buckets.length]);

  useEffect(() => {
    setIsPlaying(false);
    setHiddenKeys(new Set());
  }, [metric]);

  // Playback timer
  useEffect(() => {
    if (!isPlaying || model.buckets.length <= 1) return;
    setIsGlobalMode(false);
    const id = window.setInterval(() => {
      setSelectedIdx((prev) => {
        if (prev >= model.buckets.length - 1) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 950);
    return () => window.clearInterval(id);
  }, [isPlaying, model.buckets.length]);

  // Escape to close + arrow keys to scrub
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (model.buckets.length > 1) {
        if (e.key === "ArrowLeft") {
          setIsPlaying(false);
          setIsGlobalMode(false);
          setSelectedIdx((i) => Math.max(0, i - 1));
        } else if (e.key === "ArrowRight") {
          setIsPlaying(false);
          setIsGlobalMode(false);
          setSelectedIdx((i) => Math.min(model.buckets.length - 1, i + 1));
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose, model.buckets.length]);

  const activeBucket = model.buckets[Math.max(0, Math.min(model.buckets.length - 1, selectedIdx))];
  const activeSlice = isGlobalMode || !activeBucket
    ? model.globalData
    : model.slicesByBucket[activeBucket.key] || model.globalData;

  const toggleSeries = (key: string) => {
    setHiddenKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        // Toujours garder au moins une série visible
        if (next.size < model.series.length - 1) next.add(key);
      }
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-xs sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`Évolution temporelle — ${model.meta.title}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100">
              {model.meta.title} — Évolution temporelle
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {model.meta.subtitle}
            </p>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100/80 p-0.5 dark:border-slate-700 dark:bg-slate-800">
              {granularityOptions.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  disabled={opt.count === 0}
                  onClick={() => {
                    setIsPlaying(false);
                    setIsGlobalMode(false);
                    setGranularity(opt.key);
                    setSelectedIdx(Math.max(0, opt.count - 1));
                  }}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                    granularity === opt.key
                      ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                      : opt.count === 0
                        ? "cursor-not-allowed text-slate-400 dark:text-slate-600"
                        : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                  }`}
                >
                  {opt.label}{" "}
                  <span className="font-mono text-[10px] opacity-70">({opt.count})</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer la fenêtre d'évolution temporelle"
              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-3.5">
          {/* Active slice chart */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 dark:border-slate-800 dark:bg-slate-950/30">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {isGlobalMode || !activeBucket ? "Moyenne globale" : activeBucket.label}
                </span>
                {!isGlobalMode && activeBucket && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setIsGlobalMode(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Voir global
                  </button>
                )}
              </div>

              <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {activeSlice.kind === "conformity" &&
                  `${activeSlice.current.total} séj. (global : ${activeSlice.global.total})`}
                {activeSlice.kind === "dms" &&
                  (activeSlice.current.total > 0
                    ? `${activeSlice.current.total} sortie(s) · Moy. ${activeSlice.current.overallMean.toLocaleString("fr-FR")} j · Méd. ${activeSlice.current.overallMedian.toLocaleString("fr-FR")} j (global : ${activeSlice.global.overallMean.toLocaleString("fr-FR")} j)`
                    : `Aucune sortie sur cette période (global : ${activeSlice.global.overallMean.toLocaleString("fr-FR")} j)`)}
                {activeSlice.kind === "avq" &&
                  `Phy. ${activeSlice.current.avgPhy !== null ? `${activeSlice.current.avgPhy.toLocaleString("fr-FR")}/16` : "—"} · Cog. ${activeSlice.current.avgCog !== null ? `${activeSlice.current.avgCog.toLocaleString("fr-FR")}/8` : "—"} · ${activeSlice.current.rhsCount} RHS`}
                {activeSlice.kind === "weekdayHc" &&
                  `${activeSlice.current.hcEntriesTotal} entrées · ${activeSlice.current.hcExitsTotal} sorties HC`}
                {activeSlice.kind === "weekdayHtp" &&
                  `${activeSlice.current.htpVenuesTotal} venues HTP (${activeSlice.current.htpWeekendTotal} sam./dim.)`}
                {(activeSlice.kind === "topMmp" ||
                  activeSlice.kind === "topAe" ||
                  activeSlice.kind === "topDas") &&
                  `${activeSlice.current.totalRhs} RHS${
                    activeSlice.current.avgPerRhs !== undefined
                      ? ` · moy. ${activeSlice.current.avgPerRhs.toLocaleString("fr-FR")} DAS/RHS`
                      : ""
                  }`}
                {isKpiTimelineKind(activeSlice.kind) &&
                  "summaryText" in activeSlice.current &&
                  activeSlice.current.summaryText}
                {(activeSlice.kind === "cm" ||
                  activeSlice.kind === "gn" ||
                  activeSlice.kind === "gme" ||
                  activeSlice.kind === "gl" ||
                  activeSlice.kind === "gs" ||
                  activeSlice.kind === "intensityHc" ||
                  activeSlice.kind === "intensityHtp") &&
                  `${activeSlice.current.total} séj. (global : ${activeSlice.global.total})`}
              </span>
            </div>

            {activeSlice.kind === "conformity" && (
              <div className="flex items-center justify-center py-2">
                <div className="w-full max-w-md">
                  <SeverityRingChart
                    clean={activeSlice.current.clean}
                    infoOnly={activeSlice.current.infoOnly}
                    alertOnly={activeSlice.current.alertOnly}
                    critical={activeSlice.current.critical}
                  />
                </div>
              </div>
            )}

            {activeSlice.kind === "dms" && (
              <DmsHistogramChart
                data={activeSlice.current.bins}
                hcMean={activeSlice.current.hcMean}
                htpMean={activeSlice.current.htpMean}
              />
            )}

            {activeSlice.kind === "weekdayHc" && (
              <WeekdayHcChart data={activeSlice.current.days} />
            )}

            {activeSlice.kind === "weekdayHtp" && (
              <WeekdayHtpChart data={activeSlice.current.days} />
            )}

            {(activeSlice.kind === "topMmp" ||
              activeSlice.kind === "topAe" ||
              activeSlice.kind === "topDas") && (
              <DiagRankCard
                embedded
                title=""
                subtitle=""
                rows={activeSlice.current.rows.slice(0, 7)}
                barClassName={
                  activeSlice.kind === "topAe"
                    ? "bg-slate-700 dark:bg-slate-400"
                    : activeSlice.kind === "topDas"
                      ? "bg-sky-600 dark:bg-sky-400"
                      : "bg-teal-600 dark:bg-teal-500"
                }
              />
            )}

            {(activeSlice.kind === "cm" ||
              activeSlice.kind === "gn" ||
              activeSlice.kind === "gme" ||
              activeSlice.kind === "gl" ||
              activeSlice.kind === "gs" ||
              activeSlice.kind === "intensityHc" ||
              activeSlice.kind === "intensityHtp") && (
              <DistributionBarList
                rows={activeSlice.current.rows}
                showDms={
                  activeSlice.kind === "gn" ||
                  activeSlice.kind === "gme" ||
                  activeSlice.kind === "intensityHc" ||
                  activeSlice.kind === "intensityHtp"
                }
                barClassName={
                  activeSlice.kind === "intensityHtp" || activeSlice.kind === "gs"
                    ? "bg-amber-500 dark:bg-amber-400"
                    : activeSlice.kind === "gn"
                      ? "bg-slate-700 dark:bg-slate-400"
                      : "bg-teal-600 dark:bg-teal-500"
                }
                emptyLabel="Aucun séjour actif dans cette période."
              />
            )}

            {isKpiTimelineKind(activeSlice.kind) && "items" in activeSlice.current && (
              <KpiTimelineBarChart
                data={activeSlice.current as TemporalKpiTimelineData}
                selectedIdx={selectedIdx}
                isGlobalMode={isGlobalMode}
                onSelectIndex={(idx) => {
                  setIsPlaying(false);
                  setIsGlobalMode(false);
                  setSelectedIdx(idx);
                }}
              />
            )}

            {activeSlice.kind === "avq" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
                  {AVQ_LEGEND.map((l) => (
                    <span key={l.score} className="inline-flex items-center gap-1.5">
                      <span className={`h-2.5 w-2.5 rounded-xs ${l.dot}`} />
                      {l.label}
                    </span>
                  ))}
                </div>
                <div className="grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
                  {activeSlice.current.items.map((item) => (
                    <AvqStackedRow key={item.key} item={item} />
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Mountains + synchronized time slider */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Variations par rapport à la moyenne globale
                  {model.meta.unit !== "nb" ? ` (${model.meta.unit})` : ""}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Au-dessus de 0 = supérieur à la moyenne · en dessous = inférieur · cliquer/glisser sur le relief
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {model.series.map((s) => {
                  const hidden = hiddenKeys.has(s.key);
                  return (
                    <button
                      key={s.key}
                      type="button"
                      onClick={() => toggleSeries(s.key)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        hidden
                          ? "border-slate-200 bg-white text-slate-400 opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-500"
                          : "border-slate-300 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      }`}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: s.stroke }}
                      />
                      {s.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {model.buckets.length === 0 ? (
              <p className="rounded-lg border border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Aucune information temporelle disponible dans ce fichier.
              </p>
            ) : (
              <>
                <MountainDeltaChart
                  series={model.series}
                  unit={model.meta.unit}
                  bucketCount={model.buckets.length}
                  selectedIdx={selectedIdx}
                  isGlobalMode={isGlobalMode}
                  hiddenKeys={hiddenKeys}
                  onSelectIndex={(idx) => {
                    setIsPlaying(false);
                    setIsGlobalMode(false);
                    setSelectedIdx(idx);
                  }}
                />

                {/* Synchronized full-width slider aligned with mountain chart gutter */}
                <div className="space-y-1.5" style={{ paddingLeft: "calc(80 / 780 * 100% - 8px)", paddingRight: "calc(16 / 780 * 100% - 8px)" }}>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, model.buckets.length - 1)}
                    step={1}
                    disabled={model.buckets.length <= 1}
                    value={Math.min(selectedIdx, Math.max(0, model.buckets.length - 1))}
                    onChange={(e) => {
                      setIsPlaying(false);
                      setIsGlobalMode(false);
                      setSelectedIdx(Number(e.target.value));
                    }}
                    aria-label="Sélectionner la période temporelle"
                    className="h-2 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-teal-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-700 dark:accent-teal-500"
                  />
                  <div className="flex items-center justify-between font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                    {model.buckets.length <= 8
                      ? model.buckets.map((b, i) => (
                          <button
                            key={b.key}
                            type="button"
                            onClick={() => {
                              setIsPlaying(false);
                              setIsGlobalMode(false);
                              setSelectedIdx(i);
                            }}
                            className={`transition ${
                              !isGlobalMode && i === selectedIdx
                                ? "font-semibold text-teal-700 dark:text-teal-300"
                                : "hover:text-slate-900 dark:hover:text-slate-200"
                            }`}
                          >
                            {b.shortLabel}
                          </button>
                        ))
                      : (
                        <>
                          <span>{model.buckets[0]?.shortLabel}</span>
                          <span>
                            {model.buckets[Math.floor((model.buckets.length - 1) / 2)]?.shortLabel}
                          </span>
                          <span>{model.buckets[model.buckets.length - 1]?.shortLabel}</span>
                        </>
                      )}
                  </div>
                </div>

                {/* Compact playback bar */}
                {model.buckets.length > 1 && (
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      type="button"
                      disabled={!isGlobalMode && selectedIdx <= 0}
                      onClick={() => {
                        setIsPlaying(false);
                        setIsGlobalMode(false);
                        setSelectedIdx((i) => Math.max(0, i - 1));
                      }}
                      aria-label="Période précédente"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsGlobalMode(false);
                        setIsPlaying((p) => {
                          if (!p && selectedIdx >= model.buckets.length - 1) setSelectedIdx(0);
                          return !p;
                        });
                      }}
                      aria-label={isPlaying ? "Mettre en pause le défilement" : "Animer les périodes"}
                      className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                      {isPlaying ? "Pause" : "Lire"}
                    </button>

                    <button
                      type="button"
                      disabled={!isGlobalMode && selectedIdx >= model.buckets.length - 1}
                      onClick={() => {
                        setIsPlaying(false);
                        setIsGlobalMode(false);
                        setSelectedIdx((i) => Math.min(model.buckets.length - 1, i + 1));
                      }}
                      aria-label="Période suivante"
                      className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {model.buckets.length === 1 && (
                  <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                    Une seule période disponible à cette granularité — l&apos;écart à la moyenne globale est nul.
                  </p>
                )}

                {/* Per-series delta readout strip */}
                <div
                  className={`grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:divide-x sm:divide-y-0 ${
                    model.series.length === 1
                      ? "sm:grid-cols-1"
                      : model.series.length === 2
                        ? "sm:grid-cols-2"
                        : model.series.length === 3
                          ? "sm:grid-cols-3"
                          : "sm:grid-cols-4"
                  }`}
                >
                  {model.series.map((s) => {
                    const pt = s.points[selectedIdx];
                    const currentVal = isGlobalMode || !pt ? s.baseline : pt.value;
                    const delta = isGlobalMode || !pt ? 0 : pt.delta;
                    return (
                      <div key={s.key} className="p-3">
                        <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                          <span
                            className="h-2 w-2 shrink-0 rounded-xs"
                            style={{ backgroundColor: s.stroke }}
                          />
                          <span className="truncate">{s.label}</span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-2">
                          <span className="font-mono text-base font-bold text-slate-900 tabular-nums dark:text-slate-100">
                            {formatValue(currentVal, model.meta.unit)}
                          </span>
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${deltaToneClass(delta, s.polarity)}`}
                          >
                            {isGlobalMode ? "réf." : formatDelta(delta, model.meta.unit)}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-400 tabular-nums dark:text-slate-500">
                          moy. globale {formatValue(s.baseline, model.meta.unit)}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
