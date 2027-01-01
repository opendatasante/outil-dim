"use client";

import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Info,
  Search,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";
import {
  computeOngoingSummary,
  filterAndSortOngoingRows,
  type OngoingFilter,
  type OngoingSort,
  type OngoingStayRow,
  type ThresholdLevelEvaluation,
} from "@/lib/rhsOngoing";
import type { RhsCodeRefMap, RhsDashboardSummary } from "@/lib/rhsTypes";

function fmtNum(v: number | null | undefined, suffix = ""): string {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v.toLocaleString("fr-FR")}${suffix}`;
}

function fmtDateFr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
}

function fmtDelta(delta: number | null, unit: string): string {
  if (delta === null || Number.isNaN(delta)) return "—";
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta.toLocaleString("fr-FR")} ${unit}`;
}

function TargetBadge({ row }: { row: OngoingStayRow }) {
  const { threshold } = row;
  if (threshold.status === "optimal") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
        <CheckCircle2 className="h-3 w-3" />
        Optimal ({threshold.optimalTarget?.code})
      </span>
    );
  }
  if (threshold.status === "no-acts") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
        <AlertCircle className="h-3 w-3" />
        Aucun acte CSAR(R)
      </span>
    );
  }
  if (threshold.status === "no-points") {
    return (
      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
        <Info className="h-3 w-3" />
        Pondération absente (RHS brut)
      </span>
    );
  }
  if (threshold.status === "no-threshold" || !threshold.nextTarget) {
    return (
      <span className="text-[11px] text-slate-400 dark:text-slate-500">
        Sans seuil CSAR
      </span>
    );
  }

  const t = threshold.nextTarget;
  const barColor = threshold.isCloseToTarget
    ? "bg-amber-500 dark:bg-amber-400"
    : "bg-teal-600 dark:bg-teal-500";
  const textAccent = threshold.isCloseToTarget
    ? "text-amber-700 dark:text-amber-300"
    : "text-slate-700 dark:text-slate-200";

  return (
    <div className="min-w-[190px] space-y-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className={`font-semibold ${textAccent}`}>
          Vers {t.code} ({threshold.isCloseToTarget ? "proche" : `${Math.round(t.progressPct)} %`})
        </span>
        <span className="font-mono text-[10px] text-slate-500 tabular-nums dark:text-slate-400">
          {Math.round(t.progressPct)} %
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className={`h-full rounded-full transition-all ${barColor}`}
          style={{ width: `${Math.max(2, Math.min(100, t.progressPct))}%` }}
        />
      </div>
      <div className="flex flex-wrap gap-x-2 gap-y-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:text-slate-300">
        {t.missingSej > 0 && (
          <span className="font-semibold text-amber-700 dark:text-amber-300">
            −{t.missingSej.toLocaleString("fr-FR")} pts (séj.)
          </span>
        )}
        {t.missingJour > 0 && (
          <span className="font-semibold text-rose-700 dark:text-rose-300">
            −{t.missingJour.toLocaleString("fr-FR")} pts/{threshold.unitLabel === "venue" ? "v." : "j"}
          </span>
        )}
        {t.estimatedDaysToSej !== null && t.missingJour === 0 && (
          <span className="text-slate-500 dark:text-slate-400">
            ~{t.estimatedDaysToSej} j ouvré{t.estimatedDaysToSej > 1 ? "s" : ""}
          </span>
        )}
      </div>
    </div>
  );
}

