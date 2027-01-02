"use client";

import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  Copy,
  Info,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  Tag,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { normCode } from "@/lib/normalize";
import { getCodingGuardsForCode } from "@/lib/pmsiLogic";
import {
  decodeSsrPositions,
  MCO_LABELS,
  PSY_LABELS,
  RUBRIC_META,
  SSR_LABELS,
} from "@/lib/pmsiLabels";
import type { CimDetail } from "@/lib/types";

interface Props {
  detail: CimDetail | null;
  loading: boolean;
  onSelectCode: (code: string) => void;
  onSendToCma?: (code: string, role: "mmp" | "ae" | "das") => void;
}

const RUBRIC_ORDER = [
  "inclusion",
  "exclusion",
  "coding-hint",
  "definition",
  "note",
  "text",
  "introduction",
  "footnote",
];

function rubricStyles(color: string) {
  switch (color) {
    case "emerald":
      return "border-emerald-200 bg-emerald-50/70 text-emerald-900 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-100";
    case "rose":
      return "border-rose-200 bg-rose-50/70 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/40 dark:text-rose-100";
    case "amber":
      return "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100";
    case "sky":
      return "border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-100";
    default:
      return "border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200";
  }
}

function rubricIcon(key: string) {
  switch (key) {
    case "inclusion":
      return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />;
    case "exclusion":
      return <XCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" />;
    case "coding-hint":
      return <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />;
    case "definition":
      return <BookOpen className="h-4 w-4 shrink-0 text-sky-600 dark:text-sky-400" />;
    default:
      return <Info className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />;
  }
}

