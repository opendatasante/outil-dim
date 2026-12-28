"use client";

import { useState } from "react";
import type { DistributionRow, WeeklyActivityPoint } from "@/lib/rhsTypes";

export function DmsHistogramChart({
  data,
  hcMean,
  htpMean,
}: {
  data: { label: string; hc: number; htp: number; total: number }[];
  hcMean: number;
  htpMean: number;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.total));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-teal-600 dark:bg-teal-500" />
            HC ({hcMean > 0 ? `moy. ${hcMean.toLocaleString("fr-FR")} j` : "—"})
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500 dark:bg-amber-400" />
            HTP ({htpMean > 0 ? `moy. ${htpMean.toLocaleString("fr-FR")} j` : "—"})
          </span>
        </div>
        {hovered !== null && data[hovered] && (
          <span className="font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-200">
            {data[hovered].label} : {data[hovered].total} séj. ({data[hovered].hc} HC · {data[hovered].htp} HTP)
          </span>
        )}
      </div>

      <div className="grid h-44 grid-cols-7 items-end gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {data.map((bin, idx) => {
          const totalPct = (bin.total / maxVal) * 100;
          const hcPct = bin.total > 0 ? (bin.hc / bin.total) * 100 : 0;
          const htpPct = bin.total > 0 ? (bin.htp / bin.total) * 100 : 0;
          const isHov = hovered === idx;
          return (
            <button
              key={bin.label}
              type="button"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(idx)}
              onBlur={() => setHovered(null)}
              className="group flex h-full flex-col items-center justify-end gap-1 focus:outline-none"
            >
              <span
                className={`font-mono text-[11px] tabular-nums transition ${
                  isHov
                    ? "font-semibold text-slate-900 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {bin.total > 0 ? bin.total : ""}
              </span>
              <div
                className={`flex w-full max-w-[44px] flex-col justify-end overflow-hidden rounded-t-md bg-slate-100 transition dark:bg-slate-800 ${
                  isHov ? "ring-1 ring-slate-400 dark:ring-slate-500" : ""
                }`}
                style={{ height: `${Math.max(bin.total > 0 ? 6 : 2, totalPct)}%` }}
              >
                {bin.htp > 0 && (
                  <div
                    className="w-full bg-amber-500 transition dark:bg-amber-400"
                    style={{ height: `${htpPct}%` }}
                  />
                )}
                {bin.hc > 0 && (
                  <div
                    className="w-full bg-teal-600 transition dark:bg-teal-500"
                    style={{ height: `${hcPct}%` }}
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-7 gap-2 text-center">
        {data.map((bin) => (
          <span key={bin.label} className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {bin.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function WeeklyActivityChart({ data }: { data: WeeklyActivityPoint[] }) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxDays = Math.max(1, ...data.map((d) => d.presenceDays));

  if (data.length === 0) {
    return (
      <p className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
        Aucune donnée hebdomadaire disponible.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-teal-600 dark:bg-teal-500" />
            Jours HC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500 dark:bg-amber-400" />
            Jours HTP
          </span>
        </div>
        {hovered !== null && data[hovered] && (
          <span className="font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-200">
            {data[hovered].label} : {data[hovered].presenceDays} j ({data[hovered].rhsCount} RHS)
          </span>
        )}
      </div>

      <div className="flex h-44 items-end gap-2 overflow-x-auto border-b border-slate-200 pb-2 dark:border-slate-800">
        {data.map((pt, idx) => {
          const totalPct = (pt.presenceDays / maxDays) * 100;
          const hcPct = pt.presenceDays > 0 ? (pt.hcDays / pt.presenceDays) * 100 : 0;
          const htpPct = pt.presenceDays > 0 ? (pt.htpDays / pt.presenceDays) * 100 : 0;
          const isHov = hovered === idx;
          return (
            <button
              key={pt.weekKey}
              type="button"
              onMouseEnter={() => setHovered(idx)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(idx)}
              onBlur={() => setHovered(null)}
              className="flex h-full min-w-[38px] flex-1 flex-col items-center justify-end gap-1 focus:outline-none"
            >
              <span
                className={`font-mono text-[11px] tabular-nums transition ${
                  isHov
                    ? "font-semibold text-slate-900 dark:text-white"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {pt.presenceDays}
              </span>
              <div
                className={`flex w-full max-w-[42px] flex-col justify-end overflow-hidden rounded-t-md bg-slate-100 transition dark:bg-slate-800 ${
                  isHov ? "ring-1 ring-slate-400 dark:ring-slate-500" : ""
                }`}
                style={{ height: `${Math.max(pt.presenceDays > 0 ? 6 : 2, totalPct)}%` }}
              >
                {pt.htpDays > 0 && (
                  <div className="w-full bg-amber-500 dark:bg-amber-400" style={{ height: `${htpPct}%` }} />
                )}
                {pt.hcDays > 0 && (
                  <div className="w-full bg-teal-600 dark:bg-teal-500" style={{ height: `${hcPct}%` }} />
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="flex gap-2 overflow-x-auto text-center">
        {data.map((pt) => (
          <span
            key={pt.weekKey}
            className="min-w-[38px] flex-1 truncate font-mono text-[11px] text-slate-500 dark:text-slate-400"
          >
            {pt.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SeverityRingChart({
  clean,
  infoOnly,
  alertOnly,
  critical,
}: {
  clean: number;
  infoOnly: number;
  alertOnly: number;
  critical: number;
}) {
  const total = Math.max(0, clean + infoOnly + alertOnly + critical);
  const r = 46;
  const circ = 2 * Math.PI * r;

  const segments = [
    { label: "Conformes", count: clean, color: "stroke-emerald-600 dark:stroke-emerald-500", dot: "bg-emerald-600 dark:bg-emerald-500" },
    { label: "Info", count: infoOnly, color: "stroke-sky-500 dark:stroke-sky-400", dot: "bg-sky-500 dark:bg-sky-400" },
    { label: "Alertes", count: alertOnly, color: "stroke-amber-500 dark:stroke-amber-400", dot: "bg-amber-500 dark:bg-amber-400" },
    { label: "Critiques", count: critical, color: "stroke-rose-600 dark:stroke-rose-500", dot: "bg-rose-600 dark:bg-rose-500" },
  ];

  let offset = 0;
  const cleanPct = total > 0 ? Math.round((clean / total) * 100) : 0;

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-32 w-32 shrink-0">
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
          <circle
            cx="60"
            cy="60"
            r={r}
            fill="none"
            strokeWidth="14"
            className="stroke-slate-100 dark:stroke-slate-800"
          />
          {total > 0 &&
            segments.map((seg) => {
              if (seg.count === 0) return null;
              const dash = (seg.count / total) * circ;
              const currentOffset = offset;
              offset += dash;
              return (
                <circle
                  key={seg.label}
                  cx="60"
                  cy="60"
                  r={r}
                  fill="none"
                  strokeWidth="14"
                  strokeDasharray={`${dash} ${circ - dash}`}
                  strokeDashoffset={-currentOffset}
                  className={seg.color}
                />
              );
            })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {cleanPct}%
          </span>
          <span className="text-[10px] text-slate-500 dark:text-slate-400">conformes</span>
        </div>
      </div>

      <div className="w-full space-y-2 text-xs">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.count / total) * 1000) / 10 : 0;
          return (
            <div key={seg.label} className="flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                <span className={`h-2.5 w-2.5 rounded-xs ${seg.dot}`} />
                {seg.label}
              </span>
              <span className="font-mono text-slate-900 tabular-nums dark:text-slate-100">
                <strong>{seg.count}</strong>{" "}
                <span className="text-slate-500 dark:text-slate-400">({pct.toLocaleString("fr-FR")}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function DistributionBarList({
  rows,
  activeKey,
  onSelect,
  barClassName = "bg-teal-600 dark:bg-teal-500",
  showDms = false,
  emptyLabel = "Aucune donnée groupée disponible.",
}: {
  rows: DistributionRow[];
  activeKey?: string;
  onSelect?: (key: string) => void;
  barClassName?: string;
  showDms?: boolean;
  emptyLabel?: string;
}) {
  if (rows.length === 0) {
    return (
      <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
        {emptyLabel}
      </p>
    );
  }
  const max = Math.max(1, ...rows.map((r) => r.count));

  return (
    <div className="space-y-2.5">
      {rows.map((row) => {
        const widthPct = (row.count / max) * 100;
        const selected = activeKey === row.key;
        const interactive = Boolean(onSelect);
        const Content = (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                className={`truncate font-medium ${
                  selected
                    ? "text-teal-700 dark:text-teal-300"
                    : "text-slate-700 dark:text-slate-200"
                }`}
              >
                {row.label}
              </span>
              <span className="shrink-0 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                <strong className="text-slate-900 dark:text-slate-100">{row.count}</strong>{" "}
                ({row.pct.toLocaleString("fr-FR")}%)
                {showDms && row.meanDms !== undefined ? ` · DMS ${row.meanDms.toLocaleString("fr-FR")} j` : ""}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className={`h-full rounded-full transition-all ${barClassName}`}
                style={{ width: `${Math.max(4, widthPct)}%` }}
              />
            </div>
          </div>
        );

        if (!interactive) return <div key={row.key}>{Content}</div>;
        return (
          <button
            key={row.key}
            type="button"
            onClick={() => onSelect?.(selected ? "" : row.key)}
            className={`block w-full rounded-lg px-2 py-1 text-left transition ${
              selected
                ? "bg-teal-50/80 ring-1 ring-teal-300 dark:bg-teal-950/40 dark:ring-teal-800"
                : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
            }`}
          >
            {Content}
          </button>
        );
      })}
    </div>
  );
}
