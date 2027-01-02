"use client";

import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  GitCompare,
  History,
  Info,
  Layers,
  Loader2,
  Percent,
  Search,
  Truck,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  countTransitionChanges,
  formatCoefPct,
  formatSignedPct,
  type FinancementCompareRow,
  type FinancementDiffKind,
  type FinancementGmtAddedRemoved,
  type FinancementGmtModified,
  type FinancementHistoryOverview,
  type FinancementSortKey,
  type FinancementTransitionOverview,
  type FinancementViewSector,
} from "@/lib/financementHistory";

type SectionTab = "notes" | "gmt" | "params" | "sources";

const FIELD_LABELS: Record<string, string> = {
  dzf: "DZF (j)",
  fzf: "FZF (j)",
  tzb: "TZB (€)",
  szb: "SZB (€/j)",
  tzf1: "TZF1 (€)",
  tzf2: "TZF2 (€)",
  tzf3: "TZF3 (€)",
  szh: "SZH (€/j)",
};

const PAGE_SIZE = 40;

function formatEur(val: number | null | undefined): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return "—";
  return `${val.toLocaleString("fr-FR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

function deltaTone(val: number | null | undefined): string {
  if (val === null || val === undefined || val === 0) {
    return "text-slate-500 dark:text-slate-400";
  }
  return val > 0
    ? "text-emerald-700 dark:text-emerald-300"
    : "text-rose-700 dark:text-rose-300";
}

function formatSegurShort(label: string): string {
  const l = label.toLowerCase();
  if (l.includes("au a de")) return "EPS (L.162-22 a)";
  if (l.includes("b et c")) return "EBNL ex-DAF (b, c)";
  if (l.includes("but lucratif")) return "Privé lucratif EBL (d, e)";
  if (l.includes("but non lucratif")) return "EBNL ex-OQN (d)";
  return label;
}

export function FinancementHistoryView() {
  const [overview, setOverview] = useState<FinancementHistoryOverview | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(true);
  const [overviewError, setOverviewError] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string>("");
  const [sector, setSector] = useState<FinancementViewSector>("daf");
  const [section, setSection] = useState<SectionTab>("notes");

  // Filtres grille GMT
  const [kind, setKind] = useState<FinancementDiffKind>("modified");
  const [query, setQuery] = useState("");
  const [cmFilter, setCmFilter] = useState("");
  const [modeFilter, setModeFilter] = useState<"all" | "hc" | "htp">("all");
  const [onlyTarif, setOnlyTarif] = useState(true);
  const [sort, setSort] = useState<FinancementSortKey>("absDelta");
  const [offset, setOffset] = useState(0);

  // Données paginées GMT
  const [loadingRows, setLoadingRows] = useState(false);
  const [rowsError, setRowsError] = useState<string | null>(null);
  const [totalRows, setTotalRows] = useState(0);
  const [modRows, setModRows] = useState<FinancementGmtModified[]>([]);
  const [addRemRows, setAddRemRows] = useState<FinancementGmtAddedRemoved[]>([]);
  const [compRows, setCompRows] = useState<FinancementCompareRow[]>([]);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [corrQuery, setCorrQuery] = useState("");

  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/financement-history")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<FinancementHistoryOverview>;
      })
      .then((data) => {
        if (!active) return;
        setOverview(data);
        // Sélectionne par défaut la transition la plus récente
        setSelectedId(data.transitions[0]?.id ?? "");
      })
      .catch(() => {
        if (!active) return;
        setOverviewError("Impossible de charger l'historique du financement.");
      })
      .finally(() => {
        if (active) setLoadingOverview(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeTransition: FinancementTransitionOverview | undefined = useMemo(
    () =>
      overview?.transitions.find((t) => t.id === selectedId) ??
      overview?.transitions[0],
    [overview, selectedId],
  );

  const availableCms = useMemo(() => {
    if (!activeTransition) return [];
    const list =
      sector === "oqn"
        ? activeTransition.sectors.oqn.cmSummary
        : activeTransition.sectors.daf.cmSummary;
    return list.map((x) => x.cm);
  }, [activeTransition, sector]);

  const fetchGmtDiff = useCallback(async () => {
    if (!activeTransition || section !== "gmt") return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoadingRows(true);
    setRowsError(null);
    const sp = new URLSearchParams();
    sp.set("transition", activeTransition.id);
    sp.set("sector", sector);
    sp.set("kind", sector === "compare" ? "modified" : kind);
    if (query.trim()) sp.set("q", query.trim());
    if (cmFilter) sp.set("cm", cmFilter);
    if (modeFilter !== "all") sp.set("mode", modeFilter);
    if (onlyTarif) sp.set("onlyTarif", "1");
    sp.set("sort", sort);
    sp.set("offset", String(offset));
    sp.set("limit", String(PAGE_SIZE));

    try {
      const res = await fetch(`/api/financement-history?${sp.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      setTotalRows(data.total || 0);
      if (sector === "compare") {
        setCompRows(data.rows || []);
        setModRows([]);
        setAddRemRows([]);
      } else if (kind === "added" || kind === "removed") {
        setAddRemRows(data.rows || []);
        setModRows([]);
        setCompRows([]);
      } else {
        setModRows(data.rows || []);
        setAddRemRows([]);
        setCompRows([]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setRowsError("Erreur lors du chargement des écarts GMT.");
    } finally {
      if (!controller.signal.aborted) setLoadingRows(false);
    }
  }, [activeTransition, section, sector, kind, query, cmFilter, modeFilter, onlyTarif, sort, offset]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchGmtDiff();
    }, 140);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [fetchGmtDiff]);

  const handleSelectTransition = (id: string) => {
    setSelectedId(id);
    setOffset(0);
    setCmFilter("");
    setQuery("");
    setExpandedKey(null);
    setCorrQuery("");
    setKind("modified");
  };

  const handleSelectSector = (next: FinancementViewSector) => {
    setSector(next);
    setOffset(0);
    setExpandedKey(null);
    if (next === "compare") setKind("modified");
  };

  if (loadingOverview) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-xs text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600 dark:text-teal-400" />
        Chargement de l&apos;historique de financement…
      </div>
    );
  }

  if (overviewError || !overview || !activeTransition) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-xs text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
        {overviewError || "Aucune donnée d'historique financement disponible."}
      </div>
    );
  }

  const sDaf = activeTransition.sectors.daf.summary;
  const sOqn = activeTransition.sectors.oqn.summary;
  const activeSummary = sector === "oqn" ? sOqn : sDaf;
  const isCompare = sector === "compare";
  const hasGmtDiff =
    sDaf.added + sDaf.removed + sDaf.tarifChanged > 0 ||
    sOqn.added + sOqn.removed + sOqn.tarifChanged > 0;

  const filteredHighlights = activeTransition.highlights.filter(
    (h) => isCompare || h.sectors.includes(sector),
  );

  const filteredCorrections = activeTransition.oqnCorrections.filter((c) => {
    const q = corrQuery.trim().toLowerCase();
    if (!q) return true;
    return c.gn.includes(q) || c.label.toLowerCase().includes(q);
  });

  const transportList =
    sector === "oqn" ? activeTransition.transport.oqn : activeTransition.transport.daf;
  const coefGeoChanged = activeTransition.coefs.geo.filter((x) => x.status !== "unchanged").length;
  const coefRepriseChanged = activeTransition.coefs.reprise.filter((x) => x.status !== "unchanged").length;
  const coefSegurChanged = activeTransition.coefs.segur.filter((x) => x.status !== "unchanged").length;
  const ptsChanged = activeTransition.pts.filter((x) => x.status !== "unchanged").length;

  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const currentPage = Math.floor(offset / PAGE_SIZE) + 1;

  return (
    <div className="space-y-4">
      {/* Bandeau sélecteur de transition & secteur */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Historique des modalités de financement SMR
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Comparatif des annexes tarifaires (2023–2026) et des notices ATIH par secteur (ex-DAF &amp; ex-OQN).
            </p>
          </div>

          {/* Sélecteur secteur */}
          <div
            role="tablist"
            aria-label="Secteur de financement"
            className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800"
          >
            {(
              [
                ["daf", "ex-DAF"],
                ["oqn", "ex-OQN"],
                ["compare", "DAF vs OQN"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={sector === key}
                onClick={() => handleSelectSector(key)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  sector === key
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {key === "compare" && <GitCompare className="h-3.5 w-3.5" />}
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sélecteur transitions */}
        <div className="mt-4 flex flex-wrap gap-2">
          {overview.transitions.map((t) => {
            const isActive = t.id === activeTransition.id;
            const changes = countTransitionChanges(t, sector);
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTransition(t.id)}
                className={`flex flex-col items-start rounded-xl border px-3.5 py-2 text-left transition ${
                  isActive
                    ? "border-teal-500 bg-teal-50/70 ring-1 ring-teal-300 dark:border-teal-600 dark:bg-teal-950/40 dark:ring-teal-800"
                    : "border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700 dark:hover:bg-slate-800/70"
                }`}
              >
                <span className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                  {t.fromYear}
                  <ArrowRight className="h-3 w-3 text-slate-400" />
                  {t.toYear}
                  <span
                    className={`ml-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                      changes > 0
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                        : "bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {changes > 0 ? `${changes.toLocaleString("fr-FR")} évol.` : "0 tarif"}
                  </span>
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.badge}
                </span>
              </button>
            );
          })}
        </div>

        {/* Sources actives */}
        <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-600 dark:text-slate-300">Sources :</span>
          {activeTransition.sources.map((s) => (
            <span key={s}>{s}</span>
          ))}
        </div>
      </div>

      {/* Bandeau KPI (6 cellules hairline) */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:grid-cols-3 sm:divide-x lg:grid-cols-6 lg:divide-y-0 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            GMT ajoutés
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
            +{activeSummary.added}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {activeSummary.currCount.toLocaleString("fr-FR")} lignes en {activeTransition.toYear}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            GMT supprimés
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
            {activeSummary.removed}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {activeSummary.prevCount.toLocaleString("fr-FR")} lignes en {activeTransition.fromYear}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Tarifs modifiés
          </p>
          <p className="mt-1 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activeSummary.tarifChanged.toLocaleString("fr-FR")}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {activeSummary.labelChanged.toLocaleString("fr-FR")} libellé(s) révisé(s)
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isCompare ? "Médiane TZB (DAF / OQN)" : "Δ médian TZB (HC)"}
          </p>
          <p
            className={`mt-1 font-mono text-lg font-bold tabular-nums ${
              isCompare
                ? "text-slate-900 dark:text-slate-100"
                : deltaTone(activeSummary.tzbStats?.median)
            }`}
          >
            {isCompare
              ? `${sDaf.tzbStats ? formatSignedPct(sDaf.tzbStats.median, 2) : "—"}`
              : formatSignedPct(activeSummary.tzbStats?.median)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isCompare
              ? `OQN : ${formatSignedPct(sOqn.tzbStats?.median, 2)}`
              : activeSummary.tzbStats
                ? `${formatSignedPct(activeSummary.tzbStats.min)} → ${formatSignedPct(activeSummary.tzbStats.max)}`
                : "Aucune variation"}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {isCompare ? "Médiane TZF1 (DAF / OQN)" : "Δ médian TZF1"}
          </p>
          <p
            className={`mt-1 font-mono text-lg font-bold tabular-nums ${
              isCompare
                ? "text-slate-900 dark:text-slate-100"
                : deltaTone(activeSummary.tzf1Stats?.median)
            }`}
          >
            {isCompare
              ? `${sDaf.tzf1Stats ? formatSignedPct(sDaf.tzf1Stats.median, 2) : "—"}`
              : formatSignedPct(activeSummary.tzf1Stats?.median)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            {isCompare
              ? `OQN : ${formatSignedPct(sOqn.tzf1Stats?.median, 2)}`
              : activeSummary.tzf1Stats
                ? `Moy. ${formatSignedPct(activeSummary.tzf1Stats.avg)}`
                : "Aucune variation"}
          </p>
        </div>
        <div className="p-3.5">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Transport / PTS / SÉGUR
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {transportList.filter((x) => x.status !== "unchanged").length} /{" "}
            {ptsChanged} / {coefSegurChanged}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Paramètres modifiés
          </p>
        </div>
      </div>

      {/* Sous-onglets internes */}
      <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            ["notes", `Évolutions réglementaires (${filteredHighlights.length})`, Info],
            [
              "gmt",
              isCompare
                ? "Comparatif GMT DAF / OQN"
                : `Grille GMT / GME (${(activeSummary.tarifChanged + activeSummary.added + activeSummary.removed).toLocaleString("fr-FR")})`,
              Layers,
            ],
            [
              "params",
              `Transport, Coefs & PTS (${transportList.filter((x) => x.status !== "unchanged").length + coefGeoChanged + coefRepriseChanged + coefSegurChanged + ptsChanged})`,
              Truck,
            ],
            ["sources", `Sources & compagnons (${overview.documents.length})`, FileText],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => {
              setSection(key);
              setExpandedKey(null);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              section === key
                ? "bg-teal-600 text-white shadow-xs dark:bg-teal-600"
                : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* SECTION 1 : Évolutions réglementaires */}
      {section === "notes" && (
        <div className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            {filteredHighlights.map((h) => (
              <div
                key={h.title}
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-teal-300 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-teal-800"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-md bg-teal-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                    {h.category}
                  </span>
                  <div className="flex gap-1">
                    {h.sectors.map((sec) => (
                      <span
                        key={sec}
                        className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {sec === "daf" ? "ex-DAF" : "ex-OQN"}
                      </span>
                    ))}
                  </div>
                </div>
                <h3 className="mt-2 text-sm font-bold text-slate-900 dark:text-slate-100">
                  {h.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {h.detail}
                </p>
              </div>
            ))}
          </div>

          {/* 8 GN Cancérologie ONC (2026) */}
          {activeTransition.oncEligibleGns.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Supplément Cancérologie (ONC) — 17 € / jour (UM 62C / 56C)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    8 groupes nosologiques éligibles (Notice ATIH-35-2-2026, Annexe 2.3.2)
                  </p>
                </div>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                      <th className="py-2 pr-3 font-semibold">GN</th>
                      <th className="py-2 font-semibold">Libellé officiel</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {activeTransition.oncEligibleGns.map((g) => (
                      <tr
                        key={g.gn}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="py-2 pr-3 font-mono font-semibold text-teal-700 dark:text-teal-300">
                          {g.gn}
                        </td>
                        <td className="py-2 text-slate-700 dark:text-slate-200">
                          {g.label}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Annexe 6 : Corrections ex-OQN 2025 par GN */}
          {activeTransition.oqnCorrections.length > 0 && (sector === "oqn" || sector === "compare") && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Corrections tarifaires ex-OQN en HC par GN (Annexe 6 — ATIH-162-5-2025)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Taux appliqué en sus de l&apos;évolution générique (+0,48 %) — {activeTransition.oqnCorrections.length} GN extraits de la notice.
                  </p>
                </div>
                <div className="relative">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={corrQuery}
                    onChange={(e) => setCorrQuery(e.target.value)}
                    placeholder="Filtrer GN ou libellé…"
                    className="w-56 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-7 pl-8 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                  />
                  {corrQuery && (
                    <button
                      type="button"
                      onClick={() => setCorrQuery("")}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      aria-label="Effacer le filtre"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 max-h-80 overflow-y-auto rounded-xl border border-slate-100 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2 font-semibold">GN</th>
                      <th className="px-3 py-2 font-semibold">Libellé</th>
                      <th className="px-3 py-2 text-right font-semibold">Correction</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {filteredCorrections.map((c) => (
                      <tr
                        key={c.gn}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-3 py-1.5 font-mono font-semibold text-teal-700 dark:text-teal-300">
                          {c.gn}
                        </td>
                        <td className="px-3 py-1.5 text-slate-700 dark:text-slate-200">
                          {c.label}
                        </td>
                        <td className="px-3 py-1.5 text-right font-mono font-semibold text-emerald-700 dark:text-emerald-300">
                          +{c.correctionPct.toFixed(1).replace(".", ",")} %
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Synthèse par CM */}
          {activeTransition.sectors[sector === "oqn" ? "oqn" : "daf"].cmSummary.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Évolution tarifaire moyenne par catégorie majeure (CM) —{" "}
                {isCompare ? "ex-DAF vs ex-OQN" : sector === "oqn" ? "ex-OQN" : "ex-DAF"}
              </h3>
              <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                {activeTransition.sectors[sector === "oqn" ? "oqn" : "daf"].cmSummary.map(
                  (cmRow) => {
                    const oqnCm = isCompare
                      ? activeTransition.sectors.oqn.cmSummary.find(
                          (x) => x.cm === cmRow.cm,
                        )
                      : undefined;
                    return (
                      <button
                        key={cmRow.cm}
                        type="button"
                        onClick={() => {
                          setCmFilter(cmRow.cm);
                          setSection("gmt");
                          setOffset(0);
                        }}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-left transition hover:border-teal-400 hover:bg-teal-50/40 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-teal-700 dark:hover:bg-slate-800/80"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                            CM {cmRow.cm}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400">
                            {cmRow.count} GMT
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-2 font-mono text-xs font-semibold tabular-nums">
                          <span className={deltaTone(cmRow.avgPct)}>
                            {isCompare ? "DAF " : ""}
                            {formatSignedPct(cmRow.avgPct)}
                          </span>
                          {oqnCm && (
                            <span className={deltaTone(oqnCm.avgPct)}>
                              OQN {formatSignedPct(oqnCm.avgPct)}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  },
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SECTION 2 : Grille GMT / GME */}
      {section === "gmt" && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {!hasGmtDiff ? (
            <div className="p-10 text-center">
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                Reconduction intégrale des tarifs GMT / GME
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Aucun ajout, aucune suppression ni aucune modification tarifaire détectée entre{" "}
                {activeTransition.fromYear} et {activeTransition.toYear} sur les secteurs ex-DAF et ex-OQN.
                Consultez l&apos;onglet « Évolutions réglementaires » pour les mesures hors grille.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-3.5 dark:border-slate-800">
                {!isCompare ? (
                  <div className="flex flex-wrap gap-1">
                    {(
                      [
                        ["modified", `Modifiés (${activeSummary.tarifChanged.toLocaleString("fr-FR")})`],
                        ["added", `Ajoutés (${activeSummary.added})`],
                        ["removed", `Supprimés (${activeSummary.removed})`],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          setKind(k);
                          setOffset(0);
                          setExpandedKey(null);
                        }}
                        className={`rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          kind === k
                            ? "bg-teal-50 text-teal-800 ring-1 ring-teal-300 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800"
                            : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                ) : (
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Écarts comparés ex-DAF vs ex-OQN ({totalRows.toLocaleString("fr-FR")} GMT)
                  </span>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setOffset(0);
                      }}
                      placeholder="GMT, GME, GN, libellé…"
                      className="w-48 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-7 pl-8 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                    />
                    {query && (
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          setOffset(0);
                        }}
                        className="absolute top-1/2 right-2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                        aria-label="Effacer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <select
                    value={cmFilter}
                    onChange={(e) => {
                      setCmFilter(e.target.value);
                      setOffset(0);
                    }}
                    aria-label="Filtrer par catégorie majeure"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="">Toutes CM</option>
                    {availableCms.map((cm) => (
                      <option key={cm} value={cm}>
                        CM {cm}
                      </option>
                    ))}
                  </select>

                  <select
                    value={modeFilter}
                    onChange={(e) => {
                      setModeFilter(e.target.value as "all" | "hc" | "htp");
                      setOffset(0);
                    }}
                    aria-label="Filtrer par mode d'hospitalisation"
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="all">HC + HTP</option>
                    <option value="hc">HC uniquement</option>
                    <option value="htp">HTP uniquement</option>
                  </select>

                  {(isCompare || kind === "modified") && (
                    <select
                      value={sort}
                      onChange={(e) => {
                        setSort(e.target.value as FinancementSortKey);
                        setOffset(0);
                      }}
                      aria-label="Trier les résultats"
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      <option value="absDelta">Tri : |Δ %| décroissant</option>
                      <option value="deltaDesc">Tri : plus fortes hausses</option>
                      <option value="deltaAsc">Tri : plus fortes baisses</option>
                      <option value="gmt">Tri : code GMT</option>
                    </select>
                  )}

                  {!isCompare && kind === "modified" && (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={onlyTarif}
                        onChange={(e) => {
                          setOnlyTarif(e.target.checked);
                          setOffset(0);
                        }}
                        className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                      />
                      Tarifs modifiés seuls
                    </label>
                  )}
                </div>
              </div>

              {rowsError && (
                <div className="p-4 text-xs text-rose-600 dark:text-rose-400">
                  {rowsError}
                </div>
              )}

              <div className="overflow-x-auto">
                {loadingRows ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
                    Chargement des écarts…
                  </div>
                ) : isCompare ? (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">GMT / GME</th>
                        <th className="px-3 py-2.5 font-semibold">Mode</th>
                        <th className="px-3 py-2.5 font-semibold">Libellé</th>
                        <th className="px-3 py-2.5 text-right font-semibold">ex-DAF Δ %</th>
                        <th className="px-3 py-2.5 text-right font-semibold">ex-OQN Δ %</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">Écart OQN − DAF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {compRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                          >
                            Aucun GMT ne correspond aux filtres sélectionnés.
                          </td>
                        </tr>
                      ) : (
                        compRows.map((r) => (
                          <tr
                            key={`${r.gmt}-${r.gme}`}
                            className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          >
                            <td className="px-3.5 py-2 font-mono whitespace-nowrap">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {r.gmt}
                              </span>
                              <span className="ml-1.5 text-teal-700 dark:text-teal-300">
                                {r.gme}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {r.mode}
                              </span>
                            </td>
                            <td
                              className="max-w-xs truncate px-3 py-2 text-slate-700 dark:text-slate-200"
                              title={r.label}
                            >
                              {r.label}
                            </td>
                            <td className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${deltaTone(r.dafDeltaPct)}`}>
                              {formatSignedPct(r.dafDeltaPct)}
                            </td>
                            <td className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${deltaTone(r.oqnDeltaPct)}`}>
                              {formatSignedPct(r.oqnDeltaPct)}
                            </td>
                            <td className={`px-3.5 py-2 text-right font-mono font-bold tabular-nums ${deltaTone(r.gapOqnMinusDafPct)}`}>
                              {formatSignedPct(r.gapOqnMinusDafPct)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : kind === "added" || kind === "removed" ? (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                      <tr>
                        <th className="px-3.5 py-2.5 font-semibold">GMT / GME</th>
                        <th className="px-3 py-2.5 font-semibold">Mode</th>
                        <th className="px-3 py-2.5 font-semibold">Libellé</th>
                        <th className="px-3 py-2.5 text-right font-semibold">TZB</th>
                        <th className="px-3 py-2.5 text-right font-semibold">TZF1</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">SZH</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {addRemRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                          >
                            Aucun GMT {kind === "added" ? "ajouté" : "supprimé"} pour ces filtres.
                          </td>
                        </tr>
                      ) : (
                        addRemRows.map((r) => (
                          <tr
                            key={`${r.gmt}-${r.gme}`}
                            className="transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                          >
                            <td className="px-3.5 py-2 font-mono whitespace-nowrap">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {r.gmt}
                              </span>
                              <span className="ml-1.5 text-teal-700 dark:text-teal-300">
                                {r.gme}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                {r.mode}
                              </span>
                            </td>
                            <td className="max-w-md px-3 py-2 text-slate-700 dark:text-slate-200">
                              {r.label}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {formatEur(r.tzb)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {formatEur(r.tzf1)}
                            </td>
                            <td className="px-3.5 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                              {formatEur(r.szh)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50/70 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                      <tr>
                        <th className="w-8 px-2 py-2.5" />
                        <th className="px-3 py-2.5 font-semibold">GMT / GME</th>
                        <th className="px-3 py-2.5 font-semibold">Mode</th>
                        <th className="px-3 py-2.5 font-semibold">Libellé</th>
                        <th className="px-3 py-2.5 text-right font-semibold">TZF1 ({activeTransition.fromYear} → {activeTransition.toYear})</th>
                        <th className="px-3 py-2.5 text-right font-semibold">Δ TZB</th>
                        <th className="px-3.5 py-2.5 text-right font-semibold">Δ TZF1</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                      {modRows.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                          >
                            Aucun GMT modifié ne correspond aux filtres.
                          </td>
                        </tr>
                      ) : (
                        modRows.flatMap((r) => {
                          const key = `${r.gmt}|${r.gme}`;
                          const isOpen = expandedKey === key;
                          const tzf1 = r.changes.tzf1;
                          const rowEls = [
                            <tr
                              key={key}
                              onClick={() => setExpandedKey(isOpen ? null : key)}
                              className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                            >
                              <td className="px-2 py-2 text-center text-slate-400">
                                <ChevronDown
                                  className={`mx-auto h-3.5 w-3.5 transition-transform ${
                                    isOpen ? "rotate-180 text-teal-600 dark:text-teal-400" : ""
                                  }`}
                                />
                              </td>
                              <td className="px-3 py-2 font-mono whitespace-nowrap">
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {r.gmt}
                                </span>
                                <span className="ml-1.5 text-teal-700 dark:text-teal-300">
                                  {r.gme}
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                  {r.mode}
                                </span>
                              </td>
                              <td
                                className="max-w-xs truncate px-3 py-2 text-slate-700 dark:text-slate-200"
                                title={r.label}
                              >
                                {r.label}
                              </td>
                              <td className="px-3 py-2 text-right font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                                {tzf1 ? (
                                  <>
                                    <span className="text-slate-400 line-through">
                                      {formatEur(tzf1.old)}
                                    </span>{" "}
                                    <ArrowRight className="inline h-3 w-3 text-slate-400" />{" "}
                                    <strong className="text-slate-900 dark:text-slate-100">
                                      {formatEur(tzf1.new)}
                                    </strong>
                                  </>
                                ) : (
                                  "—"
                                )}
                              </td>
                              <td className={`px-3 py-2 text-right font-mono font-semibold tabular-nums ${deltaTone(r.tzbDeltaPct)}`}>
                                {formatSignedPct(r.tzbDeltaPct)}
                              </td>
                              <td className={`px-3.5 py-2 text-right font-mono font-bold tabular-nums ${deltaTone(r.tzf1DeltaPct)}`}>
                                {formatSignedPct(r.tzf1DeltaPct)}
                              </td>
                            </tr>,
                          ];
                          if (isOpen) {
                            rowEls.push(
                              <tr
                                key={`${key}-detail`}
                                className="bg-slate-50/80 dark:bg-slate-800/40"
                              >
                                <td colSpan={7} className="px-6 py-3">
                                  <div className="space-y-2">
                                    {r.labelChanged && r.oldLabel && (
                                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                                        <strong className="text-slate-800 dark:text-slate-100">
                                          Libellé {activeTransition.fromYear} :
                                        </strong>{" "}
                                        <span className="line-through opacity-75">
                                          {r.oldLabel}
                                        </span>
                                      </p>
                                    )}
                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                      {Object.entries(r.changes).map(([field, diff]) => (
                                        <div
                                          key={field}
                                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 dark:border-slate-700 dark:bg-slate-900"
                                        >
                                          <p className="text-[10px] font-semibold uppercase text-slate-500 dark:text-slate-400">
                                            {FIELD_LABELS[field] || field}
                                          </p>
                                          <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-200">
                                            <span className="text-slate-400 line-through">
                                              {field === "dzf" || field === "fzf"
                                                ? diff.old ?? "—"
                                                : formatEur(diff.old)}
                                            </span>{" "}
                                            →{" "}
                                            <strong>
                                              {field === "dzf" || field === "fzf"
                                                ? diff.new ?? "—"
                                                : formatEur(diff.new)}
                                            </strong>
                                          </p>
                                          {diff.deltaPct !== null && (
                                            <p
                                              className={`mt-0.5 font-mono text-[10px] font-semibold tabular-nums ${deltaTone(diff.deltaPct)}`}
                                            >
                                              {formatSignedPct(diff.deltaPct)}
                                            </p>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                </td>
                              </tr>,
                            );
                          }
                          return rowEls;
                        })
                      )}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Pagination */}
              {totalRows > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    Affichage {offset + 1}–{Math.min(offset + PAGE_SIZE, totalRows)} sur{" "}
                    <strong className="text-slate-800 dark:text-slate-200">
                      {totalRows.toLocaleString("fr-FR")}
                    </strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={offset === 0}
                      onClick={() => {
                        setOffset(Math.max(0, offset - PAGE_SIZE));
                        setExpandedKey(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      Préc.
                    </button>
                    <span className="px-2 font-mono text-[11px]">
                      {currentPage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={offset + PAGE_SIZE >= totalRows}
                      onClick={() => {
                        setOffset(offset + PAGE_SIZE);
                        setExpandedKey(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Suiv.
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* SECTION 3 : Transport, Coefficients & PTS */}
      {section === "params" && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Suppléments transport */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Suppléments transport ({sector === "oqn" ? "ex-OQN" : "ex-DAF"})
              </h3>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <tr>
                    <th className="py-2 pr-2 font-semibold">Forfait</th>
                    <th className="py-2 text-right font-semibold">{activeTransition.fromYear}</th>
                    <th className="py-2 text-right font-semibold">{activeTransition.toYear}</th>
                    <th className="py-2 pl-2 text-right font-semibold">Δ %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {transportList.map((tr) => (
                    <tr
                      key={`${tr.group}-${tr.label}`}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <td className="py-1.5 pr-2 text-slate-700 dark:text-slate-200">
                        <span className="mr-1.5 font-mono text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          {tr.group}
                        </span>
                        {tr.label}
                      </td>
                      <td className="py-1.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {formatEur(tr.old)}
                      </td>
                      <td className="py-1.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                        {formatEur(tr.new)}
                      </td>
                      <td className={`py-1.5 pl-2 text-right font-mono font-semibold tabular-nums ${deltaTone(tr.deltaPct)}`}>
                        {tr.status === "unchanged" ? "0 %" : formatSignedPct(tr.deltaPct)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Coefficients SÉGUR & Reprise */}
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center gap-2">
                <Percent className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Coefficients SÉGUR (revalorisation salariale)
                </h3>
              </div>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                    <tr>
                      <th className="py-2 pr-2 font-semibold">Statut</th>
                      <th className="py-2 text-right font-semibold">{activeTransition.fromYear}</th>
                      <th className="py-2 text-right font-semibold">{activeTransition.toYear}</th>
                      <th className="py-2 pl-2 text-right font-semibold">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {activeTransition.coefs.segur.map((c) => (
                      <tr
                        key={c.label}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        <td className="py-1.5 pr-2 text-slate-700 dark:text-slate-200">
                          {formatSegurShort(c.label)}
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {formatCoefPct(c.old)}
                        </td>
                        <td className="py-1.5 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                          {formatCoefPct(c.new)}
                        </td>
                        <td className="py-1.5 pl-2 text-right">
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              c.status === "unchanged"
                                ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                                : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
                            }`}
                          >
                            {c.status === "unchanged" ? "Reconduit" : "Modifié"}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {activeTransition.coefs.reprise.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Coefficients de reprise (Annexe IV)
                </h3>
                <div className="mt-2 divide-y divide-slate-100 text-xs dark:divide-slate-800/70">
                  {activeTransition.coefs.reprise.map((c) => (
                    <div
                      key={c.label}
                      className="flex items-center justify-between gap-3 py-1.5"
                    >
                      <span className="text-slate-700 dark:text-slate-200">
                        {formatSegurShort(c.label)}
                      </span>
                      <span className="font-mono tabular-nums whitespace-nowrap text-slate-600 dark:text-slate-300">
                        {c.status === "removed" ? (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Supprimé ({formatCoefPct(c.old)})
                          </span>
                        ) : (
                          formatCoefPct(c.new)
                        )}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* PTS */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Forfaits Plateaux Techniques Spécialisés (PTS)
            </h3>
            {activeTransition.pts.length === 0 ? (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                L&apos;onglet PTS n&apos;apparaît dans les annexes tarifaires officielles qu&apos;à partir de 2025.
              </p>
            ) : (
              <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800/70">
                {activeTransition.pts.map((p) => (
                  <div
                    key={p.name}
                    className="flex items-center justify-between gap-3 py-1.5"
                  >
                    <span className="text-slate-700 dark:text-slate-200">
                      {p.name}
                    </span>
                    <span className="flex items-center gap-2 font-mono tabular-nums whitespace-nowrap">
                      <strong className="text-slate-900 dark:text-slate-100">
                        {formatEur(p.new)}
                      </strong>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          p.status === "added"
                            ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : p.status === "unchanged"
                              ? "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
                              : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        }`}
                      >
                        {p.status === "added"
                          ? "Ajouté"
                          : p.status === "unchanged"
                            ? "Reconduit"
                            : formatSignedPct(p.deltaPct)}
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Coefficients géographiques */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Coefficients géographiques ({activeTransition.coefs.geo.length} zones)
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {coefGeoChanged === 0
                ? "Toutes les zones géographiques sont reconduites à l'identique."
                : `${coefGeoChanged} zone(s) modifiée(s).`}
            </p>
            <div className="mt-3 grid grid-cols-2 gap-1.5 text-xs sm:grid-cols-3">
              {activeTransition.coefs.geo.map((g) => (
                <div
                  key={g.label}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/60 px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <span className="truncate text-slate-700 dark:text-slate-200" title={g.label}>
                    {g.label}
                  </span>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                    {formatCoefPct(g.new)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SECTION 4 : Sources & compagnons ouverts */}
      {section === "sources" && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Documents sources &amp; versions compagnon ouvertes ({overview.directory})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Chaque PDF est accompagné d&apos;un fichier <code className="font-mono">.txt</code> UTF-8 et d&apos;un <code className="font-mono">.json</code> de métadonnées ; chaque classeur <code className="font-mono">.xlsx</code> dispose de son compagnon <code className="font-mono">.json</code>. Les dernières versions actives sont copiées dans <code className="font-mono">latest/</code>.
            </p>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] uppercase text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <tr>
                  <th className="py-2 pr-3 font-semibold">Année</th>
                  <th className="py-2 pr-3 font-semibold">Document</th>
                  <th className="py-2 pr-3 font-semibold">Référence</th>
                  <th className="py-2 pr-3 text-right font-semibold">Pages</th>
                  <th className="py-2 text-right font-semibold">Extraction texte</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {overview.documents.map((doc) => (
                  <tr
                    key={doc.source}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-2 pr-3 font-mono font-bold text-slate-900 dark:text-slate-100">
                      {doc.year}
                    </td>
                    <td className="py-2 pr-3">
                      <p className="font-medium text-slate-800 dark:text-slate-100">
                        {doc.title}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                        {doc.source}
                      </p>
                    </td>
                    <td className="py-2 pr-3 text-slate-600 dark:text-slate-300">
                      {doc.reference}
                    </td>
                    <td className="py-2 pr-3 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                      {doc.estimatedPages}
                    </td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {doc.textExtractionStatus === "ok" ? (
                        <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          OK ({doc.extractedWords.toLocaleString("fr-FR")} mots)
                        </span>
                      ) : (
                        <span
                          title="Polices intégrées sans table ToUnicode exploitable par Ghostscript"
                          className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                        >
                          Police non extractible
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
