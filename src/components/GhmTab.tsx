"use client";

import {
  ArrowLeft,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSearch,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";
import { GuidesMethodoView } from "./GuidesMethodoView";
import { useEffect, useMemo, useState } from "react";
import {
  filterGhmRacines,
  GHM_TYPE_LABELS,
  type GhmCmaEntry,
  type GhmListEntry,
  type GhmOverviewData,
  type GhmSearchHit,
} from "@/lib/ghmHistory";

type InnerTab = "racines" | "lists" | "cma" | "manuals" | "guides" | "sources";

interface PageViewerState {
  docId: string;
  year: string;
  volume: number;
  shortTitle: string;
  pageCount: number;
  page: number;
  text: string;
}

export function GhmTab() {
  const [data, setData] = useState<GhmOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [innerTab, setInnerTab] = useState<InnerTab>("racines");

  // Racines GHM filter
  const [cmdFilter, setCmdFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [racineQuery, setRacineQuery] = useState("");

  // Diagnostics / Actes lists state
  const [listKind, setListKind] = useState<"diags" | "actes">("diags");
  const [listCmd, setListCmd] = useState("");
  const [listQuery, setListQuery] = useState("");
  const [listTotal, setListTotal] = useState(0);
  const [listItems, setListItems] = useState<GhmListEntry[]>([]);
  const [listLoading, setListLoading] = useState(false);

  // CMA state
  const [cmaLevel, setCmaLevel] = useState<"" | "2" | "3" | "4">("");
  const [cmaQuery, setCmaQuery] = useState("");
  const [cmaTotal, setCmaTotal] = useState(0);
  const [cmaItems, setCmaItems] = useState<GhmCmaEntry[]>([]);
  const [cmaLoading, setCmaLoading] = useState(false);

  // Manuals state
  const [manualVol, setManualVol] = useState<1 | 2 | 3>(1);
  const [manualQuery, setManualQuery] = useState("");
  const [manualVolFilter, setManualVolFilter] = useState<"all" | "1" | "2" | "3">("all");
  const [searchHits, setSearchHits] = useState<GhmSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Inline page reader
  const [viewer, setViewer] = useState<PageViewerState | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/ghm")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<GhmOverviewData>;
      })
      .then((json) => {
        if (active) setData(json);
      })
      .catch(() => {
        if (active) setError("Impossible de charger le référentiel des GHM MCO 2026.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Fetch diagnostics / actes lists
  useEffect(() => {
    if (innerTab !== "lists") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setListLoading(true);
      try {
        const sp = new URLSearchParams({
          kind: listKind,
          limit: "80",
        });
        if (listCmd) sp.set("cmd", listCmd);
        if (listQuery.trim()) sp.set("q", listQuery.trim());
        const res = await fetch(`/api/ghm?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { total: number; items: GhmListEntry[] };
        setListTotal(json.total);
        setListItems(json.items);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) setListLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [innerTab, listKind, listCmd, listQuery]);

  // Fetch CMA MCO 2026
  useEffect(() => {
    if (innerTab !== "cma") return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setCmaLoading(true);
      try {
        const sp = new URLSearchParams({ kind: "cma", limit: "100" });
        if (cmaLevel) sp.set("level", cmaLevel);
        if (cmaQuery.trim()) sp.set("q", cmaQuery.trim());
        const res = await fetch(`/api/ghm?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { total: number; items: GhmCmaEntry[] };
        setCmaTotal(json.total);
        setCmaItems(json.items);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) setCmaLoading(false);
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [innerTab, cmaLevel, cmaQuery]);

  // Full-text manual search
  useEffect(() => {
    if (innerTab !== "manuals") return;
    const trimmed = manualQuery.trim();
    if (trimmed.length < 2) {
      setSearchHits([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const sp = new URLSearchParams({ search: trimmed, vol: manualVolFilter, limit: "40" });
        const res = await fetch(`/api/ghm?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { hits: GhmSearchHit[] };
        setSearchHits(json.hits || []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [innerTab, manualQuery, manualVolFilter]);

  const openPage = async (docId: string, page: number) => {
    if (!page || page < 1) return;
    setViewerLoading(true);
    try {
      const res = await fetch(`/api/ghm?doc=${encodeURIComponent(docId)}&page=${encodeURIComponent(String(page))}`);
      if (!res.ok) return;
      const json = (await res.json()) as PageViewerState;
      setViewer(json);
    } finally {
      setViewerLoading(false);
    }
  };

  const filteredRacines = useMemo(() => {
    if (!data) return [];
    return filterGhmRacines(data.racines, {
      cmd: cmdFilter,
      type: typeFilter,
      query: racineQuery,
    });
  }, [data, cmdFilter, typeFilter, racineQuery]);

  const activeManualDoc = useMemo(
    () => data?.documents.find((d) => d.volume === manualVol) ?? null,
    [data, manualVol],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
        Chargement du référentiel GHM MCO 2026…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
        {error || "Données GHM indisponibles."}
      </div>
    );
  }

  const vol2DocId = data.documents.find((d) => d.volume === 2)?.id ?? "ghm-2026-vol2";

  return (
    <div className="space-y-4">
      {/* Header + 3 volumes overview */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <Layers className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Manuel des Groupes Homogènes de Malades (GHM MCO 2026)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {data.coverageNote}
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            data/input/GHM
          </span>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {data.documents.map((doc) => {
            const selected = innerTab === "manuals" && manualVol === doc.volume;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setInnerTab("manuals");
                  setManualVol(doc.volume as 1 | 2 | 3);
                  setViewer(null);
                }}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  selected
                    ? "border-teal-500 bg-teal-50/60 dark:border-teal-500/80 dark:bg-teal-950/35"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Volume {doc.volume}
                  </span>
                  <span className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                    {doc.pageCount.toLocaleString("fr-FR")} p.
                  </span>
                </div>
                <p className="mt-1 truncate text-[11px] text-slate-500 dark:text-slate-400">
                  {doc.shortTitle.replace(/^Vol\.\s*\d+\s*—\s*/, "")} · {doc.wordCount.toLocaleString("fr-FR")} mots
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-6 lg:divide-x dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Catégories (CMD)</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {data.stats.cmdCount}
          </p>
          <p className="text-[11px] text-slate-400">CMD 01 à 28 (hors 24)</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Racines GHM</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
            {data.stats.racineCount}
          </p>
          <p className="text-[11px] text-slate-400">
            M:{data.stats.racineTypes.M} · C:{data.stats.racineTypes.C} · K:{data.stats.racineTypes.K} · Z:{data.stats.racineTypes.Z}
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Listes D-* / A-*</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {data.stats.diagListCount} / {data.stats.acteListCount}
          </p>
          <p className="text-[11px] text-slate-400">Diagnostics &amp; actes</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Codes CIM-10 liés</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {data.stats.diagCodeCount.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">{data.stats.diagRowCount.toLocaleString("fr-FR")} liens</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Actes CCAM liés</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {data.stats.acteCodeCount.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">{data.stats.acteRowCount.toLocaleString("fr-FR")} liens</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">CMA MCO 2026</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {data.stats.cmaCount.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">
            N2:{data.stats.cmaLevels["2"]} · N3:{data.stats.cmaLevels["3"]} · N4:{data.stats.cmaLevels["4"]}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(
          [
            ["racines", `Racines GHM (${data.stats.racineCount})`, Layers],
            ["lists", "Diagnostics & Actes", ListChecks],
            ["cma", `CMA MCO (${data.stats.cmaCount.toLocaleString("fr-FR")})`, ShieldAlert],
            ["manuals", `Manuels Vol. 1–3 (${data.stats.totalPages.toLocaleString("fr-FR")} p.)`, BookOpen],
            ["guides", "Guides MCO", FileText],
            ["sources", `Sources & compagnons`, Database],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setInnerTab(key);
              setViewer(null);
            }}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              innerTab === key
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* Inline page viewer */}
      {(viewer || viewerLoading) && (
        <div className="overflow-hidden rounded-2xl border border-teal-200 bg-white dark:border-teal-800/70 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-teal-50/60 px-4 py-2.5 dark:border-slate-800 dark:bg-teal-950/30">
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setViewer(null)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 font-semibold text-teal-700 hover:bg-teal-100 dark:text-teal-300 dark:hover:bg-teal-900/50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Fermer
              </button>
              {viewer && (
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  GHM {viewer.year} · {viewer.shortTitle} — Page {viewer.page} / {viewer.pageCount}
                </span>
              )}
            </div>
            {viewer && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={viewer.page <= 1 || viewerLoading}
                  onClick={() => void openPage(viewer.docId, viewer.page - 1)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ChevronLeft className="h-3 w-3" />
                  Préc.
                </button>
                <button
                  type="button"
                  disabled={viewer.page >= viewer.pageCount || viewerLoading}
                  onClick={() => void openPage(viewer.docId, viewer.page + 1)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Suiv.
                  <ChevronRight className="h-3 w-3" />
                </button>
              </div>
            )}
          </div>
          {viewerLoading ? (
            <div className="flex items-center gap-2 p-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              Chargement de la page…
            </div>
          ) : viewer ? (
            <pre className="max-h-[460px] overflow-auto whitespace-pre-wrap p-4 font-mono text-[11px] leading-relaxed text-slate-800 dark:text-slate-200">
              {viewer.text || "(Page sans texte extractible)"}
            </pre>
          ) : null}
        </div>
      )}

      {/* TAB 1: RACINES GHM */}
      {innerTab === "racines" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={racineQuery}
                onChange={(e) => setRacineQuery(e.target.value)}
                placeholder="Rechercher une racine GHM (ex: 01C03, 05M09, craniotomie, AVC, séance)…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {racineQuery && (
                <button
                  type="button"
                  onClick={() => setRacineQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={cmdFilter}
              onChange={(e) => setCmdFilter(e.target.value)}
              className="max-w-[280px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Toutes les CMD ({data.cmds.length})</option>
              {data.cmds.map((c) => (
                <option key={c.code} value={c.code}>
                  CMD {c.code} — {c.label} ({c.racineCount})
                </option>
              ))}
            </select>
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Tous types (C / K / M / Z)</option>
              <option value="C">C — Chirurgie ({data.stats.racineTypes.C})</option>
              <option value="K">K — Interventionnel ({data.stats.racineTypes.K})</option>
              <option value="M">M — Médecine ({data.stats.racineTypes.M})</option>
              <option value="Z">Z — Indifférencié ({data.stats.racineTypes.Z})</option>
            </select>
          </div>

          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {filteredRacines.length} racine(s) affichée(s)
            {filteredRacines.length > 150 ? " (affichage des 150 premières — précisez le filtre)" : ""}
          </p>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-3.5 py-2.5">Racine</th>
                  <th className="px-3.5 py-2.5">CMD</th>
                  <th className="px-3.5 py-2.5">Type</th>
                  <th className="px-3.5 py-2.5">Libellé</th>
                  <th className="px-3.5 py-2.5 text-right whitespace-nowrap">Manuel Vol. 2</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRacines.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                      Aucune racine GHM ne correspond au filtre.
                    </td>
                  </tr>
                ) : (
                  filteredRacines.slice(0, 150).map((r) => (
                    <tr key={r.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-3.5 py-2 font-mono font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                        {r.code}
                      </td>
                      <td className="px-3.5 py-2 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        CMD {r.cmd}
                      </td>
                      <td className="px-3.5 py-2 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                            r.type === "C"
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300"
                              : r.type === "K"
                                ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                                : r.type === "M"
                                  ? "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                                  : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          {GHM_TYPE_LABELS[r.type]}
                        </span>
                      </td>
                      <td className="px-3.5 py-2 text-slate-800 dark:text-slate-200">
                        {r.label}
                      </td>
                      <td className="px-3.5 py-2 text-right whitespace-nowrap">
                        {r.vol2Page > 0 ? (
                          <button
                            type="button"
                            onClick={() => void openPage(vol2DocId, r.vol2Page)}
                            className="font-mono text-[11px] font-semibold text-teal-700 hover:underline dark:text-teal-400"
                          >
                            p.{r.vol2Page}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: DIAGNOSTICS & ACTES LISTS */}
      {innerTab === "lists" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setListKind("diags")}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  listKind === "diags"
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Diagnostics D-* ({data.stats.diagRowCount.toLocaleString("fr-FR")})
              </button>
              <button
                type="button"
                onClick={() => setListKind("actes")}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  listKind === "actes"
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                Actes CCAM A-* ({data.stats.acteRowCount.toLocaleString("fr-FR")})
              </button>
            </div>
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={listQuery}
                onChange={(e) => setListQuery(e.target.value)}
                placeholder={
                  listKind === "diags"
                    ? "Rechercher code CIM-10, liste D-*, libellé…"
                    : "Rechercher acte CCAM, liste A-*, libellé…"
                }
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {listQuery && (
                <button
                  type="button"
                  onClick={() => setListQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={listCmd}
              onChange={(e) => setListCmd(e.target.value)}
              className="max-w-[240px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Toutes les CMD ({data.cmds.length})</option>
              {data.cmds.map((c) => (
                <option key={c.code} value={c.code}>
                  CMD {c.code} — {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {listTotal.toLocaleString("fr-FR")} entrée(s)
              {listTotal > listItems.length ? ` · affichage des ${listItems.length} premières` : ""}
            </span>
            {listLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-3.5 py-2.5">CMD</th>
                  <th className="px-3.5 py-2.5">Liste</th>
                  <th className="px-3.5 py-2.5">Code</th>
                  <th className="px-3.5 py-2.5">Libellé du code</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {listItems.map((it, idx) => (
                  <tr key={`${it.cmd}-${it.list}-${it.code}-${idx}`} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2 font-mono text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {it.cmd}
                    </td>
                    <td className="px-3.5 py-2">
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {it.list}
                      </span>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{it.listLabel}</p>
                    </td>
                    <td className="px-3.5 py-2 font-mono font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                      {it.code}
                    </td>
                    <td className="px-3.5 py-2 text-slate-700 dark:text-slate-300">
                      {it.label}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: CMA MCO 2026 */}
      {innerTab === "cma" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={cmaQuery}
                onChange={(e) => setCmaQuery(e.target.value)}
                placeholder="Rechercher un code CMA MCO (ex: I50.9, J960, sepsis, dénutrition)…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {cmaQuery && (
                <button
                  type="button"
                  onClick={() => setCmaQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
              {(
                [
                  ["", `Tous (${data.stats.cmaCount})`],
                  ["2", `Niv. 2 (${data.stats.cmaLevels["2"]})`],
                  ["3", `Niv. 3 (${data.stats.cmaLevels["3"]})`],
                  ["4", `Niv. 4 (${data.stats.cmaLevels["4"]})`],
                ] as const
              ).map(([lvl, label]) => (
                <button
                  key={lvl || "all"}
                  type="button"
                  onClick={() => setCmaLevel(lvl)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                    cmaLevel === lvl
                      ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                      : "text-slate-600 dark:text-slate-300"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {cmaTotal.toLocaleString("fr-FR")} code(s) CMA
              {cmaTotal > cmaItems.length ? ` · affichage des ${cmaItems.length} premiers` : ""}
            </span>
            {cmaLoading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />}
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-3.5 py-2.5">Code</th>
                  <th className="px-3.5 py-2.5">Niveau</th>
                  <th className="px-3.5 py-2.5">Libellé CIM-10 (liste_CMA2026)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {cmaItems.map((c) => (
                  <tr key={c.code} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-3.5 py-2 font-mono font-bold text-teal-700 dark:text-teal-300 whitespace-nowrap">
                      {c.code}
                    </td>
                    <td className="px-3.5 py-2 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                          c.level === 4
                            ? "bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300"
                            : c.level === 3
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300"
                              : "bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300"
                        }`}
                      >
                        Niveau {c.level}
                      </span>
                    </td>
                    <td className="px-3.5 py-2 text-slate-800 dark:text-slate-200">{c.label}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MANUALS (TOC + FULL-TEXT SEARCH) */}
      {innerTab === "manuals" && (
        <div className="space-y-4">
          {/* Full-text search bar */}
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[240px] flex-1">
                <FileSearch className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={manualQuery}
                  onChange={(e) => setManualQuery(e.target.value)}
                  placeholder="Recherche plein texte dans les 3 volumes GHM 2026 (ex: V2026, sévérité, 05C04, séance)…"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                {manualQuery && (
                  <button
                    type="button"
                    onClick={() => setManualQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              <select
                value={manualVolFilter}
                onChange={(e) => setManualVolFilter(e.target.value as "all" | "1" | "2" | "3")}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <option value="all">Tous volumes (1–3)</option>
                <option value="1">Volume 1 (Présentation)</option>
                <option value="2">Volume 2 (CMD &amp; GHM)</option>
                <option value="3">Volume 3 (Arbre)</option>
              </select>
            </div>

            {searching && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
                Recherche dans les {data.stats.totalPages.toLocaleString("fr-FR")} pages…
              </div>
            )}

            {manualQuery.trim().length >= 2 && !searching && (
              searchHits.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Aucun résultat pour « {manualQuery.trim()} ».
                </p>
              ) : (
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                  {searchHits.map((h, i) => (
                    <button
                      key={`${h.docId}-${h.page}-${i}`}
                      type="button"
                      onClick={() => void openPage(h.docId, h.page)}
                      className="block w-full px-3.5 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {h.shortTitle}
                        </span>
                        <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                          p.{h.page} · {h.occurrences} occ.
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                        {h.snippet}
                      </p>
                    </button>
                  ))}
                </div>
              )
            )}
          </div>

          {/* Volume TOC */}
          {activeManualDoc && (
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Sommaire — {activeManualDoc.shortTitle} ({activeManualDoc.sections.length} entrées)
                </h3>
                <div className="flex gap-1">
                  {([1, 2, 3] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setManualVol(v)}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                        manualVol === v
                          ? "bg-teal-600 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      Vol. {v}
                    </button>
                  ))}
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeManualDoc.sections.map((s, idx) => (
                  <button
                    key={`${s.kind}-${s.code}-${s.page}-${idx}`}
                    type="button"
                    onClick={() => void openPage(activeManualDoc.id, s.page)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                          s.kind === "cmd"
                            ? "bg-teal-100 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300"
                            : s.kind === "annexe"
                              ? "bg-sky-100 text-sky-800 dark:bg-sky-950/70 dark:text-sky-300"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {s.kind === "cmd" ? "CMD" : s.kind === "annexe" ? "Annexe" : "Chap."}
                      </span>
                      <span className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                        {s.title}
                      </span>
                    </div>
                    <span className="shrink-0 font-mono text-[11px] tabular-nums text-teal-700 dark:text-teal-400">
                      p.{s.page}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SOURCES */}
      {innerTab === "sources" && (
        <div className="space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-4 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Manuels PDF &amp; compagnons ouverts (data/input/GHM)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5">Vol.</th>
                    <th className="px-4 py-2.5">Fichier archivé</th>
                    <th className="px-4 py-2.5 text-right">Pages</th>
                    <th className="px-4 py-2.5 text-right">Mots</th>
                    <th className="px-4 py-2.5">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.documents.map((d) => (
                    <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        Vol. {d.volume}
                      </td>
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">{d.shortTitle}</p>
                        <p className="font-mono text-[11px] text-slate-500">{d.sourceFile}</p>
                        <p className="text-[10px] text-slate-400">
                          origine : {d.originalName} · latest/{d.latestStem}.*
                        </p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {d.pageCount.toLocaleString("fr-FR")}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                        {d.wordCount.toLocaleString("fr-FR")}
                      </td>
                      <td className="px-4 py-2.5">
                        <span className="inline-flex rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                          TXT &amp; JSON OK
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="border-b border-slate-200 p-4 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Tables CSV structurées (Volume 2 &amp; CMA MCO 2026)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                  <tr>
                    <th className="px-4 py-2.5">Table</th>
                    <th className="px-4 py-2.5">Source &amp; compagnon JSON</th>
                    <th className="px-4 py-2.5 text-right">Lignes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {data.csvSources.map((s) => (
                    <tr key={s.file} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-2.5 font-semibold text-slate-900 dark:text-slate-100">{s.label}</td>
                      <td className="px-4 py-2.5">
                        <p className="font-mono text-[11px] text-slate-500">{s.file}</p>
                        <p className="font-mono text-[10px] text-teal-700 dark:text-teal-400">→ {s.companion}</p>
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                        {s.rows.toLocaleString("fr-FR")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
      {innerTab === "guides" && <GuidesMethodoView champ="MCO" embedded />}
    </div>
  );
}
