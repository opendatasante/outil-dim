"use client";

import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  FileWarning,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CsarAct, FgErrorItem } from "@/lib/pmsiExtras";

type SubTab = "csar" | "fg" | "pmsi2027";

interface Props {
  onSelectCimCode: (code: string) => void;
}

export function CsarFgTab({ onSelectCimCode }: Props) {
  const [sub, setSub] = useState<SubTab>("csar");

  // CSAR state
  const [csarQ, setCsarQ] = useState("");
  const [only2027, setOnly2027] = useState(false);
  const [csarRows, setCsarRows] = useState<CsarAct[]>([]);
  const [csarTotal, setCsarTotal] = useState(0);
  const [csarLoading, setCsarLoading] = useState(false);
  const [modulateurs, setModulateurs] = useState<
    { variable: string; modalite: string; label: string; pond: number | null }[]
  >([]);
  const csarAbortRef = useRef<AbortController | null>(null);
  const csarRefsLoadedRef = useRef(false);

  // FG errors state
  const [fgQ, setFgQ] = useState("");
  const [fgSev, setFgSev] = useState<"all" | "blocking" | "nonblocking">("all");
  const [fgRows, setFgRows] = useState<FgErrorItem[]>([]);
  const [fgCounts, setFgCounts] = useState({ all: 0, blocking: 0, nonBlocking: 0 });
  const [fgLoading, setFgLoading] = useState(false);
  const fgAbortRef = useRef<AbortController | null>(null);

  const loadCsar = useCallback(async () => {
    csarAbortRef.current?.abort();
    const ctrl = new AbortController();
    csarAbortRef.current = ctrl;
    const withRefs = !csarRefsLoadedRef.current;
    if (withRefs) csarRefsLoadedRef.current = true;
    setCsarLoading(true);
    try {
      const sp = new URLSearchParams();
      if (csarQ.trim()) sp.set("q", csarQ.trim());
      if (only2027) sp.set("only2027", "1");
      if (withRefs) sp.set("refs", "1");
      const res = await fetch(`/api/csar?${sp.toString()}`, { signal: ctrl.signal });
      if (!res.ok) return;
      const data = await res.json();
      setCsarRows(data.results || []);
      setCsarTotal(data.total || 0);
      if (data.modulateurs) setModulateurs(data.modulateurs);
    } catch {
      // aborted
    } finally {
      if (!ctrl.signal.aborted) setCsarLoading(false);
    }
  }, [csarQ, only2027]);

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
      const data = await res.json();
      setFgRows(data.results || []);
      setFgCounts({
        all: data.allCount || 0,
        blocking: data.blockingCount || 0,
        nonBlocking: data.nonBlockingCount || 0,
      });
    } catch {
      // aborted
    } finally {
      if (!ctrl.signal.aborted) setFgLoading(false);
    }
  }, [fgQ, fgSev]);

  useEffect(() => {
    if (sub !== "csar") return;
    const t = setTimeout(() => void loadCsar(), 150);
    return () => {
      clearTimeout(t);
      csarAbortRef.current?.abort();
    };
  }, [sub, loadCsar]);

  useEffect(() => {
    if (sub !== "fg") return;
    const t = setTimeout(() => void loadFg(), 150);
    return () => {
      clearTimeout(t);
      fgAbortRef.current?.abort();
    };
  }, [sub, loadFg]);

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            [
              ["csar", "Transcodeur CSAR ↔ CSARR", ArrowRightLeft],
              ["fg", "Erreurs FG", FileWarning],
              ["pmsi2027", "Repères PMSI 2027", CalendarClock],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSub(key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${sub === key
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          CSAR réf. 01/01/2027 · fin CSARR 27/06/2027
        </span>
      </div>

      {/* Sub-tab 1: CSAR <-> CSARR */}
      {sub === "csar" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={csarQ}
                  onChange={(e) => setCsarQ(e.target.value)}
                  placeholder="Rechercher un code CSAR (ex: 01E01, 10S04), CSARR (ex: ALQ+176) ou libellé…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
                />
                {csarQ && (
                  <button
                    aria-label="Effacer la recherche CSAR"
                    onClick={() => setCsarQ("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-xs font-semibold text-indigo-800 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-200">
                <input
                  type="checkbox"
                  checked={only2027}
                  onChange={(e) => setOnly2027(e.target.checked)}
                  className="accent-indigo-600"
                />
                Évolutions intervenants 2027 (7 actes)
              </label>
            </div>
            <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
              Au-delà du <strong>27 juin 2027</strong>, tout acte codé en CSARR conduira à un groupage en erreur{" "}
              <code className="rounded bg-rose-50 px-1 font-mono font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                CM 90 / GMT 9999
              </code>{" "}
              (non valorisé).
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>
                <strong className="text-slate-800 dark:text-slate-100">{csarTotal}</strong> acte(s) CSAR
              </span>
              {csarLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
            </div>

            <div className="scrollbar-thin max-h-[600px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {csarRows.length === 0 && !csarLoading && (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucun acte CSAR ne correspond à cette recherche.
                </div>
              )}
              {csarRows.map((act) => (
                <div key={act.code} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-teal-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                        {act.code}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {act.label}
                      </span>
                      {act.coll === "0" && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Individuel
                        </span>
                      )}
                      {act.coll === "1" && (
                        <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-medium text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                          Collectif
                        </span>
                      )}
                      {act.coll === "2" && (
                        <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-medium text-purple-800 dark:bg-purple-950/60 dark:text-purple-300">
                          Ind. / Coll.
                        </span>
                      )}
                    </div>
                    {act.gnSpe.length > 0 && (
                      <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                        Spé GN : {act.gnSpe.slice(0, 6).join(", ")}
                        {act.gnSpe.length > 6 ? "…" : ""}
                      </span>
                    )}
                  </div>

                  {act.note2027 && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-1.5 text-[11px] text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:text-indigo-200">
                      {act.note2027}
                    </div>
                  )}

                  {act.ponderations.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 text-[10px]">
                      {act.ponderations.map((p, idx) => (
                        <span
                          key={`${act.code}-${p.intervenant}-${p.coll}-${idx}`}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        >
                          int.{p.intervenant} · {p.points} pts
                        </span>
                      ))}
                    </div>
                  )}

                  {act.csarr.length > 0 && (
                    <div className="grid gap-1.5 pt-1 sm:grid-cols-2">
                      {act.csarr.map((m) => (
                        <div
                          key={`${act.code}-${m.code}`}
                          className="rounded-lg border border-slate-200/80 bg-slate-50/60 px-2.5 py-1.5 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                              {m.code}
                            </span>
                            {m.intervenants.length > 0 && (
                              <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                int. {m.intervenants.slice(0, 5).join(", ")}
                                {m.intervenants.length > 5 ? "…" : ""}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-600 dark:text-slate-400">
                            {m.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          {modulateurs.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Modulateurs &amp; modalités CSAR (extrait)
              </h3>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {modulateurs.slice(0, 12).map((m, i) => (
                  <div
                    key={`${m.modalite}-${i}`}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 text-[11px] dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-slate-100">
                      <span>
                        <code className="mr-1 font-mono text-teal-700 dark:text-teal-300">
                          {m.modalite || "Vide"}
                        </code>
                        {m.variable}
                      </span>
                      {m.pond !== null && (
                        <span className="font-mono text-slate-500 dark:text-slate-400">
                          {m.pond} pts
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-400">{m.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Sub-tab 2: FG Errors */}
      {sub === "fg" && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative min-w-[240px] flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={fgQ}
                  onChange={(e) => setFgQ(e.target.value)}
                  placeholder="Rechercher un code erreur FG (ex: 130, 154, 300) ou un motif…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100"
                />
                {fgQ && (
                  <button
                    aria-label="Effacer la recherche d'erreurs FG"
                    onClick={() => setFgQ("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="flex rounded-lg bg-slate-100 p-1 text-xs font-semibold dark:bg-slate-800">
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
                    className={`rounded-md px-2.5 py-1 transition ${fgSev === k
                      ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-300"
                      }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
              <span>
                <strong className="text-slate-800 dark:text-slate-100">{fgRows.length}</strong> code(s)
                erreur · source <code>FG_erreurs.TXT</code>
              </span>
              {fgLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
            </div>
            <div className="scrollbar-thin max-h-[560px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
              {fgRows.map((err) => (
                <div
                  key={`${err.code}-${err.label}`}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-12 rounded bg-slate-100 px-2 py-0.5 text-center font-mono font-bold text-slate-800 dark:bg-slate-800 dark:text-slate-200">
                      {err.code}
                    </span>
                    <span className="text-slate-700 dark:text-slate-200">{err.label}</span>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${err.blocking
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

      {/* Sub-tab 3: Repères PMSI 2027 */}
      {sub === "pmsi2027" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-5 shadow-sm dark:border-amber-800/70 dark:bg-amber-950/30">
            <h3 className="text-sm font-semibold text-amber-900 dark:text-amber-200">
              Semaine à cheval 2026–2027 (28 déc. 2026 → 3 janv. 2027)
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-amber-900/90 dark:text-amber-100/90">
              Double transmission obligatoire au <strong>M12 2026</strong> et au{" "}
              <strong>M1 2027</strong> pour tout séjour actif sur cette semaine (Notice
              ATIH-274-8-2026 p. 17) :
            </p>
            <ul className="mt-2.5 space-y-1.5 text-xs text-slate-800 dark:text-slate-200">
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-rose-700 dark:bg-slate-900 dark:text-rose-300">
                  R810 / R811
                </code>{" "}
                — HC absent en M12 2026 / M1 2027 (groupage en <strong>CM 90</strong>).
              </li>
              <li>
                <code className="rounded bg-white px-1.5 py-0.5 font-mono font-bold text-rose-700 dark:bg-slate-900 dark:text-rose-300">
                  R808 / R809
                </code>{" "}
                — HTP absent en M12 2026 / M1 2027 (journées non transmises non valorisées).
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-5 shadow-sm dark:border-indigo-800/70 dark:bg-indigo-950/30">
            <h3 className="text-sm font-semibold text-indigo-900 dark:text-indigo-200">
              Nouveaux codes CIM-10 PMSI 2027 (CMD 29)
            </h3>
            <p className="mt-1.5 text-xs text-indigo-900/80 dark:text-indigo-200/80">
              Déjà intégrés à la base (cliquez pour ouvrir la fiche code) :
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {[
                ["Z493", "Z49.3", "Dialyse forfaitisée"],
                ["Z494", "Z49.4", "Dialyse de repli"],
                ["Z495", "Z49.5", "Dialyse de transition"],
                ["Z5102", "Z51.02", "Radiothérapie forfaitisée"],
              ].map(([norm, disp, desc]) => (
                <button
                  key={norm}
                  type="button"
                  onClick={() => onSelectCimCode(norm)}
                  className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-left transition hover:border-teal-400 hover:bg-teal-50/50 dark:border-indigo-800/70 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <div className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                    {disp}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{desc}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 md:col-span-2">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Transition CSAR → fin de dérogation CSARR (2027)
            </h3>
            <div className="mt-2 grid gap-3 text-xs text-slate-700 dark:text-slate-300 sm:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                <div className="font-semibold text-teal-700 dark:text-teal-300">1er janvier 2027</div>
                <p className="mt-1">Le CSAR devient la nomenclature officielle de référence en SMR.</p>
              </div>
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-800/60 dark:bg-amber-950/35">
                <div className="font-semibold text-amber-800 dark:text-amber-300">Jusqu’au 27 juin 2027</div>
                <p className="mt-1">Dérogation temporaire autorisant encore la saisie CSARR dans les RHS.</p>
              </div>
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-800/60 dark:bg-rose-950/35">
                <div className="font-semibold text-rose-800 dark:text-rose-300">À partir du 28 juin 2027</div>
                <p className="mt-1">Tout acte CSARR provoque une erreur CM 90 / GMT 9999 non valorisé.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
