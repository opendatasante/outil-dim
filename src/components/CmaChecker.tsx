"use client";

import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import type { CmaCheckItem } from "@/lib/types";

interface Props {
  mmp: string;
  ae: string;
  dasText: string;
  onChangeMmp: (v: string) => void;
  onChangeAe: (v: string) => void;
  onChangeDasText: (v: string) => void;
  onSelectCode: (code: string) => void;
}

interface CheckResponse {
  summary: {
    totalDas: number;
    activeCount: number;
    excludedCount: number;
    hasActiveCma: boolean;
  };
  items: CmaCheckItem[];
}

export function CmaChecker({
  mmp,
  ae,
  dasText,
  onChangeMmp,
  onChangeAe,
  onChangeDasText,
  onSelectCode,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CheckResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runCheck = async () => {
    setLoading(true);
    setError(null);
    const das = dasText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const res = await fetch("/api/cma-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mmp, ae, das }),
      });
      if (!res.ok) throw new Error("Erreur lors de la vérification CMA");
      const data = (await res.json()) as CheckResponse;
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erreur inconnue");
    } finally {
      setLoading(false);
    }
  };

  const loadDemo = () => {
    onChangeMmp("I63.3");
    onChangeAe("");
    onChangeDasText("A00.0, E86, N17.9, I10");
  };

  const clearAll = () => {
    onChangeMmp("");
    onChangeAe("");
    onChangeDasText("");
    setResult(null);
    setError(null);
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-teal-600" />
              Vérificateur d’exclusions CMA (SMR / GME 2026)
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Teste vos DAS par rapport au MMP, à l’AE et aux autres DAS selon la table officielle{" "}
              <code className="rounded bg-slate-100 px-1 py-0.5 font-mono">CMA_exclusion.xlsx</code>.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={loadDemo}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              Exemple
            </button>
            <button
              onClick={clearAll}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Vider
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              MMP (Manifestation Morbide Principale)
            </label>
            <input
              value={mmp}
              onChange={(e) => onChangeMmp(e.target.value)}
              placeholder="ex: I63.3 ou I633"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              AE (Affection Étiologique) — optionnel
            </label>
            <input
              value={ae}
              onChange={(e) => onChangeAe(e.target.value)}
              placeholder="ex: I69.3"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
            />
          </div>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-semibold text-slate-700">
            DAS (séparés par virgule, espace ou retour à la ligne)
          </label>
          <textarea
            value={dasText}
            onChange={(e) => onChangeDasText(e.target.value)}
            rows={3}
            placeholder="ex: A00.0, E86, N17.9, I10"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
          />
        </div>

        <div className="mt-4 flex items-center gap-3">
          <button
            onClick={runCheck}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Vérifier les CMA
          </button>
          {error && <span className="text-xs font-medium text-rose-600">{error}</span>}
        </div>
      </div>

      {result && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                result.summary.hasActiveCma
                  ? "bg-emerald-100 text-emerald-800"
                  : "bg-slate-100 text-slate-700"
              }`}
            >
              {result.summary.hasActiveCma
                ? `Niveau de sévérité 2 potentiel (${result.summary.activeCount} CMA active)`
                : "Aucune CMA active détectée"}
            </span>
            <span className="text-xs text-slate-500">
              {result.summary.totalDas} DAS analysé(s) · {result.summary.excludedCount} exclu(s)
            </span>
          </div>

          <div className="divide-y divide-slate-100">
            {result.items.map((item) => (
              <div
                key={item.code}
                className="flex flex-wrap items-start justify-between gap-3 py-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => onSelectCode(item.code)}
                      className="font-mono text-sm font-bold text-teal-700 hover:underline"
                    >
                      {item.displayCode}
                    </button>
                    {item.status === "CMA_ACTIVE" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" />
                        CMA active
                      </span>
                    )}
                    {item.status === "CMA_EXCLUE" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                        <XCircle className="h-3 w-3" />
                        CMA exclue
                      </span>
                    )}
                    {item.status === "NON_CMA" && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        Non CMA
                      </span>
                    )}
                    {item.status === "CODE_INCONNU" && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <AlertCircle className="h-3 w-3" />
                        Code inconnu
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-600">{item.label}</p>
                </div>

                {item.excludedBy.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="text-rose-700">Exclue par :</span>
                    {item.excludedBy.map((ex) => (
                      <button
                        key={`${ex.role}-${ex.code}`}
                        onClick={() => onSelectCode(ex.code)}
                        className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 hover:bg-rose-100"
                      >
                        {ex.role} {ex.displayCode}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
