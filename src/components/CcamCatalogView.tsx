"use client";

import { Check, Copy, Loader2, Search, ShieldAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CcamSearchEntry } from "@/lib/pmsiExtras";

interface CcamApiResponse {
  total: number;
  totalCatalog: number;
  baseCount: number;
  phaseCount: number;
  cmaCount: number;
  results: CcamSearchEntry[];
}

const PAGE_SIZE = 50;

export function CcamCatalogView() {
  const [query, setQuery] = useState("");
  const [includePhases, setIncludePhases] = useState(false);
  const [cmaOnly, setCmaOnly] = useState(false);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<CcamApiResponse | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchCcam = useCallback(async () => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (query.trim()) sp.set("q", query.trim());
      if (includePhases) sp.set("phases", "1");
      if (cmaOnly) sp.set("cma", "1");
      sp.set("limit", String(PAGE_SIZE));
      sp.set("offset", String(offset));
      const res = await fetch(`/api/ccam?${sp.toString()}`, { signal: ctrl.signal });
      if (!res.ok) {
        setError("Impossible de charger le référentiel CCAM 2026.");
        return;
      }
      const json = (await res.json()) as CcamApiResponse;
      setData(json);
    } catch {
      // Aborted
    } finally {
      if (!ctrl.signal.aborted) setLoading(false);
    }
  }, [query, includePhases, cmaOnly, offset]);

  useEffect(() => {
    const t = setTimeout(() => void fetchCcam(), 160);
    return () => {
      clearTimeout(t);
      abortRef.current?.abort();
    };
  }, [fetchCcam]);

  const handleCopy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => {
        setCopiedCode((curr) => (curr === code ? null : curr));
      }, 1400);
    } catch {
      // ignore clipboard errors
    }
  };

  const total = data?.total ?? 0;
  const page = Math.floor(offset / PAGE_SIZE) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Référentiel CCAM descriptive 2026
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {data
                ? `${data.baseCount.toLocaleString("fr-FR")} actes de base · ${data.phaseCount.toLocaleString("fr-FR")} variantes par phase (-P0/-P1…) · ${data.cmaCount} actes classés CMA (liste 9100)`
                : "Recherche plein texte par code CCAM (ex. DEQP003, EBLA003) ou mot-clé clinique."}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative min-w-[260px] flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setOffset(0);
              }}
              placeholder="Rechercher un code CCAM (DEQP003, EBLA003) ou un libellé…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:focus:bg-slate-800"
            />
            {query && (
              <button
                type="button"
                aria-label="Effacer la recherche CCAM"
                onClick={() => {
                  setQuery("");
                  setOffset(0);
                }}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700">
            <input
              type="checkbox"
              checked={includePhases}
              onChange={(e) => {
                setIncludePhases(e.target.checked);
                setOffset(0);
              }}
              className="accent-teal-600"
            />
            Inclure variantes par phase (-P0, -P1…)
          </label>

          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/70 px-3 py-2 text-xs font-semibold text-rose-800 transition hover:bg-rose-100/70 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/70">
            <input
              type="checkbox"
              checked={cmaOnly}
              onChange={(e) => {
                setCmaOnly(e.target.checked);
                setOffset(0);
              }}
              className="accent-rose-600"
            />
            CMA uniquement ({data?.cmaCount ?? 21})
          </label>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="tabular-nums">
            <strong className="text-slate-800 dark:text-slate-100">
              {total.toLocaleString("fr-FR")}
            </strong>{" "}
            acte(s) trouvé(s)
            {totalPages > 1 ? ` · page ${page} / ${totalPages}` : ""}
          </span>
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600 dark:text-teal-400" />}
        </div>

        {error && (
          <div className="p-6 text-center text-xs text-rose-700 dark:text-rose-300">{error}</div>
        )}

        {!error && data && data.results.length === 0 && !loading && (
          <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucun acte CCAM 2026 ne correspond à cette recherche.
          </div>
        )}

        {!error && data && data.results.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="w-40 px-4 py-2.5">Code</th>
                  <th className="w-28 px-3 py-2.5">Attributs</th>
                  <th className="px-4 py-2.5">Libellé officiel 2026</th>
                  <th className="w-20 px-3 py-2.5 text-right">Copier</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.results.map((item) => {
                  const isCopied = copiedCode === item.code;
                  return (
                    <tr
                      key={item.code}
                      className="transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-2.5 font-mono font-bold text-teal-700 dark:text-teal-300">
                        {item.code}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex flex-wrap gap-1">
                          {item.isCma && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                              <ShieldAlert className="h-2.5 w-2.5" />
                              CMA
                            </span>
                          )}
                          {item.phase && (
                            <span className="rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300">
                              {item.phase}
                            </span>
                          )}
                          {!item.isCma && !item.phase && (
                            <span className="text-[10px] text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2.5 leading-snug text-slate-700 dark:text-slate-200">
                        {item.label}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void handleCopy(item.code)}
                          title={`Copier ${item.code}`}
                          aria-label={`Copier ${item.code}`}
                          className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-1.5 text-slate-500 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:border-teal-600 dark:hover:text-teal-300"
                        >
                          {isCopied ? (
                            <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span className="tabular-nums">
              {offset + 1}–{Math.min(offset + PAGE_SIZE, total)} sur {total.toLocaleString("fr-FR")}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset <= 0 || loading}
                onClick={() => setOffset((o) => Math.max(0, o - PAGE_SIZE))}
                className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Préc.
              </button>
              <button
                type="button"
                disabled={offset + PAGE_SIZE >= total || loading}
                onClick={() => setOffset((o) => o + PAGE_SIZE)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Suiv.
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
