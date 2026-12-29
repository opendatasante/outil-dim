"use client";

import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Link2,
  Loader2,
  Lock,
  ShieldCheck,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";
import { buildAggregatedSharePayload, encodeShareHash } from "@/lib/rhsShareLink";
import type { RhsDashboardSummary, RhsParseResult } from "@/lib/rhsTypes";

interface RhsShareModalProps {
  open: boolean;
  onClose: () => void;
  parsed: Pick<
    RhsParseResult,
    "fileName" | "sector" | "format" | "detectedVersion" | "encodingHint" | "parsedLines"
  >;
  summary: RhsDashboardSummary;
}

function formatByteSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  return `${(bytes / 1024).toFixed(1).replace(".", ",")} Ko`;
}

export function RhsShareModal({ open, onClose, parsed, summary }: RhsShareModalProps) {
  const [title, setTitle] = useState(parsed.fileName);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [shareUrl, setShareUrl] = useState("");
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(parsed.fileName);
    setPassword("");
    setShowPassword(false);
    setCopied(false);
    setGenError(null);
  }, [open, parsed.fileName]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setGenerating(true);
    setGenError(null);
    setCopied(false);

    const timer = setTimeout(() => {
      void (async () => {
        try {
          const payload = buildAggregatedSharePayload(parsed, summary, { title });
          const hash = await encodeShareHash(payload, { password: password || undefined });
          if (cancelled) return;
          const base = `${window.location.origin}${window.location.pathname}${window.location.search}`;
          setShareUrl(`${base}${hash}`);
        } catch {
          if (!cancelled) {
            setGenError("Impossible de générer le lien de partage dans ce navigateur.");
            setShareUrl("");
          }
        } finally {
          if (!cancelled) setGenerating(false);
        }
      })();
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, parsed, summary, title, password]);

  if (!open) return null;

  const urlLen = shareUrl.length;
  const isVeryLong = urlLen > 8192;

  const handleCopy = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback classique si clipboard API indisponible (iframe/HTTP)
      const ta = document.createElement("textarea");
      ta.value = shareUrl;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Partager la synthèse par lien"
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-700 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <Link2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Lien de partage autonome
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                Synthèse agrégée stockée après le <span className="font-mono">#</span> — jamais envoyée à un serveur.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3.5">
          <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-[11.5px] text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>
              <strong>Aucune donnée patient individuelle</strong> incluse : uniquement les KPI, la DMS, l’activité hebdomadaire, les répartitions CM/GN/GL/GS et le résumé des règles qualité.
            </span>
          </div>

          <div>
            <label
              htmlFor="share-title"
              className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              Titre affiché
            </label>
            <input
              id="share-title"
              type="text"
              value={title}
              maxLength={120}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="ex. SMR Q1 2026 — Synthèse Direction"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            />
          </div>

          <div>
            <label
              htmlFor="share-password"
              className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              <Lock className="h-3 w-3 text-slate-400" />
              Mot de passe optionnel (chiffrement AES-256 local)
            </label>
            <div className="relative">
              <input
                id="share-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
                placeholder="Laisser vide pour un accès direct par le lien"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-3 pr-9 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            {password && (
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Transmettez le mot de passe par un canal séparé. Il n’est jamais enregistré ni inclus dans l’URL.
              </p>
            )}
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-700 dark:text-slate-300">
                Lien généré
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                {generating && <Loader2 className="h-3 w-3 animate-spin" />}
                {!generating && shareUrl && (
                  <span className={isVeryLong ? "text-amber-600 dark:text-amber-400" : "text-emerald-700 dark:text-emerald-400"}>
                    {formatByteSize(urlLen)} · {urlLen.toLocaleString("fr-FR")} car.
                  </span>
                )}
              </span>
            </div>
            <textarea
              readOnly
              rows={3}
              value={shareUrl}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full resize-none rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[10.5px] leading-relaxed text-slate-600 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300"
            />
            {isVeryLong && (
              <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
                Ce lien dépasse 8 Ko : certaines messageries peuvent le couper. Préférez le <strong>Rapport HTML interactif</strong> si besoin.
              </p>
            )}
            {genError && (
              <p className="mt-1 text-[11px] text-rose-700 dark:text-rose-300">{genError}</p>
            )}
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Fermer
          </button>
          <button
            type="button"
            disabled={!shareUrl || generating}
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Lien copié !" : "Copier le lien"}
          </button>
        </div>
      </div>
    </div>
  );
}
