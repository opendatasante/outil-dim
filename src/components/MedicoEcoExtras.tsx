"use client";

import { ChevronDown, Droplets, Radio } from "lucide-react";
import { useMemo, useState } from "react";
import {
  computeBalneoPts,
  computeTelereadaptation,
  formatEur as fmtEur,
  type GmtRow,
} from "@/lib/smrCalc";

export interface GmtRowWithWeekly extends GmtRow {
  weeklyGmt?: GmtRow | null;
}

export function BalneoPtsCard({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  const [volume, setVolume] = useState(150);
  const res = useMemo(() => computeBalneoPts(volume), [volume]);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-2xl"
      >
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Droplets className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          Calculateur PTS Balnéothérapie (tranches m³)
        </h3>
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Notice 2024/2025 p. 25
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-4 pb-4 pt-3 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-3">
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
              className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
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
      )}
    </div>
  );
}

export function TelereadaptationCard({
  selectedHtpTarif,
  factor,
  defaultOpen = false,
}: {
  selectedHtpTarif: number | null;
  factor: number;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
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
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 rounded-2xl"
      >
        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Radio className="h-4 w-4 text-teal-600 dark:text-teal-400" />
          Forfait Téléréadaptation (HTP)
        </h3>
        <div className="flex items-center gap-2">
          <span className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            Notice 2024/2025 p. 26
          </span>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${open ? "rotate-180" : ""}`}
          />
        </div>
      </button>

      {open && (
        <div className="border-t border-slate-100 px-4 pb-4 pt-3 dark:border-slate-800">
          <div className="grid gap-2.5 sm:grid-cols-2">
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
      )}
    </div>
  );
}