export function CodeDetailPanel({ detail, loading, onSelectCode, onSendToCma }: Props) {
  const [copied, setCopied] = useState(false);

  if (loading) {
    return (
      <div className="flex h-full min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600 dark:text-teal-400" />
          Chargement de la fiche code…
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-slate-700 dark:bg-slate-900">
        <BookOpen className="mb-3 h-10 w-10 text-slate-300 dark:text-slate-600" />
        <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Sélectionnez un code CIM-10</p>
        <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
          Cliquez sur un résultat pour afficher ses règles PMSI (MCO/HAD, SMR, PSY), son
          appartenance CM/GN, son statut CMA et ses notes d’inclusion/exclusion ClaML.
        </p>
      </div>
    );
  }

  const ssrPos = decodeSsrPositions(detail.ssr);
  const codingGuards = getCodingGuardsForCode({
    code: detail.code,
    displayCode: detail.displayCode,
    usage: detail.usage,
    listesGn: detail.listesGn,
  });
  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(detail.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Header */}
      <div className="border-b border-slate-100 p-5 dark:border-slate-800">
        {(detail.chapter || detail.block) && (
          <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {detail.chapter && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                Chap. {detail.chapter.code}
              </span>
            )}
            {detail.chapter && detail.block && <ChevronRight className="h-3 w-3 text-slate-400 dark:text-slate-500" />}
            {detail.block && (
              <span className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                {detail.block.code} · {detail.block.label}
              </span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-teal-600 px-2.5 py-1 font-mono text-base font-bold text-white shadow-xs">
                {detail.displayCode}
                {detail.usage === "dagger" ? " †" : detail.usage === "aster" ? " *" : ""}
              </span>
              <button
                onClick={copyCode}
                title="Copier le code sans point"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {copied ? (
                  <>
                    <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    Copié
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    {detail.code}
                  </>
                )}
              </button>
              {detail.cma && (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  CMA (niv. 2)
                </span>
              )}
              {detail.secIntent && (
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                  Orientant 2e intention
                </span>
              )}
              {detail.fr && (
                <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                  Spécifique FR
                </span>
              )}
            </div>
            <h2 className="mt-2.5 text-lg font-semibold leading-snug text-slate-900 dark:text-slate-100">
              {detail.long}
            </h2>
            {detail.short && detail.short !== detail.long && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Libellé court : {detail.short}</p>
            )}
          </div>

          {onSendToCma && (
            <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-teal-100 bg-teal-50/60 px-2.5 py-2 dark:border-teal-800/70 dark:bg-teal-950/40">
              <span className="inline-flex items-center gap-1 pr-1 text-[11px] font-semibold text-teal-800 dark:text-teal-300">
                <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                Vérificateur CMA :
              </span>
              <button
                onClick={() => onSendToCma(detail.code, "mmp")}
                title="Ajouter ce code comme MMP dans le vérificateur CMA"
                className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-600 hover:text-white dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-600 dark:hover:text-white"
              >
                + MMP
              </button>
              <button
                onClick={() => onSendToCma(detail.code, "ae")}
                title="Ajouter ce code comme AE dans le vérificateur CMA"
                className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-600 hover:text-white dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-600 dark:hover:text-white"
              >
                + AE
              </button>
              <button
                onClick={() => onSendToCma(detail.code, "das")}
                title="Ajouter ce code comme DAS dans le vérificateur CMA"
                className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 transition hover:bg-teal-600 hover:text-white dark:border-teal-700 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-600 dark:hover:text-white"
              >
                + DAS
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="space-y-5 p-5">
        {/* Rappels & garde-fous métier 2026-2027 */}
        {codingGuards.length > 0 && (
          <section className="space-y-2">
            {codingGuards.map((g) => (
              <div
                key={g.id}
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                  g.level === "warn"
                    ? "border-amber-200 bg-amber-50/70 text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-100"
                    : g.level === "new2027"
                      ? "border-indigo-200 bg-indigo-50/70 text-indigo-900 dark:border-indigo-800/70 dark:bg-indigo-950/40 dark:text-indigo-100"
                      : "border-sky-200 bg-sky-50/70 text-sky-900 dark:border-sky-800/70 dark:bg-sky-950/40 dark:text-sky-100"
                }`}
              >
                <AlertTriangle
                  className={`mt-0.5 h-4 w-4 shrink-0 ${
                    g.level === "warn"
                      ? "text-amber-600 dark:text-amber-400"
                      : g.level === "new2027"
                        ? "text-indigo-600 dark:text-indigo-400"
                        : "text-sky-600 dark:text-sky-400"
                  }`}
                />
                <div>
                  <div className="font-semibold">{g.title}</div>
                  <p className="mt-0.5 text-[11px] opacity-90">{g.detail}</p>
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Règles PMSI */}
        <section>
          <h3 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Validité & Règles PMSI
          </h3>
          <div className="grid gap-3 sm:grid-cols-3">
            {/* SMR / SSR */}
            <div className="rounded-xl border border-teal-100 bg-teal-50/40 p-3 dark:border-teal-800/60 dark:bg-teal-950/30">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-teal-800 dark:text-teal-300">
                  SMR / SSR
                </span>
                <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">{detail.ssr || "—"}</span>
              </div>
              <div className="mt-2 flex gap-1.5">
                {(
                  [
                    ["MMP", ssrPos.mmp],
                    ["AE", ssrPos.ae],
                    ["DAS", ssrPos.das],
                  ] as const
                ).map(([label, ok]) => (
                  <span
                    key={label}
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      ok
                        ? "bg-emerald-600 text-white"
                        : "bg-slate-200/80 text-slate-500 line-through dark:bg-slate-800 dark:text-slate-500"
                    }`}
                  >
                    {label}
                  </span>
                ))}
              </div>
              <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                {SSR_LABELS[detail.ssr] || "Profil SMR non renseigné"}
              </p>
            </div>

            {/* MCO / HAD */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700/80 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  MCO / HAD
                </span>
                <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                  Type {detail.mco || "—"}
                </span>
              </div>
              <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                {MCO_LABELS[detail.mco] || "Non renseigné"}
              </p>
            </div>

            {/* PSY */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 dark:border-slate-700/80 dark:bg-slate-800/50">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                  Psychiatrie
                </span>
                <span className="font-mono text-xs font-bold text-slate-800 dark:text-slate-100">
                  Type {detail.psy || "—"}
                </span>
              </div>
              <p className="mt-2 text-xs font-medium text-slate-700 dark:text-slate-200">
                {PSY_LABELS[detail.psy] || "Non renseigné"}
              </p>
            </div>
          </div>
        </section>

        {/* Groupage GME / SMR */}
        {(detail.cm || (detail.listesGn && detail.listesGn.length > 0)) && (
          <section className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center gap-2">
              <Tag className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                Orientation GME / SMR 2026
              </span>
              {detail.cm && (
                <span className="rounded-md bg-teal-700 px-2 py-0.5 font-mono text-xs font-semibold text-white">
                  CM {detail.cm}
                </span>
              )}
              {detail.prof2Smr && (
                <span className="rounded-md bg-slate-200 px-2 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                  profil2: {detail.prof2Smr}
                </span>
              )}
            </div>
            {detail.listesGn && detail.listesGn.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {detail.listesGn.map((l) => (
                  <span
                    key={l}
                    className="rounded-lg border border-teal-200 bg-white px-2.5 py-1 text-xs font-medium text-teal-900 dark:border-teal-800/70 dark:bg-slate-900 dark:text-teal-200"
                  >
                    {l}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Subdivisions officielles CIM-10 2027 (4e/5e/6e caractère) */}
        {detail.subdivisions && detail.subdivisions.length > 0 && (
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Subdivisions officielles CIM-10 2027
            </h3>
            {detail.subdivisions.map((rule, idx) => (
              <div
                key={`${rule.range}-${rule.pos}-${rule.q4 ?? "all"}-${idx}`}
                className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-800/60 dark:bg-indigo-950/25"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md bg-indigo-600 px-2 py-0.5 font-mono text-[11px] font-bold text-white dark:bg-indigo-500 dark:text-slate-950">
                    {rule.range}
                  </span>
                  <span className="font-semibold text-indigo-950 dark:text-indigo-100">
                    Position {rule.pos} ({rule.pos}e caractère)
                  </span>
                  {rule.q4 !== null && (
                    <span className="rounded bg-white/90 px-2 py-0.5 font-mono text-[11px] font-medium text-indigo-800 ring-1 ring-indigo-200 dark:bg-slate-900 dark:text-indigo-300 dark:ring-indigo-800/70">
                      si 4e car. = {rule.q4}
                    </span>
                  )}
                </div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {rule.entries.map((entry) => (
                    <div
                      key={entry.key}
                      className={`flex items-start gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                        entry.isSelected
                          ? "border-teal-500 bg-teal-50 text-teal-950 ring-1 ring-teal-500/30 dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-100"
                          : "border-slate-200/80 bg-white/90 text-slate-700 dark:border-slate-700/80 dark:bg-slate-900/80 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[11px] font-bold ${
                          entry.isSelected
                            ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        .{entry.key}
                      </span>
                      <span className={`leading-snug ${entry.isSelected ? "font-semibold" : ""}`}>
                        {entry.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>
        )}

        {/* Codes enfants */}
        {detail.children && detail.children.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Subdivisions directes ({detail.children.length})
            </h3>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {detail.children.map((ch) => (
                <button
                  key={ch.code}
                  onClick={() => onSelectCode(ch.code)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-teal-300 hover:bg-teal-50/40 dark:border-slate-700/80 dark:bg-slate-800/50 dark:hover:border-teal-700 dark:hover:bg-teal-950/30"
                >
                  <div className="min-w-0">
                    <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-300">
                      {ch.displayCode}
                    </span>
                    <p className="truncate text-xs text-slate-700 dark:text-slate-200">{ch.short}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {ch.cma && (
                      <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                        CMA
                      </span>
                    )}
                    <span className="font-mono text-[10px] text-slate-400">{ch.ssr}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Notes ClaML */}
        {detail.rubrics && Object.keys(detail.rubrics).length > 0 && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Notes cliniques (ClaML 2019)
              </h3>
              {detail.clamlParent && (
                <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 ring-1 ring-amber-200 dark:bg-amber-950/50 dark:text-amber-200 dark:ring-amber-800/70">
                  Héritées de la catégorie parente{" "}
                  <button
                    onClick={() => onSelectCode(normCode(detail.clamlParent!))}
                    className="font-mono font-bold underline"
                  >
                    {detail.clamlParent}
                  </button>
                </span>
              )}
            </div>

            {RUBRIC_ORDER.filter((k) => detail.rubrics?.[k]?.length).map((k) => {
              const meta = RUBRIC_META[k] || { label: k, color: "slate" };
              const entries = detail.rubrics![k];
              return (
                <div
                  key={k}
                  className={`rounded-xl border p-3.5 ${rubricStyles(meta.color)}`}
                >
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide">
                    {rubricIcon(k)}
                    {meta.label} ({entries.length})
                  </div>
                  <ul className="space-y-1.5 text-xs leading-relaxed">
                    {entries.map((item, idx) => (
                      <li key={idx} className="flex flex-wrap items-baseline gap-1.5">
                        <span>• {item.t}</span>
                        {item.r &&
                          item.r.map((ref) => {
                            const clean = ref.replace(/[.*†-]/g, "").trim();
                            if (!/^[A-Z]\d{2}/.test(clean)) return null;
                            return (
                              <button
                                key={ref}
                                onClick={() => onSelectCode(clean)}
                                className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-teal-800 ring-1 ring-black/10 transition hover:bg-white dark:bg-slate-900/80 dark:text-teal-300 dark:ring-white/15 dark:hover:bg-slate-900"
                              >
                                {ref}
                              </button>
                            );
                          })}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
