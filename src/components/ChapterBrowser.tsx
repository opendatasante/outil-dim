"use client";

import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  FolderTree,
  Layers,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { normCode, normSearch as norm } from "@/lib/normalize";
import { useLocalStorage } from "@/lib/useLocalStorage";
import type { ChapterNode, CimSearchRow } from "@/lib/types";

interface Props {
  chapters: ChapterNode[];
  onSelectCategory: (normCode: string) => void;
}

interface TreeSubCode {
  code: string;
  displayCode: string;
  short: string;
  long: string;
  ssr: string;
  mco: string;
  cma: boolean;
  secIntent: boolean;
}

interface VisibleLevels {
  chapters: boolean;
  blocks: boolean;
  categories: boolean;
  codes: boolean;
}

export function ChapterBrowser({ chapters, onSelectCategory }: Props) {
  const [query, setQuery] = useState("");
  const [levels, setLevels] = useLocalStorage<VisibleLevels>("dim:tree:levels", {
    chapters: true,
    blocks: true,
    categories: true,
    codes: true,
  });

  const [openChapters, setOpenChapters] = useState<Set<string>>(() => new Set());
  const [openBlocks, setOpenBlocks] = useState<Set<string>>(() => new Set());
  const [openCategories, setOpenCategories] = useState<Set<string>>(() => new Set());

  // Cache lazy-loaded des sous-codes (4 à 6 caractères) par catégorie 3 car.
  const [codesCache, setCodesCache] = useState<Record<string, TreeSubCode[]>>({});
  const [catErrors, setCatErrors] = useState<Record<string, string>>({});
  const [loadingCat, setLoadingCat] = useState<Set<string>>(() => new Set());

  // Résultats de recherche serveur sur les codes 4-6 caractères (ex: "Escherichia coli")
  const [searchMatchesByCat, setSearchMatchesByCat] = useState<Record<string, TreeSubCode[]>>({});
  const [searchingServer, setSearchingServer] = useState(false);

  const loadCategoryCodes = useCallback(
    async (catNorm: string) => {
      if (codesCache[catNorm] || loadingCat.has(catNorm)) return;
      setCatErrors((prev) => {
        if (!prev[catNorm]) return prev;
        const next = { ...prev };
        delete next[catNorm];
        return next;
      });
      setLoadingCat((prev) => {
        const next = new Set(prev);
        next.add(catNorm);
        return next;
      });
      try {
        const res = await fetch(`/api/tree-codes?prefix=${encodeURIComponent(catNorm)}`);
        if (!res.ok) {
          setCatErrors((prev) => ({
            ...prev,
            [catNorm]: `Erreur lors du chargement (${res.status}).`,
          }));
          return;
        }
        const data = (await res.json()) as { codes?: TreeSubCode[] };
        setCodesCache((prev) => ({ ...prev, [catNorm]: data.codes || [] }));
      } catch {
        setCatErrors((prev) => ({
          ...prev,
          [catNorm]: "Erreur réseau lors du chargement des sous-codes.",
        }));
      } finally {
        setLoadingCat((prev) => {
          const next = new Set(prev);
          next.delete(catNorm);
          return next;
        });
      }
    },
    [codesCache, loadingCat],
  );

  const [showCmd29, setShowCmd29] = useState(false);

  const toggleCategory = (catNorm: string) => {
    setOpenCategories((prev) => {
      const next = new Set(prev);
      if (next.has(catNorm)) {
        next.delete(catNorm);
      } else {
        next.add(catNorm);
        void loadCategoryCodes(catNorm);
      }
      return next;
    });
  };

  const allLevelsOn =
    levels.chapters && levels.blocks && levels.categories && levels.codes;

  const toggleAllLevels = () => {
    const next = !allLevelsOn;
    setLevels({
      chapters: next,
      blocks: next,
      categories: next,
      codes: next,
    });
  };

  const toggleLevel = (key: keyof VisibleLevels) => {
    setLevels((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      // Empêche de tout décocher accidentellement
      if (!next.chapters && !next.blocks && !next.categories && !next.codes) {
        return prev;
      }
      return next;
    });
  };

  const qNorm = norm(query.trim());
  const qCode = normCode(query);

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSearchMatchesByCat({});
      setSearchingServer(false);
      return;
    }

    let cancelled = false;
    setSearchingServer(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&limit=150`,
        );
        if (!res.ok || cancelled) return;
        const data = (await res.json()) as { results?: CimSearchRow[] };
        const grouped: Record<string, TreeSubCode[]> = {};
        for (const r of data.results || []) {
          if (r.code.length <= 3) continue;
          const catPrefix = r.code.slice(0, 3);
          if (!grouped[catPrefix]) grouped[catPrefix] = [];
          grouped[catPrefix].push({
            code: r.code,
            displayCode: r.displayCode,
            short: r.short,
            long: r.long,
            ssr: r.ssr,
            mco: r.mco,
            cma: r.cma,
            secIntent: r.secIntent,
          });
        }
        if (!cancelled) {
          setSearchMatchesByCat(grouped);
        }
      } finally {
        if (!cancelled) setSearchingServer(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const filteredChapters = useMemo(() => {
    if (!qNorm) return chapters;

    return chapters
      .map((ch) => {
        const chMatches =
          norm(ch.label).includes(qNorm) || norm(ch.code).includes(qNorm);

        const blocks = ch.blocks
          .map((bl) => {
            const blMatches =
              chMatches ||
              norm(bl.label).includes(qNorm) ||
              norm(bl.code).includes(qNorm);

            const categories = bl.categories.filter((cat) => {
              if (blMatches) return true;
              if (
                norm(cat.label).includes(qNorm) ||
                norm(cat.code).includes(qNorm) ||
                (qCode.length >= 2 && cat.norm.includes(qCode))
              ) {
                return true;
              }
              // Si on tape un code précis (ex: I633 / I63.3), garde la catégorie I63
              if (qCode.length >= 3 && qCode.startsWith(cat.norm)) {
                return true;
              }
              // Si un sous-code (4-6 car.) correspond côté serveur (ex: "Escherichia coli" -> A04)
              if (searchMatchesByCat[cat.norm]?.length) {
                return true;
              }
              return false;
            });

            if (categories.length === 0) return null;
            return { ...bl, categories };
          })
          .filter((b): b is NonNullable<typeof b> => b !== null);

        if (blocks.length === 0) return null;
        return { ...ch, blocks };
      })
      .filter((c): c is NonNullable<typeof c> => c !== null);
  }, [chapters, qNorm, qCode, searchMatchesByCat]);

  const totalBlocks = useMemo(
    () => filteredChapters.reduce((sum, ch) => sum + ch.blocks.length, 0),
    [filteredChapters],
  );

  const totalCategories = useMemo(
    () =>
      filteredChapters.reduce(
        (sum, ch) =>
          sum + ch.blocks.reduce((bSum, bl) => bSum + bl.categories.length, 0),
        0,
      ),
    [filteredChapters],
  );

  const allExpanded =
    filteredChapters.length > 0 &&
    filteredChapters.every(
      (ch) =>
        (!levels.chapters || openChapters.has(ch.code)) &&
        ch.blocks.every((bl) => !levels.blocks || openBlocks.has(bl.code)),
    );

  const toggleAll = () => {
    if (allExpanded) {
      setOpenChapters(new Set());
      setOpenBlocks(new Set());
      setOpenCategories(new Set());
    } else {
      const chSet = new Set<string>();
      const blSet = new Set<string>();
      for (const ch of filteredChapters) {
        chSet.add(ch.code);
        for (const bl of ch.blocks) {
          blSet.add(bl.code);
        }
      }
      setOpenChapters(chSet);
      setOpenBlocks(blSet);
    }
  };

  const toggleChapter = (code: string) => {
    setOpenChapters((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleBlock = (code: string) => {
    setOpenBlocks((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const isFiltering = qNorm.length > 0;

  const renderCategoryItem = (cat: { code: string; norm: string; label: string }) => {
    const canExpand = levels.codes;
    const matchedSubCodes = isFiltering ? searchMatchesByCat[cat.norm] : undefined;
    const isCatOpen =
      canExpand &&
      (openCategories.has(cat.norm) || (isFiltering && Boolean(matchedSubCodes?.length)));
    const subCodes = matchedSubCodes?.length ? matchedSubCodes : codesCache[cat.norm];
    const isLoading = loadingCat.has(cat.norm);

    return (
      <div
        key={cat.code}
        className="rounded-lg border border-slate-200/70 bg-white transition hover:border-teal-200 dark:border-slate-700/70 dark:bg-slate-900 dark:hover:border-teal-700"
      >
        <div className="flex items-center gap-1.5 px-2.5 py-2">
          {canExpand && (
            <button
              onClick={() => toggleCategory(cat.norm)}
              title={isCatOpen ? "Replier les codes" : "Afficher les codes de cette catégorie"}
              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-slate-400 transition hover:bg-teal-50 hover:text-teal-700 dark:hover:bg-teal-950/60 dark:hover:text-teal-300"
            >
              {isLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600 dark:text-teal-400" />
              ) : isCatOpen ? (
                <ChevronDown className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          <button
            onClick={() => onSelectCategory(cat.norm)}
            className="flex min-w-0 flex-1 items-start gap-2 text-left text-xs transition hover:text-teal-800 dark:hover:text-teal-300"
          >
            <span className="shrink-0 font-mono font-bold text-teal-700 dark:text-teal-300">
              {cat.code}
            </span>
            <span className="line-clamp-2 text-slate-700 dark:text-slate-200">{cat.label}</span>
          </button>
        </div>

        {isCatOpen && (
          <div className="border-t border-slate-100 bg-slate-50/70 p-1.5 dark:border-slate-800 dark:bg-slate-950/60">
            {isLoading && !subCodes && (
              <div className="px-2 py-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Chargement des codes…
              </div>
            )}
            {catErrors[cat.norm] && (
              <div className="px-2 py-1.5 text-[11px] text-rose-600 dark:text-rose-400">
                {catErrors[cat.norm]}
              </div>
            )}
            {!catErrors[cat.norm] && subCodes && subCodes.length === 0 && (
              <div className="px-2 py-1.5 text-[11px] text-slate-400">
                Aucun sous-code pour cette catégorie.
              </div>
            )}
            {subCodes && subCodes.length > 0 && (
              <div className="space-y-1">
                {subCodes.map((sc) => (
                  <button
                    key={sc.code}
                    onClick={() => onSelectCategory(sc.code)}
                    className="flex w-full items-start justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11px] transition hover:bg-teal-50 dark:hover:bg-teal-950/40"
                  >
                    <div className="flex min-w-0 items-start gap-1.5">
                      <span className="shrink-0 font-mono font-semibold text-teal-700 dark:text-teal-300">
                        {sc.displayCode}
                      </span>
                      <span className="line-clamp-2 text-slate-700 dark:text-slate-200">{sc.long || sc.short}</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {sc.cma && (
                        <span className="rounded bg-rose-100 px-1 py-0.5 text-[9px] font-bold text-rose-700 dark:bg-rose-950/80 dark:text-rose-300">
                          CMA
                        </span>
                      )}
                      {sc.secIntent && (
                        <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-bold text-amber-800 dark:bg-amber-950/80 dark:text-amber-300">
                          2e
                        </span>
                      )}
                      <span className="font-mono text-[9px] text-slate-400">
                        {sc.ssr}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  // Vue plate si chapitres ET blocs sont masqués
  const flatCategories = useMemo(() => {
    if (levels.chapters || levels.blocks) return [];
    return filteredChapters.flatMap((ch) =>
      ch.blocks.flatMap((bl) => bl.categories),
    );
  }, [filteredChapters, levels.chapters, levels.blocks]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 shadow-sm dark:border-indigo-800/70 dark:bg-indigo-950/30">
        <button
          type="button"
          onClick={() => setShowCmd29((v) => !v)}
          aria-expanded={showCmd29}
          className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-indigo-100/50 dark:hover:bg-indigo-950/60"
        >
          <h3 className="text-sm font-semibold text-indigo-900 dark:text-indigo-200">
            Nouveaux codes CIM-10 PMSI 2027 (CMD 29)
          </h3>
          <ChevronDown
            className={`h-4 w-4 shrink-0 text-indigo-600 transition-transform dark:text-indigo-300 ${showCmd29 ? "rotate-180" : ""}`}
          />
        </button>

        {showCmd29 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-indigo-200/70 px-4 py-3 dark:border-indigo-800/60">
            <p className="text-xs text-indigo-900/80 dark:text-indigo-200/80">
              Déjà intégrés à la base — cliquez pour ouvrir la fiche code :
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                ["Z493", "Z49.3", "Dialyse forfaitisée"],
                ["Z494", "Z49.4", "Dialyse de repli"],
                ["Z495", "Z49.5", "Dialyse de transition"],
                ["Z5102", "Z51.02", "Radiothérapie forfaitisée"],
              ].map(([norm, disp, desc]) => (
                <button
                  key={norm}
                  type="button"
                  onClick={() => onSelectCategory(norm)}
                  className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-left transition hover:border-teal-400 hover:bg-teal-50/50 dark:border-indigo-800/70 dark:bg-slate-900 dark:hover:bg-slate-800"
                >
                  <div className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                    {disp}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">{desc}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="space-y-3 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FolderTree className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Arborescence CIM-10 2027 FR ({filteredChapters.length} chapitre
              {filteredChapters.length > 1 ? "s" : ""} · {totalBlocks} bloc
              {totalBlocks > 1 ? "s" : ""} ·{" "}
              {totalCategories.toLocaleString("fr-FR")} catégorie
              {totalCategories > 1 ? "s" : ""})
            </h2>
          </div>

          <button
            onClick={toggleAll}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
          >
            {allExpanded ? (
              <>
                <ChevronsDownUp className="h-3.5 w-3.5" />
                Tout replier
              </>
            ) : (
              <>
                <ChevronsUpDown className="h-3.5 w-3.5" />
                Tout déplier
              </>
            )}
          </button>
        </div>

        {/* Sélecteur des sections/niveaux affichés */}
        <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-100 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-800/40">
          <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Layers className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            Sections affichées :
          </span>
          <button
            onClick={toggleAllLevels}
            className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${allLevelsOn
                ? "bg-teal-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
              }`}
          >
            Tous
          </button>
          {(
            [
              ["chapters", "Chapitres"],
              ["blocks", "Blocs"],
              ["categories", "Catégories"],
              ["codes", "Codes (4-6 car.)"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${levels[key]
                  ? "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
                  : "border-slate-200 bg-white text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800"
                }`}
            >
              <input
                type="checkbox"
                checked={levels[key]}
                onChange={() => toggleLevel(key)}
                className="accent-teal-600"
              />
              {label}
            </label>
          ))}
        </div>

        {/* Recherche */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrer l'arborescence (chapitre, bloc, code ou libellé)…"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-9 text-xs text-slate-900 placeholder:text-slate-400 transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                title="Réinitialiser la recherche"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {searchingServer ? (
                  <Loader2 className="h-4 w-4 animate-spin text-teal-600 dark:text-teal-400" />
                ) : (
                  <X className="h-4 w-4" />
                )}
              </button>
            )}
          </div>
          {query && (
            <button
              onClick={() => setQuery("")}
              className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
            >
              Réinitialiser
            </button>
          )}
        </div>
      </div>

      {filteredChapters.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
          {searchingServer
            ? `Recherche en cours dans les 42 902 codes pour « ${query} »…`
            : `Aucun chapitre, bloc, catégorie ou code ne correspond à « ${query} ».`}
        </div>
      ) : !levels.chapters && !levels.blocks ? (
        // Vue plate catégories (+ codes dépliables)
        <div className="grid gap-1.5 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {flatCategories.map((cat) => renderCategoryItem(cat))}
        </div>
      ) : (
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filteredChapters.map((ch) => {
            const isOpen = !levels.chapters || isFiltering || openChapters.has(ch.code);
            return (
              <div key={ch.code}>
                {levels.chapters && (
                  <button
                    onClick={() => toggleChapter(ch.code)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                      )}
                      <span className="shrink-0 rounded bg-teal-50 px-2 py-0.5 font-mono text-xs font-bold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                        {ch.code}
                      </span>
                      <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {ch.label}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs text-slate-400">
                      {ch.blocks.length} bloc{ch.blocks.length > 1 ? "s" : ""}
                    </span>
                  </button>
                )}

                {isOpen && (levels.blocks || levels.categories || levels.codes) && (
                  <div className="space-y-1 bg-slate-50/70 px-5 pb-3 pt-1 dark:bg-slate-950/40">
                    {levels.blocks ? (
                      ch.blocks.map((bl) => {
                        const bOpen = isFiltering || openBlocks.has(bl.code);
                        return (
                          <div
                            key={bl.code}
                            className="rounded-lg border border-slate-200/80 bg-white dark:border-slate-800 dark:bg-slate-900"
                          >
                            <button
                              onClick={() => toggleBlock(bl.code)}
                              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                {bOpen ? (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                                )}
                                <span className="shrink-0 font-mono font-bold text-slate-700 dark:text-slate-200">
                                  {bl.code}
                                </span>
                                <span className="truncate text-slate-700 dark:text-slate-300">
                                  {bl.label}
                                </span>
                              </div>
                              <span className="shrink-0 text-[11px] text-slate-400">
                                {bl.categories.length}
                              </span>
                            </button>
                            {bOpen && (levels.categories || levels.codes) && (
                              <div className="grid gap-1.5 border-t border-slate-100 p-2 dark:border-slate-800 sm:grid-cols-2 lg:grid-cols-3">
                                {bl.categories.map((cat) => renderCategoryItem(cat))}
                              </div>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <div className="grid gap-1.5 py-2 sm:grid-cols-2 lg:grid-cols-3">
                        {ch.blocks.flatMap((bl) =>
                          bl.categories.map((cat) => renderCategoryItem(cat)),
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
      </div>
    </div>
  );
}
