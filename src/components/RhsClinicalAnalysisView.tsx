"use client";

import { TrendingUp } from "lucide-react";
import { type ReactNode, useState } from "react";
import type { TemporalMetricId } from "@/lib/rhsTemporal";
import type {
  AvqItemDistribution,
  AvqItemKey,
  DiagRankRow,
  RhsDashboardSummary,
  WeekdayStat,
} from "@/lib/rhsTypes";
import type {
  AvqDeltaFilter,
  AvqItemFilter,
  IntensityFilter,
  WeekdayFilter,
} from "@/lib/rhsClinicalFilters";
import { DistributionBarList } from "./RhsCharts";

const AVQ_COLORS = [
  "bg-emerald-500 dark:bg-emerald-500",
  "bg-sky-500 dark:bg-sky-400",
  "bg-amber-500 dark:bg-amber-400",
  "bg-rose-600 dark:bg-rose-500",
] as const;

const AVQ_LEGEND = [
  { score: 1, label: "1 · Indépendant", dot: "bg-emerald-500" },
  { score: 2, label: "2 · Supervision", dot: "bg-sky-500" },
  { score: 3, label: "3 · Assist. partielle", dot: "bg-amber-500" },
  { score: 4, label: "4 · Dép. totale", dot: "bg-rose-600" },
] as const;

