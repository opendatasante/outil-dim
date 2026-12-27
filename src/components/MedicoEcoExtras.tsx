"use client";

import { ArrowLeftRight, Droplets, Radio, X } from "lucide-react";
import { useMemo, useState } from "react";
import {
  computeBalneoPts,
  computeGmtValuation,
  computeTelereadaptation,
  formatEur as fmtEur,
  isSingleDayForfait,
  type GmtRow,
} from "@/lib/smrCalc";

export interface GmtRowWithWeekly extends GmtRow {
  weeklyGmt?: GmtRow | null;
}

export function GmtComparatorCard({
  primary,
  secondary,
  days,
  factor,
  oncSupplement,
  onClearSecondary,
}: {
  primary: GmtRowWithWeekly;
  secondary: GmtRowWithWeekly;
  days: number;
  factor: number;
  oncSupplement: boolean;
  onClearSecondary: () => void;
}) {
  const valA = computeGmtValuation(primary, days, factor, {
    weeklyGmt: primary.weeklyGmt,
    oncSupplement,
  });
  const valB = computeGmtValuation(secondary, days, factor, {
    weeklyGmt: secondary.weeklyGmt,
    oncSupplement,
  });
  const diff = valB.adjustedAmount - valA.adjustedAmount;
  const pct = valA.adjustedAmount > 0 ? (diff / valA.adjustedAmount) * 100 : 0;

  return (
    <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 dark:border-indigo-800/70 dark:bg-indigo-950/30">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-indigo-800 dark:text-indigo-300">
          <ArrowLeftRight className="h-4 w-4" />
          Comparateur à {days} {isSingleDayForfait(primary) ? "venue(s)" : "jour(s)"}
        </h3>
        <button
          type="button"
          onClick={onClearSecondary}
          className="inline-flex items-center gap-1 rounded-md border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-medium text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-slate-900 dark:text-indigo-300 dark:hover:bg-indigo-900/50"
        >
          <X className="h-3 w-3" />
          Retirer
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { tag: "Sélection A", row: primary, val: valA },
          { tag: "Référence B", row: secondary, val: valB },
        ].map(({ tag, row, val }) => (
          <div
            key={`${tag}-${row.gmt}-${row.gme}`}
            className="rounded-xl border border-white/80 bg-white p-3 shadow-xs dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
              <span>{tag}</span>
              <span className="font-mono text-teal-700 dark:text-teal-300">GMT {row.gmt}</span>
            </div>
            <div className="mt-0.5 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
              GME {row.gme}
            </div>
            <div className="mt-1.5 font-mono text-lg font-bold text-teal-800 dark:text-teal-200">
              {fmtEur(val.adjustedAmount)}
            </div>
            <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
              {fmtEur(val.perUnitAmount)} {val.unitLabel} · {val.zone}
            </div>
          </div>
        ))}

        <div className="flex flex-col justify-center rounded-xl border border-indigo-200 bg-white p-3 dark:border-indigo-800/70 dark:bg-slate-900">
          <div className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
            Écart (B − A)
          </div>
          <div
            className={`mt-1 font-mono text-lg font-bold ${
              diff > 0
                ? "text-emerald-700 dark:text-emerald-400"
                : diff < 0
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-slate-700 dark:text-slate-300"
            }`}
          >
            {diff >= 0 ? "+" : ""}
            {fmtEur(diff)}
          </div>
          <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
            {pct >= 0 ? "+" : ""}
            {pct.toFixed(1)} % à durée égale
          </div>
          <p className="mt-1 text-[10px] leading-snug text-slate-500 dark:text-slate-400">
            La hiérarchie HC s’observe sur la recette moyenne au séjour, pas sur TZF1 seul.
          </p>
        </div>
      </div>
    </div>
  );
}