function LevelDetailCard({
  title,
  evalData,
  pointsTotal,
  pointsPerDay,
  unitLabel,
}: {
  title: string;
  evalData: ThresholdLevelEvaluation;
  pointsTotal: number;
  pointsPerDay: number | null;
  unitLabel: "j lun–ven" | "venue";
}) {
  return (
    <div
      className={`rounded-lg border p-3 text-xs ${
        evalData.reached
          ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/70 dark:bg-emerald-950/30"
          : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-slate-900 dark:text-slate-100">
          {title} — <span className="font-mono text-teal-700 dark:text-teal-300">{evalData.code}</span>
        </span>
        {evalData.reached ? (
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Atteint
          </span>
        ) : (
          <span className="font-mono text-[11px] font-semibold text-amber-700 tabular-nums dark:text-amber-300">
            {Math.round(evalData.progressPct)} %
          </span>
        )}
      </div>
      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{evalData.label}</p>

      <div className="mt-2.5 space-y-1.5 font-mono text-[11px] tabular-nums">
        {evalData.seuilSej !== null && (
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-slate-600 dark:text-slate-400">Cumul séjour</span>
            <span>
              <strong className="text-slate-900 dark:text-slate-100">
                {pointsTotal.toLocaleString("fr-FR")}
              </strong>{" "}
              / {evalData.seuilSej.toLocaleString("fr-FR")} pts{" "}
              {evalData.missingSej > 0 ? (
                <span className="font-semibold text-amber-700 dark:text-amber-300">
                  (−{evalData.missingSej.toLocaleString("fr-FR")})
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400">✓</span>
              )}
            </span>
          </div>
        )}
        {evalData.seuilJour !== null && (
          <div className="flex items-center justify-between gap-2">
            <span className="font-sans text-slate-600 dark:text-slate-400">
              Rythme / {unitLabel}
            </span>
            <span>
              <strong className="text-slate-900 dark:text-slate-100">
                {pointsPerDay !== null ? pointsPerDay.toLocaleString("fr-FR") : "—"}
              </strong>{" "}
              / {evalData.seuilJour.toLocaleString("fr-FR")} pts{" "}
              {evalData.missingJour > 0 ? (
                <span className="font-semibold text-rose-700 dark:text-rose-300">
                  (−{evalData.missingJour.toLocaleString("fr-FR")})
                </span>
              ) : (
                <span className="text-emerald-600 dark:text-emerald-400">✓</span>
              )}
            </span>
          </div>
        )}
        {evalData.missingExtraForJour > 0 && (
          <p className="pt-1 font-sans text-[11px] text-rose-700 dark:text-rose-300">
            Il manque <strong>{evalData.missingExtraForJour.toLocaleString("fr-FR")} pts</strong> cumulés
            pour rattraper le rythme de {evalData.seuilJour} pts/{unitLabel}.
          </p>
        )}
        {evalData.estimatedDaysToSej !== null && evalData.missingJour === 0 && (
          <p className="pt-1 font-sans text-[11px] text-slate-500 dark:text-slate-400">
            À ce rythme, le seuil cumulé est atteint dans ~{evalData.estimatedDaysToSej} jour
            {evalData.estimatedDaysToSej > 1 ? "s" : ""} ouvré{evalData.estimatedDaysToSej > 1 ? "s" : ""}.
          </p>
        )}
      </div>
    </div>
  );
}

export function RhsOngoingTab({
  summary,
  codeRefs,
  onOpenStay,
}: {
  summary: RhsDashboardSummary;
  codeRefs: RhsCodeRefMap | null;
  onOpenStay: (numSejour: string) => void;
}) {
  const [filter, setFilter] = useState<OngoingFilter>("all");
  const [sort, setSort] = useState<OngoingSort>("gap");
  const [search, setSearch] = useState("");
  const [expandedStay, setExpandedStay] = useState<string | null>(null);

  const ongoing = useMemo(
    () => computeOngoingSummary(summary, codeRefs?.gnThresholds),
    [summary, codeRefs?.gnThresholds],
  );

  const displayedRows = useMemo(
    () => filterAndSortOngoingRows(ongoing.rows, filter, sort, search),
    [ongoing.rows, filter, sort, search],
  );

  const hasThresholds = Boolean(
    codeRefs?.gnThresholds && Object.keys(codeRefs.gnThresholds).length > 0,
  );

  if (ongoing.total === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
        <Clock className="mx-auto h-8 w-8 text-slate-400" />
        <h3 className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
          Aucun séjour en cours dans ce fichier
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Tous les séjours ({summary.totalStays}) disposent d&apos;une date de sortie renseignée.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Comparison Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Séjours en cours
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {ongoing.total}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {ongoing.hcCount} HC · {ongoing.htpCount} HTP ({ongoing.pctOfAllStays.toLocaleString("fr-FR")} %)
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Durée écoulée moy.
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {fmtNum(ongoing.currentLosMean)}{" "}
            {ongoing.currentLosMean !== null && (
              <span className="text-sm font-normal text-slate-500">j</span>
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            DMS terminés : {fmtNum(ongoing.referenceDmsMean, " j")} ({ongoing.completedRefCount} séj.)
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Points CSAR / j (HC)
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {fmtNum(ongoing.ongoingPointsPerDay)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Global : {fmtNum(ongoing.globalPointsPerDay, " pts/j")}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            AVQ Phy. / Cog.
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-slate-900 tabular-nums dark:text-slate-100">
            {fmtNum(ongoing.ongoingAvqPhy)}
            <span className="text-sm font-normal text-slate-400"> / {fmtNum(ongoing.ongoingAvqCog)}</span>
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Global : {fmtNum(ongoing.globalAvqPhy)} / {fmtNum(ongoing.globalAvqCog)}
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Points à compléter
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-amber-600 tabular-nums dark:text-amber-400">
            {ongoing.gapCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            dont {ongoing.closeCount} proche{ongoing.closeCount > 1 ? "s" : ""} (≥ 75 %)
          </p>
        </div>

        <div className="p-4">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Palier optimal
          </p>
          <p className="mt-1 font-mono text-2xl font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
            {ongoing.optimalCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {ongoing.noActsCount > 0
              ? `${ongoing.noActsCount} sans acte CSAR`
              : `${ongoing.criticalCount} critique · ${ongoing.alertCount} alerte`}
          </p>
        </div>
      </div>

      {/* Comparison Panel: Ongoing vs Global averages */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Profil des séjours en cours vs moyennes globales
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              La durée déjà écoulée est comparée à la DMS des {ongoing.completedRefCount} séjours terminés.
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-teal-600 dark:bg-teal-400" />
              En cours
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" />
              Moyenne globale / terminés
            </span>
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {ongoing.comparisons.map((m) => {
            const ongPct =
              m.ongoingValue !== null ? Math.min(100, (m.ongoingValue / m.maxScale) * 100) : 0;
            const refPct =
              m.globalValue !== null ? Math.min(100, (m.globalValue / m.maxScale) * 100) : 0;
            const deltaColor =
              m.delta === null || m.delta === 0
                ? "text-slate-500 dark:text-slate-400"
                : m.key === "csarPts" || m.key === "csarActs" || m.key === "htpActs"
                  ? m.delta > 0
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-amber-700 dark:text-amber-300"
                  : "text-slate-600 dark:text-slate-300";

            return (
              <div
                key={m.key}
                title={m.hint}
                className="rounded-lg border border-slate-100 bg-slate-50/60 p-3 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-medium leading-tight text-slate-600 dark:text-slate-300">
                    {m.label}
                  </p>
                  {m.delta !== null && (
                    <span className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${deltaColor}`}>
                      {fmtDelta(m.delta, "")}
                    </span>
                  )}
                </div>

                <div className="mt-2.5 space-y-1.5">
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/70">
                      <div
                        className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
                        style={{ width: `${ongPct}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-[11px] font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {fmtNum(m.ongoingValue)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-700/70">
                      <div
                        className="h-full rounded-full bg-slate-400 dark:bg-slate-500"
                        style={{ width: `${refPct}%` }}
                      />
                    </div>
                    <span className="w-12 text-right font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                      {fmtNum(m.globalValue)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {!hasThresholds && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>
            Seuils officiels GN non chargés : activez l&apos;enrichissement par les référentiels
            pour calculer les points CSAR(R) manquants vers le palier optimal.
          </span>
        </div>
      )}

      {/* Filter & Table Card */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                ["all", `Tous (${ongoing.total})`],
                ["gap", `À compléter (${ongoing.gapCount})`],
                ["close", `Proches ≥ 75 % (${ongoing.closeCount})`],
                ["optimal", `Optimal (${ongoing.optimalCount})`],
                ["alerts", `Alertes / sans acte`],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter(k)}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  filter === k
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrer séjour, UM, GME, MMP…"
                className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Effacer le filtre"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Trier les séjours en cours"
              value={sort}
              onChange={(e) => setSort(e.target.value as OngoingSort)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="gap">Tri : écart au palier</option>
              <option value="duration">Tri : durée écoulée</option>
              <option value="pointsPerDay">Tri : points CSAR / j</option>
              <option value="severity">Tri : gravité anomalies</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
              <tr>
                <th className="w-8 px-3 py-2.5" />
                <th className="px-3 py-2.5">Séjour / Entrée</th>
                <th className="px-3 py-2.5">Durée vs DMS</th>
                <th className="px-3 py-2.5">GME / GN</th>
                <th className="px-3 py-2.5 text-right">Points CSAR(R)</th>
                <th className="px-3 py-2.5">Progression vers optimal</th>
                <th className="px-3 py-2.5 text-right">AVQ</th>
                <th className="px-3 py-2.5 text-center">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400"
                  >
                    Aucun séjour en cours ne correspond à ce filtre.
                  </td>
                </tr>
              ) : (
                displayedRows.map((row) => {
                  const { stay, threshold, losVsDmsPct, referenceDms } = row;
                  const isOpen = expandedStay === stay.numSejour;
                  return (
                    <OngoingTableRow
                      key={stay.numSejour}
                      row={row}
                      expanded={isOpen}
                      losVsDmsPct={losVsDmsPct}
                      referenceDms={referenceDms}
                      onToggle={() => setExpandedStay(isOpen ? null : stay.numSejour)}
                      onOpenStay={() => onOpenStay(stay.numSejour)}
                    />
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function OngoingTableRow({
  row,
  expanded,
  losVsDmsPct,
  referenceDms,
  onToggle,
  onOpenStay,
}: {
  row: OngoingStayRow;
  expanded: boolean;
  losVsDmsPct: number | null;
  referenceDms: number | null;
  onToggle: () => void;
  onOpenStay: () => void;
}) {
  const { stay, threshold } = row;
  return (
    <>
      <tr
        onClick={onToggle}
        className="cursor-pointer transition hover:bg-slate-50/90 dark:hover:bg-slate-800/50"
      >
        <td className="px-3 py-2.5 text-slate-400">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </td>
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
              {stay.numSejour}
            </span>
            <span
              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                stay.typeHosp === "HTP"
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                  : "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300"
              }`}
            >
              {stay.typeHosp}
            </span>
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {stay.um || "—"} · Entrée {fmtDateFr(stay.entryDate)} · {stay.weekCount} sem.
          </div>
        </td>
        <td className="px-3 py-2.5">
          <div className="min-w-[110px]">
            <div className="font-mono text-xs font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {stay.calendarDays} j
              {referenceDms !== null && (
                <span className="ml-1 text-[10px] font-normal text-slate-400">
                  / {referenceDms.toLocaleString("fr-FR")} j
                </span>
              )}
            </div>
            {losVsDmsPct !== null && (
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <div
                  className={`h-full rounded-full ${
                    losVsDmsPct > 110
                      ? "bg-rose-500 dark:bg-rose-400"
                      : "bg-slate-500 dark:bg-slate-400"
                  }`}
                  style={{ width: `${Math.min(100, losVsDmsPct)}%` }}
                />
              </div>
            )}
          </div>
        </td>
        <td className="px-3 py-2.5">
          <div className="font-mono font-semibold text-teal-700 dark:text-teal-300">
            {stay.gme || "—"}
          </div>
          <div className="mt-0.5 max-w-[180px] truncate text-[11px] text-slate-500 dark:text-slate-400" title={threshold.gnLabel}>
            {threshold.currentLevelLabel !== "—" ? `${threshold.currentLevel} · ${threshold.currentLevelLabel}` : threshold.gnLabel}
          </div>
        </td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
          <div className="font-semibold text-slate-900 dark:text-slate-100">
            {threshold.pointsTotal > 0 ? `${threshold.pointsTotal.toLocaleString("fr-FR")} pts` : "—"}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {threshold.pointsPerDay !== null && threshold.pointsTotal > 0
              ? `${threshold.pointsPerDay.toLocaleString("fr-FR")} pts/${threshold.unitLabel === "venue" ? "v." : "j"}`
              : `${stay.csarCount} acte${stay.csarCount > 1 ? "s" : ""}`}
          </div>
        </td>
        <td className="px-3 py-2.5">
          <TargetBadge row={row} />
        </td>
        <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
          {stay.avqPhyLast !== null ? (
            <>
              {stay.avqPhyLast}
              <span className="text-slate-400"> / {stay.avqCogLast ?? "—"}</span>
            </>
          ) : (
            "—"
          )}
        </td>
        <td className="px-3 py-2.5 text-center">
          {stay.worstSeverity === "critique" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
              {stay.issues.length} crit.
            </span>
          ) : stay.worstSeverity === "alerte" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
              {stay.issues.length} alerte
            </span>
          ) : stay.worstSeverity === "info" ? (
            <span className="inline-flex items-center gap-1 rounded-md bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
              {stay.issues.length} info
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              OK
            </span>
          )}
        </td>
      </tr>

      {expanded && (
        <tr className="bg-slate-50/70 dark:bg-slate-950/40">
          <td colSpan={8} className="px-5 py-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Target className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    Détail des seuils officiels — {threshold.gnLabel} ({threshold.gn || "—"})
                  </span>
                  {stay.mmp && (
                    <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      MMP {stay.mmp}
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenStay();
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-700 transition hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950/50"
                >
                  Ouvrir dans Séjours
                  <ArrowUpRight className="h-3 w-3" />
                </button>
              </div>

              {(threshold.intermediateTarget || threshold.optimalTarget) ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {threshold.intermediateTarget && (
                    <LevelDetailCard
                      title="Palier intermédiaire"
                      evalData={threshold.intermediateTarget}
                      pointsTotal={threshold.pointsTotal}
                      pointsPerDay={threshold.pointsPerDay}
                      unitLabel={threshold.unitLabel}
                    />
                  )}
                  {threshold.optimalTarget && (
                    <LevelDetailCard
                      title="Palier optimal"
                      evalData={threshold.optimalTarget}
                      pointsTotal={threshold.pointsTotal}
                      pointsPerDay={threshold.pointsPerDay}
                      unitLabel={threshold.unitLabel}
                    />
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucun seuil numérique CSAR(R) défini pour ce groupe nosologique / mode d&apos;hospitalisation.
                </p>
              )}

              {threshold.commentaire && (
                <p className="flex items-start gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span>{threshold.commentaire}</span>
                </p>
              )}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
