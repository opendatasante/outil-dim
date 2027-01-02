"use client";

import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  FileText,
  GitCompare,
  ListTree,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import {
  filterGuideDiffs,
  filterGuideSections,
  type GuideChamp,
  type GuideDiffStatus,
  type GuideSearchHit,
  type GuidesMethodoOverview,
} from "@/lib/guidesMethodo";

type InnerTab = "diffs" | "toc" | "search" | "sources";

interface PageViewerState {
  docId: string;
  champ: GuideChamp;
  year: string;
  shortTitle: string;
  pageCount: number;
  page: number;
  text: string;
}

const STATUS_STYLES: Record<GuideDiffStatus, { label: string; badge: string }> = {
  added: {
    label: "Ajouté",
    badge: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300",
  },
  modified: {
    label: "Modifié",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300",
  },
  removed: {
    label: "Retiré",
    badge: "bg-rose-100 text-rose-800 dark:bg-rose-950/70 dark:text-rose-300",
  },
};

const CHAMP_TITLES: Record<GuideChamp, string> = {
  SMR: "Guides méthodologiques SMR (2025–2027)",
  MCO: "Guides méthodologiques MCO (2026–2027)",
  HAD: "Guide méthodologique HAD (2027)",
};

const CHAMP_SUBTITLES: Record<GuideChamp, string> = {
  SMR: "Versions provisoires et définitives (Annexe III JO) avec extraction texte UTF-8, sommaires et comparatifs par section.",
  MCO: "Versions provisoires (déc. 2025, 2027) et définitive BO (17/04/2026) avec extraction texte UTF-8, sommaires et comparatifs.",
  HAD: "Version provisoire V2 du guide méthodologique HAD 2027 avec compagnon texte/JSON, sommaire et recherche plein texte.",
};