export function BalneoPtsCard() {
  const [volume, setVolume] = useState(150);
  const res = useMemo(() => computeBalneoPts(volume), [volume]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Droplets className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          Calculateur PTS Balnéothérapie (tranches m³)
        </h3>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          Notice 2024/2025 p. 25
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label htmlFor="balneo-volume" className="text-xs font-medium text-slate-700 dark:text-slate-300">
          Volume du bassin (m³)
        </label>
        <input
          id="balneo-volume"
          type="number"
          min={0}
          max={1000}
          value={volume}
          onChange={(e) => setVolume(Math.max(0, Number(e.target.value) || 0))}
          className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
          {res.tier}
        </span>
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50">
        {res.eligible ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-xs text-slate-600 dark:text-slate-300">
              <div>
                Part fixe : <strong className="font-mono">{fmtEur(res.fixedPart, 0)}</strong> · Part
                variable : <strong className="font-mono">{fmtEur(res.variablePart, 0)}</strong>
              </div>
              <div className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                {res.formula}
              </div>
            </div>
            <div className="font-mono text-xl font-bold text-teal-800 dark:text-teal-200">
              {fmtEur(res.total, 0)}
            </div>
          </div>
        ) : (
          <p className="text-xs text-amber-700 dark:text-amber-300">{res.formula}</p>
        )}
      </div>
    </div>
  );
}

export function TelereadaptationCard({
  selectedHtpTarif,
  factor,
}: {
  selectedHtpTarif: number | null;
  factor: number;
}) {
  const [hasZ753, setHasZ753] = useState(true);
  const [nbActes, setNbActes] = useState(6);
  const [nbProfs, setNbProfs] = useState(2);
  const [gmtTarif, setGmtTarif] = useState(219.58);

  const effectiveTarif = selectedHtpTarif ?? gmtTarif;
  const res = useMemo(
    () =>
      computeTelereadaptation({
        hasZ753,
        nbActesRr: nbActes,
        nbProfTypes: nbProfs,
        htpGmtTarif: effectiveTarif,
        factor,
      }),
    [hasZ753, nbActes, nbProfs, effectiveTarif, factor],
  );

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Radio className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          Forfait Téléréadaptation (HTP)
        </h3>
        <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          Notice 2024/2025 p. 26
        </span>
      </div>

      <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          <input
            type="checkbox"
            checked={hasZ753}
            onChange={(e) => setHasZ753(e.target.checked)}
            className="accent-teal-600"
          />
          DAS Z75.3 présent
        </label>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <label htmlFor="tele-gmt" className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            GMT HTP (€)
          </label>
          <input
            id="tele-gmt"
            type="number"
            min={0}
            step="0.01"
            disabled={selectedHtpTarif !== null}
            value={selectedHtpTarif !== null ? selectedHtpTarif : gmtTarif}
            onChange={(e) => setGmtTarif(Math.max(0, Number(e.target.value) || 0))}
            className="w-24 rounded border border-slate-200 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-slate-900 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <label htmlFor="tele-actes" className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Actes RR / sem.
          </label>
          <input
            id="tele-actes"
            type="number"
            min={0}
            max={40}
            value={nbActes}
            onChange={(e) => setNbActes(Math.max(0, Number(e.target.value) || 0))}
            className="w-16 rounded border border-slate-200 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>

        <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 dark:border-slate-700 dark:bg-slate-800">
          <label htmlFor="tele-profs" className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
            Types de prof.
          </label>
          <input
            id="tele-profs"
            type="number"
            min={0}
            max={10}
            value={nbProfs}
            onChange={(e) => setNbProfs(Math.max(0, Number(e.target.value) || 0))}
            className="w-16 rounded border border-slate-200 bg-white px-2 py-0.5 text-right font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/50">
        {res.eligible ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <strong>{res.reconstructedDays} j</strong> reconstituée(s) × 2 × GMT{" "}
              <span className="font-mono">{fmtEur(effectiveTarif)}</span>
            </div>
            <div className="font-mono text-xl font-bold text-teal-800 dark:text-teal-200">
              {fmtEur(res.adjustedAmount)}
            </div>
          </div>
        ) : (
          <p className="text-xs text-amber-700 dark:text-amber-300">{res.reason}</p>
        )}
      </div>
    </div>
  );
}
