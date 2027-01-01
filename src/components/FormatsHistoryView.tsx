"use client";

import {
  ChevronDown,
  ChevronRight,
  Database,
  FileSpreadsheet,
  GitCompare,
  Info,
  Loader2,
  Search,
  Table2,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  filterFormatSheetDiffs,
  FORMAT_CHAMP_LABELS,
  FORMAT_CHAMP_ORDER,
  FORMAT_FAMILY_LABELS,
  type FormatChamp,
  type FormatDiffStatus,
  type FormatFamily,
  type FormatSearchHit,
  type FormatSheetDetail,
  type FormatSheetDiff,
  type FormatsHistoryData,
} from "@/lib/formatsHistory";

type InnerTab = "diffs" | "search" | "viewer" | "sources";

function StatusBadge({ status }: { status: FormatDiffStatus }) {
  if (status === "added") {
    return (
      <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
        Ajouté
      </span>
    );
  }
  if (status === "removed") {
    return (
      <span className="inline-flex items-center rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
        Retiré
      </span>
    );
  }
  if (status === "modified") {
    return (
      <span className="inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
        Modifié
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-400">
      Inchangé
    </span>
  );
}

function SheetDiffRow({
  sheet,
  expanded,
  onToggle,
}: {
  sheet: FormatSheetDiff;
  expanded: boolean;
  onToggle: () => void;
}) {
  const title =
    sheet.nameBefore && sheet.nameAfter && sheet.nameBefore !== sheet.nameAfter
      ? `${sheet.nameBefore} → ${sheet.nameAfter}`
      : sheet.nameAfter || sheet.nameBefore;

  const totalFieldChanges = sheet.fieldsAdded + sheet.fieldsModified + sheet.fieldsRemoved;

  return (
    <div className="border-b border-slate-100 last:border-b-0 dark:border-slate-800">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
      >
        <div className="flex min-w-0 items-start gap-2.5">
          {expanded ? (
            <ChevronDown className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          ) : (
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={sheet.status} />
              {(sheet.formatBefore || sheet.formatAfter) && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {sheet.formatBefore && sheet.formatAfter && sheet.formatBefore !== sheet.formatAfter
                    ? `${sheet.formatBefore} → ${sheet.formatAfter}`
                    : sheet.formatAfter || sheet.formatBefore}
                </span>
              )}
              {sheet.status === "modified" &&
                sheet.fieldsAdded === 0 &&
                sheet.fieldsRemoved === 0 &&
                sheet.fieldDiffs.length > 0 &&
                sheet.fieldDiffs.every((d) => d.posOnly) && (
                  <span className="rounded bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700 dark:bg-sky-950/60 dark:text-sky-300">
                    Décalage de positions uniquement
                  </span>
                )}
            </div>
            <p className="mt-1 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
              {title}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
          {sheet.fieldsAdded > 0 && (
            <span className="text-emerald-700 dark:text-emerald-400">+{sheet.fieldsAdded}</span>
          )}
          {sheet.fieldsModified > 0 && (
            <span className="text-amber-700 dark:text-amber-400">~{sheet.fieldsModified}</span>
          )}
          {sheet.fieldsRemoved > 0 && (
            <span className="text-rose-700 dark:text-rose-400">−{sheet.fieldsRemoved}</span>
          )}
          {totalFieldChanges === 0 && (
            <span className="text-slate-400">0 champ</span>
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
          {sheet.fieldDiffs.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Aucun écart de champ détecté sur cette feuille entre 2026 et 2027.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                  <tr>
                    <th className="px-3 py-2 w-20">Statut</th>
                    <th className="px-3 py-2">Champ / rubrique</th>
                    <th className="px-3 py-2 w-40 whitespace-nowrap">Position</th>
                    <th className="px-3 py-2">Détails des modifications</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {sheet.fieldDiffs.map((fd, idx) => (
                    <tr
                      key={`${fd.status}-${fd.label}-${idx}`}
                      className={
                        fd.status === "added"
                          ? "bg-emerald-50/40 dark:bg-emerald-950/25"
                          : fd.status === "removed"
                            ? "bg-rose-50/40 dark:bg-rose-950/25"
                            : "hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                      }
                    >
                      <td className="px-3 py-2 align-top">
                        <span
                          className={`font-mono text-[10px] font-bold uppercase ${
                            fd.status === "added"
                              ? "text-emerald-700 dark:text-emerald-400"
                              : fd.status === "removed"
                                ? "text-rose-700 dark:text-rose-400"
                                : "text-amber-700 dark:text-amber-400"
                          }`}
                        >
                          {fd.status === "added" ? "+ Ajout" : fd.status === "removed" ? "− Retrait" : "~ Modif."}
                        </span>
                      </td>
                      <td className="px-3 py-2 align-top font-medium text-slate-900 dark:text-slate-100">
                        {fd.label}
                        {fd.notes && fd.status !== "modified" && (
                          <p className="mt-0.5 text-[11px] font-normal text-slate-500 dark:text-slate-400">
                            {fd.notes.slice(0, 140)}
                          </p>
                        )}
                      </td>
                      <td className="px-3 py-2 align-top whitespace-nowrap font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                        {fd.posBefore && fd.posAfter && fd.posBefore !== fd.posAfter
                          ? `${fd.posBefore} → ${fd.posAfter}`
                          : fd.posAfter || fd.posBefore || "—"}
                      </td>
                      <td className="px-3 py-2 align-top text-[11px] text-slate-700 dark:text-slate-300">
                        {fd.status === "modified" ? (
                          <div className="space-y-1">
                            {fd.changes.map((c, ci) => (
                              <div key={`${c.attr}-${ci}`} className="flex flex-wrap items-baseline gap-1.5">
                                <span className="font-semibold text-slate-600 dark:text-slate-400">
                                  {c.label} :
                                </span>
                                <span className="rounded bg-rose-50 px-1 py-0.5 font-mono text-[10px] text-rose-700 line-through dark:bg-rose-950/60 dark:text-rose-300">
                                  {c.before ? c.before.slice(0, 80) : "∅"}
                                </span>
                                <span className="text-slate-400">→</span>
                                <span className="rounded bg-emerald-50 px-1 py-0.5 font-mono text-[10px] text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                  {c.after ? c.after.slice(0, 80) : "∅"}
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <span className="text-slate-500 dark:text-slate-400">
                            {[
                              fd.sizeAfter || fd.sizeBefore ? `taille ${fd.sizeAfter || fd.sizeBefore}` : "",
                              fd.dataType ? `type ${fd.dataType}` : "",
                              fd.mandatory ? `oblig. ${fd.mandatory}` : "",
                              fd.modalities ? fd.modalities.slice(0, 90) : "",
                            ]
                              .filter(Boolean)
                              .join(" · ") || "—"}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function FormatsHistoryView() {
  const [data, setData] = useState<FormatsHistoryData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [champ, setChamp] = useState<FormatChamp>("mco");
  const [innerTab, setInnerTab] = useState<InnerTab>("diffs");
  const [statusFilter, setStatusFilter] = useState<"changed" | FormatDiffStatus | "all">("changed");
  const [hidePosOnly, setHidePosOnly] = useState(false);
  const [diffQuery, setDiffQuery] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // Field search state
  const [searchQ, setSearchQ] = useState("");
  const [searchChamp, setSearchChamp] = useState<"all" | FormatChamp>("all");
  const [searchFamily, setSearchFamily] = useState<"all" | FormatFamily>("all");
  const [searchYear, setSearchYear] = useState<"all" | "2026" | "2027">("all");
  const [searchHits, setSearchHits] = useState<FormatSearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  // Viewer state
  const [viewerDocId, setViewerDocId] = useState<string>("smr-standard-2027");
  const [viewerSheetKey, setViewerSheetKey] = useState<string>("");
  const [viewerSheet, setViewerSheet] = useState<FormatSheetDetail | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/formats-history")
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<FormatsHistoryData>;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        // Default viewer sheet to RHS non groupé on SMR 2027
        const smrDoc = json.documents.find((d) => d.id === "smr-standard-2027");
        const rhsSh = smrDoc?.sheets.find((s) => s.name.toLowerCase().includes("rhs non group"));
        if (smrDoc && rhsSh) {
          setViewerDocId(smrDoc.id);
          setViewerSheetKey(rhsSh.key);
        }
      })
      .catch(() => {
        if (active) setError("Impossible de charger le référentiel des formats PMSI.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Debounced cross-workbook field search
  useEffect(() => {
    if (innerTab !== "search") return;
    const trimmed = searchQ.trim();
    if (trimmed.length < 2) {
      setSearchHits([]);
      setSearching(false);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const sp = new URLSearchParams({
          search: trimmed,
          champ: searchChamp,
          family: searchFamily,
          year: searchYear,
          limit: "100",
        });
        const res = await fetch(`/api/formats-history?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = await res.json();
        setSearchHits(json.hits || []);
      } catch (err) {
        if (err instanceof DOMException && err.name === "AbortError") return;
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [innerTab, searchQ, searchChamp, searchFamily, searchYear]);

  // Load selected sheet spec in Viewer tab
  useEffect(() => {
    if (innerTab !== "viewer" || !viewerDocId || !viewerSheetKey) return;
    const controller = new AbortController();
    setViewerLoading(true);
    fetch(
      `/api/formats-history?doc=${encodeURIComponent(viewerDocId)}&sheet=${encodeURIComponent(viewerSheetKey)}`,
      { signal: controller.signal },
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.sheet) setViewerSheet(json.sheet as FormatSheetDetail);
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) setViewerLoading(false);
      });
    return () => controller.abort();
  }, [innerTab, viewerDocId, viewerSheetKey]);

  const activeComparison = data?.comparisons[champ];
  const filteredDiffs = useMemo(() => {
    if (!activeComparison) return [];
    return filterFormatSheetDiffs(activeComparison.sheets, {
      status: statusFilter,
      query: diffQuery,
      hidePosOnly,
    });
  }, [activeComparison, statusFilter, diffQuery, hidePosOnly]);

  const viewerDoc = useMemo(
    () => data?.documents.find((d) => d.id === viewerDocId) ?? null,
    [data, viewerDocId],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
        Chargement des formats PMSI…
      </div>
    );
  }

  if (error || !data || !activeComparison) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
        {error || "Données de formats indisponibles."}
      </div>
    );
  }

  const totalChangedSheets =
    activeComparison.sheetsAdded + activeComparison.sheetsModified + activeComparison.sheetsRemoved;

  return (
    <div className="space-y-4">
      {/* Header & Champ selector */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <FileSpreadsheet className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Formats ATIH PMSI &amp; évolutions 2026 → 2027
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              16 classeurs archivés (recueil standard 2026 &amp; 2027, formats anonymes DRUIDES 2026 et Visual e-PMSI 2026) avec compagnons ouverts <code className="font-mono">.json</code> / <code className="font-mono">.txt</code>.
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            data/input/Formats
          </span>
        </div>

        {/* Champ selector cards */}
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {FORMAT_CHAMP_ORDER.map((c) => {
            const cmp = data.comparisons[c];
            if (!cmp) return null;
            const changed = cmp.sheetsAdded + cmp.sheetsModified + cmp.sheetsRemoved;
            const isSelected = c === champ;
            return (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setChamp(c);
                  setExpandedKey(null);
                }}
                className={`rounded-xl border px-3.5 py-2.5 text-left transition ${
                  isSelected
                    ? "border-teal-500 bg-teal-50/60 dark:border-teal-500/80 dark:bg-teal-950/35"
                    : "border-slate-200 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {FORMAT_CHAMP_LABELS[c]}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      changed > 0
                        ? "bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300"
                        : "bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {changed} feuille{changed > 1 ? "s" : ""}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {cmp.formatShifts.length > 0
                    ? `Format ${cmp.formatShifts.join(", ")}`
                    : `+${cmp.fieldsAdded} ~${cmp.fieldsModified} −${cmp.fieldsRemoved} champ(s)`}
                </p>
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-start gap-2 rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2 text-[11px] text-sky-900 dark:border-sky-900/50 dark:bg-sky-950/30 dark:text-sky-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
          <span>{data.coverageNote}</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-3 sm:divide-y-0 lg:grid-cols-6 lg:divide-x dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Feuilles ajoutées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
            +{activeComparison.sheetsAdded}
          </p>
          <p className="text-[11px] text-slate-400">{FORMAT_CHAMP_LABELS[champ]} 2027</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Feuilles modifiées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {activeComparison.sheetsModified}
          </p>
          <p className="text-[11px] text-slate-400">vs {activeComparison.sheetsUnchanged} inchangée(s)</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Feuilles retirées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-rose-600 dark:text-rose-400">
            {activeComparison.sheetsRemoved}
          </p>
          <p className="text-[11px] text-slate-400">Non reconduites</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Champs + / ~ / −</p>
          <p className="mt-0.5 font-mono text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
            <span className="text-emerald-600 dark:text-emerald-400">+{activeComparison.fieldsAdded}</span>{" "}
            <span className="text-amber-600 dark:text-amber-400">~{activeComparison.fieldsModified}</span>{" "}
            <span className="text-rose-600 dark:text-rose-400">−{activeComparison.fieldsRemoved}</span>
          </p>
          <p className="text-[11px] text-slate-400">2026 → 2027</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Nb de feuilles</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {activeComparison.fromSheetCount} → {activeComparison.toSheetCount}
          </p>
          <p className="text-[11px] text-slate-400">Recueil standard</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Classeurs archivés</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {data.documents.length}
          </p>
          <p className="text-[11px] text-slate-400">JSON &amp; TXT OK</p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(
          [
            ["diffs", `Évolutions 2026→2027 (${totalChangedSheets})`, GitCompare],
            ["search", "Recherche de champs", Search],
            ["viewer", "Consulter un format", Table2],
            ["sources", `Sources & compagnons (${data.documents.length})`, Database],
          ] as const
        ).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setInnerTab(key)}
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

      {/* TAB 1: DIFFS */}
      {innerTab === "diffs" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["changed", `Modifiées / + / − (${totalChangedSheets})`],
                  ["modified", `Modifiées (${activeComparison.sheetsModified})`],
                  ["added", `Ajoutées (${activeComparison.sheetsAdded})`],
                  ["removed", `Retirées (${activeComparison.sheetsRemoved})`],
                  ["all", `Toutes (${activeComparison.sheets.length})`],
                ] as const
              ).map(([st, lbl]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
                    statusFilter === st
                      ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={hidePosOnly}
                  onChange={(e) => setHidePosOnly(e.target.checked)}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Masquer décalages seuls
              </label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={diffQuery}
                  onChange={(e) => setDiffQuery(e.target.value)}
                  placeholder="Filtrer feuilles, champs…"
                  className="rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-7 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                {diffQuery && (
                  <button
                    type="button"
                    onClick={() => setDiffQuery("")}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {filteredDiffs.length === 0 ? (
            <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucune feuille ne correspond aux filtres sélectionnés.
            </p>
          ) : (
            <div>
              {filteredDiffs.map((sh) => {
                const k = `${champ}:${sh.key}:${sh.status}`;
                return (
                  <SheetDiffRow
                    key={k}
                    sheet={sh}
                    expanded={expandedKey === k}
                    onToggle={() => setExpandedKey((prev) => (prev === k ? null : k))}
                  />
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: FIELD SEARCH */}
      {innerTab === "search" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Rechercher un champ (ex: Handibloc, nZA, AVQ, FINESS, radiothérapie, adresse mail)…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {searchQ && (
                <button
                  type="button"
                  onClick={() => setSearchQ("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <select
              value={searchChamp}
              onChange={(e) => setSearchChamp(e.target.value as "all" | FormatChamp)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous champs</option>
              {FORMAT_CHAMP_ORDER.map((c) => (
                <option key={c} value={c}>
                  {FORMAT_CHAMP_LABELS[c]}
                </option>
              ))}
            </select>
            <select
              value={searchFamily}
              onChange={(e) => setSearchFamily(e.target.value as "all" | FormatFamily)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Toutes familles</option>
              <option value="standard">Recueil standard</option>
              <option value="anonymes">Anonymes (DRUIDES)</option>
              <option value="visual">Visual (e-PMSI)</option>
            </select>
            <select
              value={searchYear}
              onChange={(e) => setSearchYear(e.target.value as "all" | "2026" | "2027")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">2026 &amp; 2027</option>
              <option value="2027">2027</option>
              <option value="2026">2026</option>
            </select>
          </div>

          {searching ? (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              Recherche dans les 16 classeurs…
            </div>
          ) : searchQ.trim().length < 2 ? (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
              Saisissez au moins 2 caractères pour rechercher parmi tous les champs, modalités et notes des 16 classeurs compagnon.
            </p>
          ) : searchHits.length === 0 ? (
            <p className="py-4 text-xs text-slate-500 dark:text-slate-400">
              Aucun champ trouvé pour « {searchQ.trim()} ».
            </p>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                {searchHits.length} résultat(s){searchHits.length === 100 ? " (limité à 100)" : ""}
              </p>
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                    <tr>
                      <th className="px-3 py-2">Source</th>
                      <th className="px-3 py-2">Feuille</th>
                      <th className="px-3 py-2">Champ</th>
                      <th className="px-3 py-2 text-right">Pos.</th>
                      <th className="px-3 py-2 text-right">Long.</th>
                      <th className="px-3 py-2">Modalités / Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {searchHits.map((h, i) => (
                      <tr
                        key={`${h.docId}-${h.sheetKey}-${h.start}-${i}`}
                        className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50"
                      >
                        <td className="px-3 py-2 align-top whitespace-nowrap">
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                            {h.year} · {h.champLabel}
                          </span>
                          <p className="mt-0.5 text-[10px] text-slate-500">{FORMAT_FAMILY_LABELS[h.family]}</p>
                        </td>
                        <td className="px-3 py-2 align-top">
                          <button
                            type="button"
                            onClick={() => {
                              setViewerDocId(h.docId);
                              setViewerSheetKey(h.sheetKey);
                              setInnerTab("viewer");
                            }}
                            className="text-left font-medium text-teal-700 hover:underline dark:text-teal-400"
                          >
                            {h.sheetName}
                          </button>
                        </td>
                        <td className="px-3 py-2 align-top font-semibold text-slate-900 dark:text-slate-100">
                          {h.label}
                        </td>
                        <td className="px-3 py-2 align-top text-right font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                          {h.start ? `${h.start}–${h.end || h.start}` : "—"}
                        </td>
                        <td className="px-3 py-2 align-top text-right font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-400">
                          {h.size || "—"}
                        </td>
                        <td className="px-3 py-2 align-top text-[11px] text-slate-600 dark:text-slate-400">
                          {(h.modalities || h.notes || "—").slice(0, 120)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: FORMAT SPEC VIEWER */}
      {innerTab === "viewer" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Choisir un classeur de formats"
              value={viewerDocId}
              onChange={(e) => {
                const nextId = e.target.value;
                setViewerDocId(nextId);
                const nextDoc = data.documents.find((d) => d.id === nextId);
                const firstDataSheet =
                  nextDoc?.sheets.find((s) => s.fieldCount > 0) ?? nextDoc?.sheets[0];
                setViewerSheetKey(firstDataSheet?.key ?? "");
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {data.documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.year} · {d.champLabel} · {FORMAT_FAMILY_LABELS[d.family]} ({d.sheetCount} f.)
                </option>
              ))}
            </select>

            <select
              aria-label="Choisir une feuille"
              value={viewerSheetKey}
              onChange={(e) => setViewerSheetKey(e.target.value)}
              className="min-w-[220px] flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {(viewerDoc?.sheets ?? []).map((s) => (
                <option key={s.key} value={s.key}>
                  {s.name} ({s.fieldCount > 0 ? `${s.fieldCount} champs` : "texte"})
                </option>
              ))}
            </select>
          </div>

          {viewerLoading ? (
            <div className="flex items-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-600" />
              Chargement de la spécification…
            </div>
          ) : viewerSheet ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {viewerSheet.name}
                </span>
                {viewerSheet.formatCode && (
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    Format {viewerSheet.formatCode}
                  </span>
                )}
                {viewerSheet.recordLength && <span>· {viewerSheet.recordLength} car.</span>}
                {viewerSheet.applicability && <span>· {viewerSheet.applicability}</span>}
                {viewerSheet.sector && <span>· {viewerSheet.sector}</span>}
              </div>

              {viewerSheet.fields.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2">Libellé</th>
                        <th className="px-3 py-2 text-right">Début</th>
                        <th className="px-3 py-2 text-right">Fin</th>
                        <th className="px-3 py-2 text-right">Taille</th>
                        <th className="px-3 py-2">Type</th>
                        <th className="px-3 py-2">Oblig.</th>
                        <th className="px-3 py-2">Modalités / Notes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {viewerSheet.fields.map((f, i) => (
                        <tr
                          key={`${f.start}-${f.label}-${i}`}
                          className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                        >
                          <td className="px-3 py-1.5 font-medium text-slate-900 dark:text-slate-100">
                            {f.label}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">
                            {f.start || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">
                            {f.end || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">
                            {f.size || "—"}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">
                            {f.dataType || "—"}
                          </td>
                          <td className="px-3 py-1.5 font-mono text-slate-600 dark:text-slate-400">
                            {f.mandatory || "—"}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">
                            {[f.modalities, f.notes].filter(Boolean).join(" — ") || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
                  {viewerSheet.rawLines.map((l, i) => (
                    <p key={i}>{l}</p>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      {/* TAB 4: SOURCES */}
      {innerTab === "sources" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Classeurs sources &amp; versions compagnon ouvertes (data/input/Formats)
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Chaque fichier <code className="font-mono">.xlsx</code> est accompagné d&apos;un <code className="font-mono">.json</code> structuré et d&apos;un <code className="font-mono">.txt</code> UTF-8 délimité par point-virgule. Les dernières versions actives sont regroupées dans <code className="font-mono">latest/</code>.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Année</th>
                  <th className="px-4 py-2.5">Famille</th>
                  <th className="px-4 py-2.5">Champ</th>
                  <th className="px-4 py-2.5">Fichier archivé</th>
                  <th className="px-4 py-2.5 text-right">Feuilles</th>
                  <th className="px-4 py-2.5 text-right">Champs</th>
                  <th className="px-4 py-2.5">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.documents.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {d.year}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                      {FORMAT_FAMILY_LABELS[d.family]}
                    </td>
                    <td className="px-4 py-2.5 font-semibold text-slate-800 dark:text-slate-200">
                      {d.champLabel}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-mono text-[11px] text-slate-800 dark:text-slate-200">
                        {d.sourceFile}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        origine : {d.originalName}
                        {d.latestStem ? ` · latest/${d.latestStem}.*` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {d.sheetCount}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {d.fieldCount.toLocaleString("fr-FR")}
                    </td>
                    <td className="px-4 py-2.5">
                      <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
                        JSON &amp; TXT OK
                      </span>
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
