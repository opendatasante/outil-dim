"use client";

import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import type { CmaCcamCheckItem, CmaCheckItem } from "@/lib/types";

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
  mmpItem?: CmaCheckItem | null;
  stayGns?: string[];
  warnings?: string[];
  ccamItems?: CmaCcamCheckItem[];
  summary: {
    totalDas: number;
    totalCcam: number;
    diagActiveCount: number;
    ccamActiveCount: number;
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
  const [ccamText, setCcamText] = useState("");
  const [mode, setMode] = useState<"HC" | "HTP">("HC");
  const [strictSameGn, setStrictSameGn] = useState(true);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CheckResponse | null>(null);
  const [lastCheckedKey, setLastCheckedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showCcamRef, setShowCcamRef] = useState(false);

  const currentKey = JSON.stringify({
    mmp: mmp.trim().toUpperCase(),
    ae: ae.trim().toUpperCase(),
    das: dasText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
    ccam: ccamText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean),
    mode,
    strictSameGn,
  });
  const isStale = result !== null && lastCheckedKey !== null && lastCheckedKey !== currentKey;
  const hasAnyInput =
    mmp.trim().length > 0 ||
    dasText.split(/[\s,;]+/).some((s) => s.trim().length > 0) ||
    ccamText.split(/[\s,;]+/).some((s) => s.trim().length > 0);

  const runCheck = async () => {
    const das = dasText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const ccam = ccamText
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (!mmp.trim() && das.length === 0 && ccam.length === 0) {
      setError("Veuillez saisir une MMP, au moins un DAS ou un acte CCAM.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/cma-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mmp, ae, das, ccam, mode, strictSameGn }),
      });
      if (!res.ok) throw new Error("Erreur lors de la vérification CMA");
      const data = (await res.json()) as CheckResponse;
      setResult(data);
      setLastCheckedKey(currentKey);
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
    setCcamText("EBLA003, HFCB0010");
    setMode("HC");
  };

  const clearAll = () => {
    onChangeMmp("");
    onChangeAe("");
    onChangeDasText("");
    setCcamText("");
    setResult(null);
    setLastCheckedKey(null);
    setError(null);
  };

  const diagRows: CmaCheckItem[] = [
    ...(result?.mmpItem ? [result.mmpItem] : []),
    ...(result?.items || []),
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <ShieldCheck className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Vérificateur CMA &amp; sévérité (SMR / GME 2026)
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Teste la <strong>MMP</strong>, les <strong>DAS</strong> (exclusions CIM-10) et les{" "}
              <strong>21 actes CCAM CMA</strong> (liste 9100).
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadDemo}
              className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Exemple
            </button>
            <button
              type="button"
              onClick={clearAll}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Vider
            </button>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="cma-mmp" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              MMP (Manifestation Morbide Principale)
            </label>
            <input
              id="cma-mmp"
              value={mmp}
              onChange={(e) => onChangeMmp(e.target.value)}
              placeholder="ex: I63.3 ou I633"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>
          <div>
            <label htmlFor="cma-ae" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              AE (Affection Étiologique) — optionnel
            </label>
            <input
              id="cma-ae"
              value={ae}
              onChange={(e) => onChangeAe(e.target.value)}
              placeholder="ex: I69.3"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <label htmlFor="cma-das" className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              DAS CIM-10 (séparés par virgule, espace ou ligne)
            </label>
            <textarea
              id="cma-das"
              value={dasText}
              onChange={(e) => onChangeDasText(e.target.value)}
              rows={3}
              placeholder="ex: A00.0, E86, N17.9, I10"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor="cma-ccam" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Actes CCAM (7 ou 8 car., optionnel)
              </label>
              <button
                type="button"
                onClick={() => setShowCcamRef((v) => !v)}
                className="text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-300"
              >
                {showCcamRef ? "Masquer la liste" : "Voir les 21 actes CMA"}
              </button>
            </div>
            <textarea
              id="cma-ccam"
              value={ccamText}
              onChange={(e) => setCcamText(e.target.value)}
              rows={3}
              placeholder="ex: EBLA003, HFCB0010, PCLB002"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm uppercase text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
            />
          </div>
        </div>

        {showCcamRef && (
          <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3 text-[11px] text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300">
            <p className="mb-1.5 font-semibold text-slate-800 dark:text-slate-100">
              Liste 9100 — 21 actes CCAM CMA (cliquez pour ajouter) :
            </p>
            <div className="flex flex-wrap gap-1.5">
              {[
                "EBLA003", "EPLF002", "FELF004", "GLLD002", "GLLD015",
                "HFCB001", "HFCH001", "HFKD001", "HFKH001", "HGCH001",
                "HMCH001", "HSLD002", "HSLF001", "HSLF003", "JAKD001",
                "JCKD001", "JCLE001", "JDKD001", "JDLF001", "PCLB002",
                "PCLB003",
              ].map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() =>
                    setCcamText((prev) =>
                      prev.trim()
                        ? prev.toUpperCase().includes(code)
                          ? prev
                          : `${prev.trim()}, ${code}`
                        : code,
                    )
                  }
                  className="rounded border border-teal-200 bg-white px-2 py-0.5 font-mono font-semibold text-teal-800 hover:bg-teal-50 dark:border-teal-800 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950/60"
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          <div className="flex rounded-lg bg-slate-100 p-0.5 text-xs font-semibold dark:bg-slate-800">
            {(["HC", "HTP"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md px-3 py-1 transition ${mode === m
                  ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 dark:text-slate-300"
                  }`}
              >
                {m}
              </button>
            ))}
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={strictSameGn}
              onChange={(e) => setStrictSameGn(e.target.checked)}
              className="accent-teal-600"
            />
            Exclusions restreintes au même GN (règle GME)
          </label>

          <button
            onClick={runCheck}
            disabled={loading || !hasAnyInput}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-60"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
            Vérifier les CMA
          </button>
          {error && <span className="text-xs font-medium text-rose-600 dark:text-rose-400">{error}</span>}
        </div>
      </div>

      {result && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {isStale && (
            <div className="mb-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Saisie modifiée — relancez la vérification pour actualiser le verdict.
            </div>
          )}

          {result.warnings && result.warnings.length > 0 && (
            <div className="mb-3 space-y-1.5">
              {result.warnings.map((w, i) => (
                <div
                  key={i}
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mb-4 flex flex-wrap items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${result.summary.hasActiveCma
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                }`}
            >
              {result.summary.hasActiveCma
                ? `Niveau de sévérité 2 potentiel (${result.summary.activeCount} CMA active(s))`
                : mode === "HTP" || (result.stayGns || []).includes("2303")
                  ? "Pas de niveau 2 applicable"
                  : "Aucune CMA active détectée"}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {result.summary.totalDas} DAS · {result.summary.totalCcam} CCAM ·{" "}
              {result.summary.excludedCount} exclue(s)
              {result.stayGns && result.stayGns.length > 0
                ? ` · GN séjour : ${result.stayGns.join(", ")}`
                : ""}
            </span>
          </div>

          {diagRows.length > 0 && (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {diagRows.map((item) => (
                <div
                  key={`${item.role || "DAS"}-${item.code}`}
                  className="flex flex-wrap items-start justify-between gap-3 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {item.role || "DAS"}
                      </span>
                      <button
                        onClick={() => onSelectCode(item.code)}
                        className="font-mono text-sm font-bold text-teal-700 hover:underline dark:text-teal-300"
                      >
                        {item.displayCode}
                      </button>
                      {item.status === "CMA_ACTIVE" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          CMA active
                        </span>
                      )}
                      {item.status === "CMA_EXCLUE" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-semibold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                          <XCircle className="h-3 w-3" />
                          CMA exclue
                        </span>
                      )}
                      {item.status === "NON_CMA" && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Non CMA
                        </span>
                      )}
                      {item.status === "CODE_INCONNU" && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                          <AlertCircle className="h-3 w-3" />
                          Code inconnu
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">{item.label}</p>
                    {item.excludedOutsideGn && item.excludedOutsideGn.length > 0 && (
                      <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                        Exclusion ignorée (hors GN séjour) :{" "}
                        {item.excludedOutsideGn.map((x) => `${x.role} ${x.displayCode}`).join(", ")}
                      </p>
                    )}
                  </div>

                  {item.excludedBy.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="text-rose-700 dark:text-rose-300">Exclue par :</span>
                      {item.excludedBy.map((ex) => (
                        <button
                          key={`${ex.role}-${ex.code}`}
                          onClick={() => onSelectCode(ex.code)}
                          className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-rose-800 hover:bg-rose-100 dark:border-rose-800/70 dark:bg-rose-950/60 dark:text-rose-200 dark:hover:bg-rose-900/60"
                        >
                          {ex.role} {ex.displayCode}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {result.ccamItems && result.ccamItems.length > 0 && (
            <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Actes CCAM analysés ({result.ccamItems.length})
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {result.ccamItems.map((c) => (
                  <div key={c.input} className="py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-teal-700 dark:text-teal-300">
                        {c.code}
                      </span>
                      {c.isCma ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Acte CMA (liste 9100)
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          Non CMA
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">{c.label}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