function HighlightedSnippet({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  if (q.length < 2) return <>{text}</>;
  const norm = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const idx = norm(text).indexOf(norm(q));
  if (idx < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="rounded bg-teal-200/80 px-0.5 font-semibold text-teal-950 dark:bg-teal-800/80 dark:text-teal-100">
        {text.slice(idx, idx + q.length)}
      </mark>
      {text.slice(idx + q.length)}
    </>
  );
}

export function GuidesMethodoView({
  champ,
  embedded = false,
}: {
  champ: GuideChamp;
  embedded?: boolean;
}) {
  const [data, setData] = useState<GuidesMethodoOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [innerTab, setInnerTab] = useState<InnerTab>(champ === "HAD" ? "toc" : "diffs");
  const [selectedTransitionId, setSelectedTransitionId] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<GuideDiffStatus | "all">("all");
  const [diffQuery, setDiffQuery] = useState("");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);

  // TOC
  const [tocDocId, setTocDocId] = useState<string>("");
  const [tocQuery, setTocQuery] = useState("");

  // Full-text search
  const [searchQ, setSearchQ] = useState("");
  const [searchDocId, setSearchDocId] = useState("all");
  const [searching, setSearching] = useState(false);
  const [searchHits, setSearchHits] = useState<GuideSearchHit[]>([]);

  // Inline page reader
  const [viewer, setViewer] = useState<PageViewerState | null>(null);
  const [viewerLoading, setViewerLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetch(`/api/guides-methodo?champ=${champ}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<GuidesMethodoOverview>;
      })
      .then((json) => {
        if (!active) return;
        setData(json);
        const firstTr = json.transitions[0]?.id ?? "";
        setSelectedTransitionId(firstTr);
        const latestDoc = json.documents[json.documents.length - 1]?.id ?? "";
        setTocDocId(latestDoc);
        if (json.transitions.length === 0) setInnerTab("toc");
      })
      .catch(() => {
        if (active) setError(`Impossible de charger les guides méthodologiques ${champ}.`);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [champ]);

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
          champ,
          search: trimmed,
          docId: searchDocId,
          limit: "40",
        });
        const res = await fetch(`/api/guides-methodo?${sp.toString()}`, { signal: controller.signal });
        if (!res.ok) return;
        const json = (await res.json()) as { hits?: GuideSearchHit[] };
        setSearchHits(json.hits ?? []);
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
  }, [champ, innerTab, searchQ, searchDocId]);

  const openPage = async (docId: string, page: number) => {
    setViewerLoading(true);
    try {
      const sp = new URLSearchParams({ doc: docId, page: String(page) });
      const res = await fetch(`/api/guides-methodo?${sp.toString()}`);
      if (!res.ok) return;
      const json = (await res.json()) as PageViewerState;
      setViewer(json);
    } finally {
      setViewerLoading(false);
    }
  };

  const activeTransition = useMemo(
    () =>
      data?.transitions.find((t) => t.id === selectedTransitionId) ??
      data?.transitions[0] ??
      null,
    [data, selectedTransitionId],
  );

  const filteredDiffs = useMemo(() => {
    if (!activeTransition) return [];
    return filterGuideDiffs(activeTransition.diffs, {
      status: statusFilter,
      query: diffQuery,
    });
  }, [activeTransition, statusFilter, diffQuery]);

  const activeTocDoc = useMemo(
    () => data?.documents.find((d) => d.id === tocDocId) ?? data?.documents[data.documents.length - 1] ?? null,
    [data, tocDocId],
  );

  const filteredSections = useMemo(() => {
    if (!activeTocDoc) return [];
    return filterGuideSections(activeTocDoc.sections, tocQuery);
  }, [activeTocDoc, tocQuery]);

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500 shadow-sm dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <Loader2 className="h-4 w-4 animate-spin text-teal-600 dark:text-teal-400" />
        Chargement des guides méthodologiques {champ}…
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
        {error ?? "Guides méthodologiques indisponibles."}
      </div>
    );
  }

  if (data.documents.length === 0) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
        <p className="font-semibold">{CHAMP_TITLES[champ]}</p>
        <p className="mt-1 text-xs opacity-90">
          Aucun fichier compagnon {champ} n&apos;est actuellement présent dans{" "}
          <code className="font-mono">data/input/Guides-Methodologiques/{champ}</code>. Déposez le
          PDF source pour régénérer son sommaire et son lecteur page par page.
        </p>
      </div>
    );
  }

  const totalPagesChamp = data.documents.reduce((s, d) => s + d.pageCount, 0);
  const totalWordsChamp = data.documents.reduce((s, d) => s + d.wordCount, 0);

  return (
    <div className="space-y-4">
      {/* Header + document cards */}
      <div
        className={`${
          embedded
            ? "rounded-xl border border-slate-200 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/60"
            : "rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100">
              <FileText className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {CHAMP_TITLES[champ]}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {CHAMP_SUBTITLES[champ]}
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            data/input/Guides-Methodologiques/{champ}
          </span>
        </div>

        <div className={`mt-4 grid gap-2 sm:grid-cols-2 ${data.documents.length >= 3 ? "lg:grid-cols-3" : ""} ${data.documents.length >= 5 ? "xl:grid-cols-5" : ""}`}>
          {data.documents.map((doc) => {
            const selected = innerTab === "toc" && activeTocDoc?.id === doc.id;
            return (
              <button
                key={doc.id}
                type="button"
                onClick={() => {
                  setTocDocId(doc.id);
                  setInnerTab("toc");
                  setViewer(null);
                }}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  selected
                    ? "border-teal-500 bg-teal-50/70 dark:border-teal-500/80 dark:bg-teal-950/35"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-slate-800/40 dark:hover:border-slate-700"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    {doc.shortTitle}
                  </span>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                      doc.isOfficial
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {doc.isOfficial ? "Officiel" : "Prov."}
                  </span>
                </div>
                <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                  {doc.pageCount} p. · {doc.sectionCount} sect.
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200 bg-white sm:grid-cols-4 sm:divide-y-0 sm:divide-x dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Versions classées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {data.documents.length}
          </p>
          <p className="text-[11px] text-slate-400">
            {data.documents.filter((d) => d.isOfficial).length} officielle(s) · {data.documents.filter((d) => !d.isOfficial).length} prov.
          </p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Pages indexées</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-teal-700 dark:text-teal-400">
            {totalPagesChamp.toLocaleString("fr-FR")}
          </p>
          <p className="text-[11px] text-slate-400">Lecture page par page</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Volume texte</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-900 dark:text-slate-100">
            {Math.round(totalWordsChamp / 1000).toLocaleString("fr-FR")} k
          </p>
          <p className="text-[11px] text-slate-400">Mots UTF-8 (.txt/.json)</p>
        </div>
        <div className="px-4 py-3">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Comparatifs</p>
          <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
            {data.transitions.length}
          </p>
          <p className="text-[11px] text-slate-400">
            {activeTransition ? `${activeTransition.stats.totalChanges} sect. diff.` : "Version unique"}
          </p>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
        {(
          [
            ...(data.transitions.length > 0
              ? ([["diffs", `Comparatifs (${data.transitions.length})`, GitCompare]] as const)
              : []),
            ["toc", "Sommaire & lecture", ListTree] as const,
            ["search", "Recherche plein texte", Search] as const,
            ["sources", "Sources & compagnons", Database] as const,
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
                  {viewer.shortTitle} — Page {viewer.page} / {viewer.pageCount}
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
          <div className="max-h-[420px] overflow-y-auto p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-slate-700 dark:text-slate-300">
            {viewerLoading && !viewer ? "Chargement de la page…" : viewer?.text || "(Page vide)"}
          </div>
        </div>
      )}

      {/* DIFFS TAB */}
      {innerTab === "diffs" && activeTransition && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeTransition.id}
              onChange={(e) => {
                setSelectedTransitionId(e.target.value);
                setExpandedKey(null);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {data.transitions.map((tr) => (
                <option key={tr.id} value={tr.id}>
                  {tr.label} ({tr.stats.totalChanges} sect.)
                </option>
              ))}
            </select>

            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={diffQuery}
                onChange={(e) => setDiffQuery(e.target.value)}
                placeholder="Filtrer les sections ou extraits modifiés…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
              {diffQuery && (
                <button
                  type="button"
                  onClick={() => setDiffQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-1">
              {(
                [
                  ["all", `Tous (${activeTransition.stats.totalChanges})`],
                  ["added", `Ajoutés (${activeTransition.stats.added})`],
                  ["modified", `Modifiés (${activeTransition.stats.modified})`],
                  ["removed", `Retirés (${activeTransition.stats.removed})`],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    statusFilter === st
                      ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {activeTransition.stats.fromPages} p. → {activeTransition.stats.toPages} p. ·{" "}
            {filteredDiffs.length} section(s) affichée(s)
          </p>

          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {filteredDiffs.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucune section ne correspond aux filtres sélectionnés.
              </p>
            ) : (
              filteredDiffs.map((d, idx) => {
                const key = `${d.code}-${d.title}-${idx}`;
                const expanded = expandedKey === key;
                const stMeta = STATUS_STYLES[d.status];
                return (
                  <div key={key} className="bg-white dark:bg-slate-900">
                    <button
                      type="button"
                      onClick={() => setExpandedKey(expanded ? null : key)}
                      className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        {expanded ? (
                          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        ) : (
                          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        )}
                        <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${stMeta.badge}`}>
                          {stMeta.label}
                        </span>
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {d.title}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 font-mono text-[11px] tabular-nums">
                        {d.addedCount > 0 && (
                          <span className="text-emerald-700 dark:text-emerald-400">+{d.addedCount}</span>
                        )}
                        {d.removedCount > 0 && (
                          <span className="text-rose-700 dark:text-rose-400">−{d.removedCount}</span>
                        )}
                        <span className="text-slate-400">
                          {d.fromPage ? `p.${d.fromPage}` : "—"}
                          <ArrowRight className="mx-1 inline h-3 w-3" />
                          {d.toPage ? `p.${d.toPage}` : "—"}
                        </span>
                      </div>
                    </button>
                    {expanded && (
                      <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-800/40">
                        <div className="flex flex-wrap gap-2">
                          {d.fromPage && (
                            <button
                              type="button"
                              onClick={() => void openPage(activeTransition.fromDocId, d.fromPage!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                            >
                              <BookOpen className="h-3 w-3" />
                              Ouvrir source (p.{d.fromPage})
                            </button>
                          )}
                          {d.toPage && (
                            <button
                              type="button"
                              onClick={() => void openPage(activeTransition.toDocId, d.toPage!)}
                              className="inline-flex items-center gap-1 rounded-lg border border-teal-200 bg-teal-50 px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
                            >
                              <BookOpen className="h-3 w-3" />
                              Ouvrir cible (p.{d.toPage})
                            </button>
                          )}
                        </div>
                        {d.addedSamples.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              Extraits ajoutés / nouveaux :
                            </p>
                            {d.addedSamples.map((s, i) => (
                              <p
                                key={i}
                                className="rounded-lg border border-emerald-200/70 bg-emerald-50/70 px-3 py-1.5 text-[11px] leading-relaxed text-emerald-950 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100"
                              >
                                {s}
                              </p>
                            ))}
                          </div>
                        )}
                        {d.removedSamples.length > 0 && (
                          <div className="space-y-1">
                            <p className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                              Extraits retirés / remplacés :
                            </p>
                            {d.removedSamples.map((s, i) => (
                              <p
                                key={i}
                                className="rounded-lg border border-rose-200/70 bg-rose-50/70 px-3 py-1.5 text-[11px] leading-relaxed text-rose-950 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100"
                              >
                                {s}
                              </p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TOC TAB */}
      {innerTab === "toc" && activeTocDoc && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeTocDoc.id}
              onChange={(e) => {
                setTocDocId(e.target.value);
                setViewer(null);
              }}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              {data.documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortTitle} — {d.version} ({d.pageCount} p.)
                </option>
              ))}
            </select>
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={tocQuery}
                onChange={(e) => setTocQuery(e.target.value)}
                placeholder="Filtrer le sommaire…"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => void openPage(activeTocDoc.id, 1)}
              className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-xs font-semibold text-teal-800 hover:bg-teal-100 dark:border-teal-800 dark:bg-teal-950/60 dark:text-teal-300"
            >
              Lire page 1
            </button>
          </div>

          <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {filteredSections.length === 0 ? (
              <p className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucune entrée de sommaire trouvée.
              </p>
            ) : (
              filteredSections.map((s, idx) => (
                <button
                  key={`${s.code}-${s.page}-${idx}`}
                  type="button"
                  onClick={() => void openPage(activeTocDoc.id, s.page)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <div className={`flex min-w-0 items-center gap-2 ${s.level >= 2 ? "pl-4" : ""}`}>
                    <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {s.level === 1 ? "Chap." : "Sect."}
                    </span>
                    <span className="truncate text-xs font-medium text-slate-900 dark:text-slate-100">
                      {s.title}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400">
                    p.{s.page}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* SEARCH TAB */}
      {innerTab === "search" && (
        <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder={`Recherche plein texte dans les guides ${champ} (ex: CSAR, dépendance, chaînage, DP)…`}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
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
              value={searchDocId}
              onChange={(e) => setSearchDocId(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Toutes les versions ({data.documents.length})</option>
              {data.documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.shortTitle}
                </option>
              ))}
            </select>
          </div>

          {searching && (
            <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600" />
              Recherche en cours…
            </div>
          )}

          {!searching && searchQ.trim().length >= 2 && searchHits.length === 0 && (
            <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun résultat pour « {searchQ.trim()} ».
            </p>
          )}

          {searchHits.length > 0 && (
            <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {searchHits.map((hit, idx) => (
                <button
                  key={`${hit.docId}-${hit.page}-${idx}`}
                  type="button"
                  onClick={() => void openPage(hit.docId, hit.page)}
                  className="block w-full px-4 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-teal-700 dark:text-teal-400">
                      {hit.shortTitle} · p.{hit.page}
                    </span>
                    <span className="font-mono text-slate-400">{hit.occurrences} occ.</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                    <HighlightedSnippet text={hit.snippet} query={searchQ} />
                  </p>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SOURCES TAB */}
      {innerTab === "sources" && (
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 p-4 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              Sources archivées &amp; compagnons ouverts ({champ})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-2.5">Année</th>
                  <th className="px-4 py-2.5">Fichier archivé &amp; origine</th>
                  <th className="px-4 py-2.5 text-right">Pages</th>
                  <th className="px-4 py-2.5 text-right">Mots</th>
                  <th className="px-4 py-2.5">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.documents.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {d.year}
                    </td>
                    <td className="px-4 py-2.5">
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {d.shortTitle} — {d.version}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500">{d.sourceFile}</p>
                      <p className="text-[10px] text-slate-400">
                        origine : {d.originalName}
                        {d.latestStem ? ` · latest/${d.latestStem}.*` : ""}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-400">
                      {d.pageCount}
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
      )}
    </div>
  );
}