export function WeekdayHcChart({
  data,
  onSelect,
}: {
  data: WeekdayStat[];
  onSelect?: (filter: WeekdayFilter) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.flatMap((d) => [d.hcEntries, d.hcExits]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-teal-600 dark:bg-teal-500" />
            Entrées HC
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-slate-500 dark:bg-slate-400" />
            Sorties HC
          </span>
        </div>
        {hovered !== null && data[hovered] && (
          <span className="font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-200">
            {data[hovered].label} : {data[hovered].hcEntries} entrées · {data[hovered].hcExits} sorties
          </span>
        )}
      </div>

      <div className="grid h-40 grid-cols-7 items-end gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {data.map((d) => {
          const entryH = d.hcEntries > 0 ? Math.max(6, (d.hcEntries / maxVal) * 100) : 2;
          const exitH = d.hcExits > 0 ? Math.max(6, (d.hcExits / maxVal) * 100) : 2;
          const isHov = hovered === d.dayIndex;
          const canEntry = Boolean(onSelect && d.hcEntries > 0);
          const canExit = Boolean(onSelect && d.hcExits > 0);
          return (
            <div
              key={d.dayIndex}
              onMouseEnter={() => setHovered(d.dayIndex)}
              onMouseLeave={() => setHovered(null)}
              className={`flex h-full flex-col items-center justify-end gap-1 rounded-t-md px-0.5 ${
                isHov ? "bg-slate-50 dark:bg-slate-800/60" : ""
              }`}
            >
              <div className="flex h-full w-full items-end justify-center gap-1">
                <button
                  type="button"
                  disabled={!canEntry}
                  onClick={() => onSelect?.({ kind: "hcEntry", dayIndex: d.dayIndex })}
                  onFocus={() => setHovered(d.dayIndex)}
                  onBlur={() => setHovered(null)}
                  title={
                    canEntry
                      ? `Filtrer les entrées HC du ${d.label.toLowerCase()} (${d.hcEntries})`
                      : undefined
                  }
                  aria-label={`Entrées HC ${d.label} : ${d.hcEntries}`}
                  className={`flex h-full flex-col items-center justify-end gap-0.5 focus:outline-none ${
                    canEntry ? "group cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                    {d.hcEntries > 0 ? d.hcEntries : ""}
                  </span>
                  <div
                    className={`w-3.5 rounded-t-xs transition-all sm:w-4 ${
                      d.hcEntries > 0
                        ? "bg-teal-600 group-hover:bg-teal-500 group-focus-visible:ring-2 group-focus-visible:ring-teal-500 dark:bg-teal-500 dark:group-hover:bg-teal-400"
                        : "bg-slate-100 dark:bg-slate-800"
                    }`}
                    style={{ height: `${entryH}%` }}
                  />
                </button>
                <button
                  type="button"
                  disabled={!canExit}
                  onClick={() => onSelect?.({ kind: "hcExit", dayIndex: d.dayIndex })}
                  onFocus={() => setHovered(d.dayIndex)}
                  onBlur={() => setHovered(null)}
                  title={
                    canExit
                      ? `Filtrer les sorties HC du ${d.label.toLowerCase()} (${d.hcExits})`
                      : undefined
                  }
                  aria-label={`Sorties HC ${d.label} : ${d.hcExits}`}
                  className={`flex h-full flex-col items-center justify-end gap-0.5 focus:outline-none ${
                    canExit ? "group cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
                    {d.hcExits > 0 ? d.hcExits : ""}
                  </span>
                  <div
                    className={`w-3.5 rounded-t-xs transition-all sm:w-4 ${
                      d.hcExits > 0
                        ? "bg-slate-500 group-hover:bg-slate-600 group-focus-visible:ring-2 group-focus-visible:ring-slate-400 dark:bg-slate-400 dark:group-hover:bg-slate-300"
                        : "bg-slate-100 dark:bg-slate-800"
                    }`}
                    style={{ height: `${exitH}%` }}
                  />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid grid-cols-7 gap-2 text-center">
        {data.map((d) => (
          <span
            key={d.dayIndex}
            className={`font-mono text-[11px] ${
              d.isWeekend
                ? "text-slate-400 dark:text-slate-500"
                : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {d.short}
          </span>
        ))}
      </div>
    </div>
  );
}

export function WeekdayHtpChart({
  data,
  onSelect,
}: {
  data: WeekdayStat[];
  onSelect?: (filter: WeekdayFilter) => void;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const maxVal = Math.max(1, ...data.map((d) => d.htpVenues));
  const weekendTotal = data.filter((d) => d.isWeekend).reduce((acc, d) => acc + d.htpVenues, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-amber-500 dark:bg-amber-400" />
            Venues lun–ven
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-xs bg-rose-600 dark:bg-rose-500" />
            Sam / Dim ({weekendTotal})
          </span>
        </div>
        {hovered !== null && data[hovered] && (
          <span className="font-mono text-[11px] text-slate-700 tabular-nums dark:text-slate-200">
            {data[hovered].label} : {data[hovered].htpVenues} venue(s)
          </span>
        )}
      </div>

      <div className="grid h-40 grid-cols-7 items-end gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {data.map((d) => {
          const pct = d.htpVenues > 0 ? Math.max(6, (d.htpVenues / maxVal) * 100) : 2;
          const isAlert = d.isWeekend && d.htpVenues > 0;
          const isHov = hovered === d.dayIndex;
          const clickable = Boolean(onSelect && d.htpVenues > 0);
          return (
            <button
              key={d.dayIndex}
              type="button"
              disabled={!clickable}
              onClick={() => onSelect?.({ kind: "htpVenue", dayIndex: d.dayIndex })}
              onMouseEnter={() => setHovered(d.dayIndex)}
              onMouseLeave={() => setHovered(null)}
              onFocus={() => setHovered(d.dayIndex)}
              onBlur={() => setHovered(null)}
              title={
                clickable
                  ? `Filtrer les séjours HTP avec venue le ${d.label.toLowerCase()} (${d.htpVenues})`
                  : undefined
              }
              aria-label={`Venues HTP ${d.label} : ${d.htpVenues}`}
              className={`group flex h-full flex-col items-center justify-end gap-1 rounded-t-md focus:outline-none ${
                clickable ? "cursor-pointer" : "cursor-default"
              } ${isHov ? "bg-slate-50 dark:bg-slate-800/60" : ""}`}
            >
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  isAlert
                    ? "font-bold text-rose-600 dark:text-rose-400"
                    : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {d.htpVenues > 0 ? d.htpVenues : ""}
              </span>
              <div
                className={`w-full max-w-[38px] rounded-t-md transition-all ${
                  d.htpVenues === 0
                    ? "bg-slate-100 dark:bg-slate-800"
                    : isAlert
                      ? "bg-rose-600 group-hover:bg-rose-500 group-focus-visible:ring-2 group-focus-visible:ring-rose-500 dark:bg-rose-500 dark:group-hover:bg-rose-400"
                      : "bg-amber-500 group-hover:bg-amber-400 group-focus-visible:ring-2 group-focus-visible:ring-amber-400 dark:bg-amber-400 dark:group-hover:bg-amber-300"
                }`}
                style={{ height: `${pct}%` }}
              />
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-7 gap-2 text-center">
        {data.map((d) => (
          <span
            key={d.dayIndex}
            className={`font-mono text-[11px] ${
              d.isWeekend && d.htpVenues > 0
                ? "font-semibold text-rose-600 dark:text-rose-400"
                : d.isWeekend
                  ? "text-slate-400 dark:text-slate-500"
                  : "text-slate-600 dark:text-slate-300"
            }`}
          >
            {d.short}
          </span>
        ))}
      </div>
    </div>
  );
}

export function AvqStackedRow({
  item,
  onSelectScore,
}: {
  item: AvqItemDistribution;
  onSelectScore?: (key: AvqItemKey, score: 1 | 2 | 3 | 4) => void;
}) {
  const [hoveredScore, setHoveredScore] = useState<number | null>(null);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
        <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
          {hoveredScore !== null
            ? `Score ${hoveredScore} : ${item.counts[hoveredScore - 1]} RHS (${item.pcts[hoveredScore - 1].toLocaleString("fr-FR")}%)`
            : `${item.total} RHS cotés`}
        </span>
      </div>
      <div className="flex h-5 w-full overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
        {item.total > 0 &&
          ([0, 1, 2, 3] as const).map((idx) => {
            const pct = item.pcts[idx];
            if (pct <= 0) return null;
            const score = (idx + 1) as 1 | 2 | 3 | 4;
            const clickable = Boolean(onSelectScore);
            if (!clickable) {
              return (
                <div
                  key={idx}
                  onMouseEnter={() => setHoveredScore(score)}
                  onMouseLeave={() => setHoveredScore(null)}
                  title={`${item.label} — score ${score} : ${item.counts[idx]} RHS (${pct.toLocaleString("fr-FR")}%)`}
                  className={`flex items-center justify-center text-[10px] font-semibold text-white transition-opacity ${AVQ_COLORS[idx]} ${
                    hoveredScore !== null && hoveredScore !== score ? "opacity-55" : ""
                  }`}
                  style={{ width: `${pct}%` }}
                >
                  {pct >= 11 ? `${Math.round(pct)}%` : ""}
                </div>
              );
            }
            return (
              <button
                key={idx}
                type="button"
                onClick={() => onSelectScore?.(item.key, score)}
                onMouseEnter={() => setHoveredScore(score)}
                onMouseLeave={() => setHoveredScore(null)}
                onFocus={() => setHoveredScore(score)}
                onBlur={() => setHoveredScore(null)}
                title={`Filtrer les séjours avec ${item.label} = ${score} (${item.counts[idx]} RHS · ${pct.toLocaleString("fr-FR")}%)`}
                aria-label={`${item.label} score ${score} : ${item.counts[idx]} RHS`}
                className={`flex cursor-pointer items-center justify-center text-[10px] font-semibold text-white transition-opacity focus:z-10 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-white/80 ${AVQ_COLORS[idx]} ${
                  hoveredScore !== null && hoveredScore !== score ? "opacity-55" : ""
                }`}
                style={{ width: `${pct}%` }}
              >
                {pct >= 11 ? `${Math.round(pct)}%` : ""}
              </button>
            );
          })}
      </div>
    </div>
  );
}

export function DiagRankCard({
  title,
  subtitle,
  rows,
  barClassName,
  onSelectCode,
  headerAction,
  embedded = false,
}: {
  title: string;
  subtitle: string;
  rows: DiagRankRow[];
  barClassName: string;
  onSelectCode?: (code: string) => void;
  headerAction?: ReactNode;
  embedded?: boolean;
}) {
  const maxRhs = Math.max(1, ...rows.map((r) => r.rhsCount));

  const body =
    rows.length === 0 ? (
      <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Aucun code renseigné.
      </p>
    ) : (
      <div className={embedded ? "space-y-2" : "space-y-2.5"}>
        {rows.map((row) => {
          const widthPct = (row.rhsCount / maxRhs) * 100;
          const inner = (
            <div className="space-y-1">
              <div className="flex items-baseline justify-between gap-2 text-xs">
                <div className="min-w-0 truncate">
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {row.displayCode}
                  </span>
                  {row.short && (
                    <span className="ml-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {row.short}
                    </span>
                  )}
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-600 tabular-nums dark:text-slate-300">
                  <strong className="text-slate-900 dark:text-slate-100">{row.stayCount}</strong> séj. · {row.rhsCount} RHS ({row.pctRhs.toLocaleString("fr-FR")}%)
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                <div
                  className={`h-full rounded-full ${barClassName}`}
                  style={{ width: `${Math.max(4, widthPct)}%` }}
                />
              </div>
            </div>
          );

          if (!onSelectCode) return <div key={row.code}>{inner}</div>;
          return (
            <button
              key={row.code}
              type="button"
              onClick={() => onSelectCode(row.code)}
              className="block w-full rounded-lg px-1.5 py-1 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
              title={`Filtrer les séjours contenant ${row.displayCode}`}
            >
              {inner}
            </button>
          );
        })}
      </div>
    );

  if (embedded) return body;

  return (
    <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</h4>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>
        {headerAction && <div className="shrink-0">{headerAction}</div>}
      </div>

      {body}
    </div>
  );
}

export function RhsClinicalAnalysisView({
  summary,
  isShareView,
  onFilterCode,
  onFilterRule,
  onFilterIntensity,
  onFilterAvqItem,
  onFilterAvqDelta,
  onFilterWeekday,
  onOpenTemporal,
}: {
  summary: RhsDashboardSummary;
  isShareView: boolean;
  onFilterCode?: (code: string) => void;
  onFilterRule?: (ruleId: string) => void;
  onFilterIntensity?: (filter: IntensityFilter) => void;
  onFilterAvqItem?: (filter: AvqItemFilter) => void;
  onFilterAvqDelta?: (filter: Exclude<AvqDeltaFilter, "">) => void;
  onFilterWeekday?: (filter: WeekdayFilter) => void;
  onOpenTemporal?: (metric: TemporalMetricId) => void;
}) {
  const weekday = summary.weekdayActivity || [];
  const avq = summary.avqBreakdown;
  const diagTop = summary.diagTop;
  const hcInt = summary.intensityHcDistribution || [];
  const htpInt = summary.intensityHtpDistribution || [];
  const hasAnyAdvanced = Boolean(weekday.length || avq || diagTop || hcInt.length || htpInt.length);

  if (!hasAnyAdvanced) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        Cet instantané a été généré avant l&apos;ajout des analyses AVQ, jours de la semaine et top diagnostics.
        Réimportez le fichier RHS source pour afficher ces indicateurs.
      </div>
    );
  }

  const phyItems = (avq?.items || []).filter((i) => i.group === "physique");
  const cogItems = (avq?.items || []).filter((i) => i.group === "cognitif");
  const evalCount = avq?.evaluatedStays || 0;
  const pctOf = (n: number) => (evalCount > 0 ? Math.round((n / evalCount) * 1000) / 10 : 0);

  return (
    <div className="space-y-4">
      {/* Compact clinical & activity control strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3 lg:grid-cols-7 lg:divide-x lg:divide-y-0">
        {(
          [
            {
              metric: "kpiAge" as const,
              title: "Âge moyen",
              tooltip: "Explorer l'évolution temporelle de l'âge moyen",
              value:
                summary.avgAge !== null ? (
                  <>
                    {summary.avgAge.toLocaleString("fr-FR")}{" "}
                    <span className="text-xs font-normal text-slate-500">ans</span>
                  </>
                ) : (
                  "—"
                ),
              valueClass: "text-slate-900 dark:text-slate-100",
              sub:
                summary.femalePct !== null && summary.malePct !== null
                  ? `${Math.round(summary.femalePct)}% F · ${Math.round(summary.malePct)}% H`
                  : "Profil patients",
            },
            {
              metric: "kpiEntriesExits" as const,
              title: "Entrées / Sorties",
              tooltip: "Explorer l'évolution temporelle des entrées et sorties",
              value: (
                <>
                  {summary.entriesCount ?? "—"} <span className="text-xs font-normal text-slate-400">/</span> {summary.exitsCount ?? "—"}
                </>
              ),
              valueClass: "text-slate-900 dark:text-slate-100",
              sub: `${summary.inProgressStays} en cours`,
            },
            {
              metric: "kpiDmsIqr" as const,
              title: "DMS P25–P75",
              tooltip: "Explorer l'évolution temporelle de la médiane et de l'IQR DMS",
              value: (
                <>
                  {(summary.dms.overall.p25 ?? summary.dms.overall.min).toLocaleString("fr-FR")}–{(summary.dms.overall.p75 ?? summary.dms.overall.p90).toLocaleString("fr-FR")}{" "}
                  <span className="text-xs font-normal text-slate-500">j</span>
                </>
              ),
              valueClass: "text-slate-900 dark:text-slate-100",
              sub: `Min ${summary.dms.overall.min} · Max ${summary.dms.overall.max} j`,
            },
            {
              metric: "kpiCsarActs" as const,
              title: "Actes CSAR / j",
              tooltip: "Explorer l'évolution temporelle des actes CSAR par jour (HC) et par venue (HTP)",
              value: (
                <>
                  {summary.avgCsarActsPerDay !== null && summary.avgCsarActsPerDay !== undefined
                    ? summary.avgCsarActsPerDay.toLocaleString("fr-FR")
                    : "—"}
                  {summary.avgCsarActsPerHtpVenue !== null && summary.avgCsarActsPerHtpVenue !== undefined && (
                    <>
                      {" "}
                      <span className="text-xs font-normal text-slate-400">/</span>{" "}
                      {summary.avgCsarActsPerHtpVenue.toLocaleString("fr-FR")}
                    </>
                  )}
                </>
              ),
              valueClass: "text-slate-900 dark:text-slate-100",
              sub:
                summary.avgCsarActsPerHtpVenue !== null && summary.avgCsarActsPerHtpVenue !== undefined
                  ? "HC (lun–ven) · HTP / venue"
                  : "moy. lun–ven (HC)",
            },
            {
              metric: "kpiNoCsar" as const,
              title: "Semaines sans CSAR",
              tooltip: "Explorer l'évolution temporelle des semaines sans acte CSAR",
              value:
                summary.weeksWithoutCsarPct !== null && summary.weeksWithoutCsarPct !== undefined
                  ? `${summary.weeksWithoutCsarPct.toLocaleString("fr-FR")}%`
                  : "0%",
              valueClass:
                (summary.weeksWithoutCsarCount || 0) > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400",
              sub: `${summary.weeksWithoutCsarCount || 0} RHS sans acte`,
            },
            {
              metric: "kpiJpMismatch" as const,
              title: "Écarts JP / nuitées",
              tooltip: "Explorer l'évolution temporelle des écarts JP / nuitées",
              value: String(summary.jpMismatchCount ?? 0),
              valueClass:
                (summary.jpMismatchCount || 0) > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-emerald-600 dark:text-emerald-400",
              sub: "séjours HC complets",
              ruleId: (summary.jpMismatchCount || 0) > 0 ? "HC_JP_MISMATCH" : undefined,
            },
            {
              metric: "kpiHtpWeekend" as const,
              title: "HTP le week-end",
              tooltip: "Explorer l'évolution temporelle des présences HTP le week-end",
              value: String(summary.hdjWeekendRhsCount ?? 0),
              valueClass:
                (summary.hdjWeekendRhsCount || 0) > 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-emerald-600 dark:text-emerald-400",
              sub: "RHS sam. / dim.",
              ruleId: (summary.hdjWeekendRhsCount || 0) > 0 ? "HDJ_WEEKEND" : undefined,
            },
          ] as const
        ).map((kpi) => {
          const canTemporal = !isShareView && Boolean(onOpenTemporal) && summary.stays.length > 0;
          const canJumpRule =
            !isShareView && Boolean(onFilterRule) && "ruleId" in kpi && Boolean(kpi.ruleId);

          if (!canTemporal && !canJumpRule) {
            return (
              <div key={kpi.metric} className="p-3.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{kpi.title}</p>
                <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${kpi.valueClass}`}>
                  {kpi.value}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">{kpi.sub}</p>
              </div>
            );
          }

          return (
            <div
              key={kpi.metric}
              className="group flex flex-col justify-between transition hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
            >
              <button
                type="button"
                onClick={() => onOpenTemporal?.(kpi.metric)}
                disabled={!canTemporal}
                title={canTemporal ? kpi.tooltip : undefined}
                className="flex-1 p-3.5 pb-1.5 text-left focus:outline-none focus-visible:bg-teal-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 disabled:cursor-default dark:focus-visible:bg-teal-950/30"
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {kpi.title}
                  </p>
                  {canTemporal && (
                    <TrendingUp className="h-3 w-3 shrink-0 text-slate-300 transition group-hover:text-teal-600 dark:text-slate-600 dark:group-hover:text-teal-400" />
                  )}
                </div>
                <p className={`mt-1 font-mono text-lg font-bold tabular-nums ${kpi.valueClass}`}>
                  {kpi.value}
                </p>
              </button>
              <div className="flex items-center justify-between gap-1 px-3.5 pb-3 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                <span className="truncate">{kpi.sub}</span>
                {canJumpRule && "ruleId" in kpi && kpi.ruleId && (
                  <button
                    type="button"
                    onClick={() => onFilterRule?.(kpi.ruleId!)}
                    className="shrink-0 font-semibold text-teal-700 hover:underline dark:text-teal-400"
                    title="Filtrer les séjours concernés"
                  >
                    Voir →
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Activité par jour de la semaine */}
      {weekday.length === 7 && (
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Entrées &amp; sorties HC par jour de la semaine
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isShareView
                    ? "Répartition des dates d'entrée et de sortie (lundi–dimanche)"
                    : "Cliquer sur une barre pour filtrer les séjours"}
                </p>
              </div>
              {!isShareView && onOpenTemporal && (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("weekdayHc")}
                  title="Explorer l'évolution temporelle des entrées/sorties HC"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              )}
            </div>
            <WeekdayHcChart
              data={weekday}
              onSelect={!isShareView ? onFilterWeekday : undefined}
            />
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Venues HTP / HDJ par jour de la semaine
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isShareView
                    ? "Contrôle visuel des ouvertures anormales le samedi ou dimanche"
                    : "Cliquer sur un jour (ex. sam./dim.) pour filtrer les séjours"}
                </p>
              </div>
              {!isShareView && onOpenTemporal && (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("weekdayHtp")}
                  title="Explorer l'évolution temporelle des venues HTP"
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              )}
            </div>
            <WeekdayHtpChart
              data={weekday}
              onSelect={!isShareView ? onFilterWeekday : undefined}
            />
          </div>
        </div>
      )}

      {/* Dépendance AVQ détaillée (grille 6 items) */}
      {avq && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Dépendance AVQ — distribution des 6 items (1 à 4)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Sur l&apos;ensemble des RHS valides cotés (physique 4–16 · cognitif 2–8)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600 dark:text-slate-300">
              {AVQ_LEGEND.map((l) => (
                <span key={l.score} className="inline-flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-xs ${l.dot}`} />
                  {l.label}
                </span>
              ))}
              {!isShareView && onOpenTemporal && (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("avq")}
                  title="Explorer l'évolution temporelle de la dépendance AVQ"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              )}
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Dépendance physique
                </p>
                {summary.avgAvqPhy !== null && (
                  <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                    moy. {summary.avgAvqPhy.toLocaleString("fr-FR")} / 16
                  </span>
                )}
              </div>
              {phyItems.map((item) => (
                <AvqStackedRow
                  key={item.key}
                  item={item}
                  onSelectScore={
                    !isShareView && onFilterAvqItem
                      ? (key, score) => onFilterAvqItem({ key, score })
                      : undefined
                  }
                />
              ))}
            </div>
            <div className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Dépendance cognitive
                  </p>
                  {summary.avgAvqCog !== null && (
                    <span className="font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                      moy. {summary.avgAvqCog.toLocaleString("fr-FR")} / 8
                    </span>
                  )}
                </div>
                {cogItems.map((item) => (
                  <AvqStackedRow
                    key={item.key}
                    item={item}
                    onSelectScore={
                      !isShareView && onFilterAvqItem
                        ? (key, score) => onFilterAvqItem({ key, score })
                        : undefined
                    }
                  />
                ))}
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
                <div className="mb-2 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Évolution intra-séjour (global AVQ)
                  </span>
                  <span className="font-mono text-slate-500 tabular-nums dark:text-slate-400">
                    {evalCount} séj. (≥ 2 RHS cotés)
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  {(
                    [
                      {
                        key: "improved" as const,
                        count: avq.improved,
                        label: "En progrès ↓",
                        tone: "text-emerald-600 dark:text-emerald-400",
                        hover: "enabled:hover:border-emerald-300 enabled:hover:bg-emerald-50/50 dark:enabled:hover:border-emerald-700 dark:enabled:hover:bg-emerald-950/30",
                      },
                      {
                        key: "stable" as const,
                        count: avq.stable,
                        label: "Stables =",
                        tone: "text-slate-700 dark:text-slate-200",
                        hover: "enabled:hover:border-slate-400 enabled:hover:bg-slate-100/70 dark:enabled:hover:border-slate-600 dark:enabled:hover:bg-slate-800",
                      },
                      {
                        key: "worsened" as const,
                        count: avq.worsened,
                        label: "Dégradation ↑",
                        tone: "text-rose-600 dark:text-rose-400",
                        hover: "enabled:hover:border-rose-300 enabled:hover:bg-rose-50/50 dark:enabled:hover:border-rose-700 dark:enabled:hover:bg-rose-950/30",
                      },
                    ] as const
                  ).map((tile) => {
                    const clickable = !isShareView && Boolean(onFilterAvqDelta) && tile.count > 0;
                    return (
                      <button
                        key={tile.key}
                        type="button"
                        disabled={!clickable}
                        onClick={() => onFilterAvqDelta?.(tile.key)}
                        title={
                          clickable
                            ? `Filtrer les séjours « ${tile.label} » (${tile.count})`
                            : undefined
                        }
                        className={`rounded-md border border-transparent bg-white p-2 text-center transition dark:bg-slate-900 ${
                          clickable ? `cursor-pointer ${tile.hover}` : "cursor-default"
                        }`}
                      >
                        <p className={`font-mono text-base font-bold tabular-nums ${tile.tone}`}>
                          {tile.count}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">
                          {tile.label} ({pctOf(tile.count).toLocaleString("fr-FR")}%)
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Intensités de réadaptation séparées HC vs HTP */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Intensité de réadaptation — HC (S / T / U / P)
              </h3>
              {!isShareView && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cliquer pour filtrer les séjours
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {summary.hcStays} séj.
              </span>
              {!isShareView && onOpenTemporal && (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("intensityHc")}
                  title="Explorer l'évolution temporelle de l'intensité HC"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              )}
            </div>
          </div>
          <DistributionBarList
            rows={hcInt}
            showDms
            barClassName="bg-teal-600 dark:bg-teal-500"
            emptyLabel="Aucun GME HC classé."
            onSelect={
              !isShareView && onFilterIntensity
                ? (code) => onFilterIntensity({ mode: "HC", code })
                : undefined
            }
          />
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="mb-3 flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Intensité de réadaptation — HTP (I / J / K / L / H)
              </h3>
              {!isShareView && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Cliquer pour filtrer les séjours
                </p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                {summary.htpStays} séj.
              </span>
              {!isShareView && onOpenTemporal && (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("intensityHtp")}
                  title="Explorer l'évolution temporelle de l'intensité HTP"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              )}
            </div>
          </div>
          <DistributionBarList
            rows={htpInt}
            showDms
            barClassName="bg-amber-500 dark:bg-amber-400"
            emptyLabel="Aucun GME HTP classé."
            onSelect={
              !isShareView && onFilterIntensity
                ? (code) => onFilterIntensity({ mode: "HTP", code })
                : undefined
            }
          />
        </div>
      </div>

      {/* Top diagnostics MMP / AE / DAS */}
      {diagTop && (
        <div className="grid gap-4 lg:grid-cols-3">
          <DiagRankCard
            title="Top MMP"
            subtitle="Manifestations morbides principales (nb RHS)"
            rows={diagTop.mmp}
            barClassName="bg-teal-600 dark:bg-teal-500"
            onSelectCode={!isShareView ? onFilterCode : undefined}
            headerAction={
              !isShareView && onOpenTemporal ? (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("topMmp")}
                  title="Explorer l'évolution temporelle du Top MMP"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              ) : undefined
            }
          />
          <DiagRankCard
            title="Top AE"
            subtitle="Affections étiologiques (nb RHS)"
            rows={diagTop.ae}
            barClassName="bg-slate-700 dark:bg-slate-400"
            onSelectCode={!isShareView ? onFilterCode : undefined}
            headerAction={
              !isShareView && onOpenTemporal ? (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("topAe")}
                  title="Explorer l'évolution temporelle du Top AE"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              ) : undefined
            }
          />
          <DiagRankCard
            title="Top DAS"
            subtitle={`Diagnostics associés · moy. ${summary.avgDasPerRhs.toLocaleString("fr-FR")} / RHS`}
            rows={diagTop.das}
            barClassName="bg-sky-600 dark:bg-sky-400"
            onSelectCode={!isShareView ? onFilterCode : undefined}
            headerAction={
              !isShareView && onOpenTemporal ? (
                <button
                  type="button"
                  onClick={() => onOpenTemporal("topDas")}
                  title="Explorer l'évolution temporelle du Top DAS"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                >
                  <TrendingUp className="h-3 w-3" />
                  Évolution
                </button>
              ) : undefined
            }
          />
        </div>
      )}
    </div>
  );
}
