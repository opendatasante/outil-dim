"use client";

import {
  Activity,
  AlertCircle,
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Info,
  Link2,
  Loader2,
  Lock,
  RotateCcw,
  Search,
  Share2,
  ShieldAlert,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  auditAndAnalyzeRhs,
  buildIssuesCsv,
  buildStaysCsv,
  type TarifsLookup,
} from "@/lib/rhsAnalytics";
import {
  buildDashboardHtmlReport,
  buildDashboardSnapshotJson,
  getExportFileName,
  parseDashboardSnapshotJson,
  RHS_SNAPSHOT_SCHEMA,
} from "@/lib/rhsExport";
import { buildInteractiveDashboardHtmlReport } from "@/lib/rhsInteractiveExport";
import {
  AVQ_ITEM_LABELS,
  type AvqDeltaFilter,
  type AvqItemFilter,
  formatAvqDeltaLabel,
  formatWeekdayFilterLabel,
  type IntensityFilter,
  matchesAvqDeltaFilter,
  matchesAvqItemFilter,
  matchesIntensityFilter,
  matchesWeekdayFilter,
  type WeekdayFilter,
} from "@/lib/rhsClinicalFilters";
import { parseRhsContent, SMR_RHS_FIXED_FIELDS } from "@/lib/rhsParser";
import { generateSampleRhsFile } from "@/lib/rhsSample";
import {
  decodeShareHash,
  isShareHash,
  type RhsSharePayload,
  sharePayloadToSummary,
} from "@/lib/rhsShareLink";
import type {
  IssueSeverity,
  RhsCodeRefMap,
  RhsDashboardSummary,
  RhsParseResult,
  RhsStay,
} from "@/lib/rhsTypes";
import {
  DistributionBarList,
  DmsHistogramChart,
  SeverityRingChart,
  WeeklyActivityChart,
} from "./RhsCharts";
import { FormatsHistoryView } from "./FormatsHistoryView";
import { RhsClinicalAnalysisView } from "./RhsClinicalAnalysisView";
import { RhsOngoingTab } from "./RhsOngoingTab";
import { RhsShareModal } from "./RhsShareModal";
import { RhsTemporalModal } from "./RhsTemporalModal";
import type { TemporalMetricId } from "@/lib/rhsTemporal";

type SubView = "overview" | "quality" | "clinical" | "ongoing" | "stays" | "formats";
type SortField = "severity" | "numSejour" | "dms" | "days" | "avq" | "csar" | "issues";

const PAGE_SIZE = 20;

const SEVERITY_RANK: Record<string, number> = {
  critique: 0,
  alerte: 1,
  info: 2,
  ok: 3,
};

function triggerDownload(content: string, fileName: string, mime = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function formatDateFr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function formatEuro(val: number): string {
  return `${val.toLocaleString("fr-FR")} €`;
}

function SeverityLabel({ severity }: { severity: IssueSeverity | "ok" }) {
  if (severity === "critique") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
        <AlertCircle className="h-3 w-3" />
        Critique
      </span>
    );
  }
  if (severity === "alerte") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
        <AlertTriangle className="h-3 w-3" />
        Alerte
      </span>
    );
  }
  if (severity === "info") {
    return (
      <span className="inline-flex items-center gap-1 rounded bg-sky-50 px-1.5 py-0.5 text-[11px] font-semibold text-sky-700 dark:bg-sky-950/70 dark:text-sky-300">
        <Info className="h-3 w-3" />
        Info
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300">
      <CheckCircle2 className="h-3 w-3" />
      Conforme
    </span>
  );
}

function PresenceDots({ presence }: { presence: string }) {
  const days = ["L", "M", "M", "J", "V", "S", "D"];
  const clean = presence.padEnd(7, "0");
  return (
    <div className="inline-flex items-center gap-0.5" title={`Présence lun–dim : ${clean}`}>
      {days.map((d, i) => {
        const active = clean[i] === "1";
        const isWeekend = i >= 5;
        return (
          <span
            key={`${d}-${i}`}
            className={`inline-flex h-4 w-4 items-center justify-center rounded-xs font-mono text-[9px] font-semibold ${
              active
                ? isWeekend
                  ? "bg-slate-600 text-white dark:bg-slate-400 dark:text-slate-950"
                  : "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                : "bg-slate-100 text-slate-400 dark:bg-slate-800 dark:text-slate-600"
            }`}
          >
            {d}
          </span>
        );
      })}
    </div>
  );
}

export function RhsDashboardTab() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  const [parsed, setParsed] = useState<RhsParseResult | null>(null);
  const [importedSummary, setImportedSummary] = useState<RhsDashboardSummary | null>(null);
  const [snapshotMeta, setSnapshotMeta] = useState<{
    exportedAt: string;
    hasCodeRefs: boolean;
  } | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [anonymizeHtml, setAnonymizeHtml] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [temporalMetric, setTemporalMetric] = useState<TemporalMetricId | null>(null);
  const [shareMeta, setShareMeta] = useState<{
    exportedAt: string;
    encrypted: boolean;
  } | null>(null);
  const [pendingEncryptedHash, setPendingEncryptedHash] = useState<string | null>(null);
  const [sharePasswordInput, setSharePasswordInput] = useState("");
  const [unlockingShare, setUnlockingShare] = useState(false);
  const [shareUnlockError, setShareUnlockError] = useState<string | null>(null);
  const [codeRefs, setCodeRefs] = useState<RhsCodeRefMap | null>(null);
  const [tarifs, setTarifs] = useState<TarifsLookup | null>(null);
  const [loading, setLoading] = useState(false);
  const [validatingCodes, setValidatingCodes] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [showSpec, setShowSpec] = useState(false);
  const [showRawPreview, setShowRawPreview] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [dictCheckEnabled, setDictCheckEnabled] = useState(true);

  const [subView, setSubView] = useState<SubView>("overview");
  const [emptyTab, setEmptyTab] = useState<"import" | "formats">("import");
  const [hospFilter, setHospFilter] = useState<"ALL" | "HC" | "HTP">("ALL");
  const [cmFilter, setCmFilter] = useState("");
  const [gnFilter, setGnFilter] = useState("");
  const [gmeFilter, setGmeFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | IssueSeverity | "ok">("ALL");
  const [ruleFilter, setRuleFilter] = useState("");
  const [csarRateFilter, setCsarRateFilter] = useState<"ALL" | "ZERO" | "LT1" | "MID" | "HIGH">("ALL");
  const [intensityFilter, setIntensityFilter] = useState<IntensityFilter | null>(null);
  const [avqItemFilter, setAvqItemFilter] = useState<AvqItemFilter | null>(null);
  const [avqDeltaFilter, setAvqDeltaFilter] = useState<AvqDeltaFilter>("");
  const [weekdayFilter, setWeekdayFilter] = useState<WeekdayFilter | null>(null);
  const [searchText, setSearchText] = useState("");
  const [sortField, setSortField] = useState<SortField>("severity");
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const [expandedStay, setExpandedStay] = useState<string | null>(null);
  const [qualitySevFilter, setQualitySevFilter] = useState<"ALL" | IssueSeverity>("ALL");

  useEffect(() => {
    if (!exportMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [exportMenuOpen]);

  const clearShareHash = useCallback(() => {
    if (typeof window !== "undefined" && isShareHash(window.location.hash)) {
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}`,
      );
    }
  }, []);

  const applySharePayload = useCallback((payload: RhsSharePayload, encrypted: boolean) => {
    setPage(1);
    setExpandedStay(null);
    setRuleFilter("");
    setCmFilter("");
    setGnFilter("");
    setSeverityFilter("ALL");
    setHospFilter("ALL");
    setCsarRateFilter("ALL");
    setIntensityFilter(null);
    setAvqItemFilter(null);
    setAvqDeltaFilter("");
    setWeekdayFilter(null);
    setSearchText("");
    setCodeRefs(null);
    setTarifs(null);
    setValidatingCodes(false);
    setSnapshotMeta(null);
    setExportMenuOpen(false);
    setShowRawPreview(false);
    setErrorMsg(null);
    setPendingEncryptedHash(null);
    setSharePasswordInput("");
    setShareUnlockError(null);
    setParsed({
      fileName: payload.title,
      sector: payload.source.sector,
      format: payload.source.format,
      detectedVersion: payload.source.detectedVersion,
      encodingHint: payload.source.encodingHint,
      totalLines: payload.source.parsedLines,
      parsedLines: payload.source.parsedLines,
      malformedLines: 0,
      records: [],
      warnings: [],
      sampleRawLines: [],
    });
    setImportedSummary(sharePayloadToSummary(payload));
    setShareMeta({ exportedAt: payload.exportedAt, encrypted });
    setSubView("overview");
  }, []);

  // Chargement automatique d'un lien de partage #rhs=... (sans aucun appel serveur)
  useEffect(() => {
    const loadFromHash = () => {
      const h = window.location.hash;
      if (!isShareHash(h)) return;
      setLoading(true);
      setErrorMsg(null);
      setShareUnlockError(null);
      void decodeShareHash(h).then((outcome) => {
        if (outcome.kind === "ready") {
          applySharePayload(outcome.payload, outcome.encrypted);
        } else if (outcome.kind === "needs_password") {
          setParsed(null);
          setImportedSummary(null);
          setShareMeta(null);
          setPendingEncryptedHash(outcome.rawHash);
        } else if (outcome.kind === "error") {
          setPendingEncryptedHash(null);
          setErrorMsg(outcome.message);
        }
        setLoading(false);
      });
    };
    loadFromHash();
    window.addEventListener("hashchange", loadFromHash);
    return () => window.removeEventListener("hashchange", loadFromHash);
  }, [applySharePayload]);

  const handleUnlockShare = useCallback(async () => {
    if (!pendingEncryptedHash) return;
    if (!sharePasswordInput) {
      setShareUnlockError("Veuillez saisir le mot de passe.");
      return;
    }
    setUnlockingShare(true);
    setShareUnlockError(null);
    try {
      const outcome = await decodeShareHash(pendingEncryptedHash, {
        password: sharePasswordInput,
      });
      if (outcome.kind === "ready") {
        applySharePayload(outcome.payload, true);
      } else if (outcome.kind === "error") {
        setShareUnlockError(outcome.message);
      }
    } finally {
      setUnlockingShare(false);
    }
  }, [pendingEncryptedHash, sharePasswordInput, applySharePayload]);

  const runCodeValidation = useCallback(
    async (res: RhsParseResult) => {
      if (!dictCheckEnabled) {
        setCodeRefs(null);
        setTarifs(null);
        return;
      }
      const cimSet = new Set<string>();
      const ccamSet = new Set<string>();
      const gmtSet = new Set<string>();
      const gnSet = new Set<string>();
      for (const r of res.records) {
        if (r.parseError) continue;
        if (r.fppc) cimSet.add(r.fppc);
        if (r.mmp) cimSet.add(r.mmp);
        if (r.ae) cimSet.add(r.ae);
        for (const d of r.das) cimSet.add(d);
        for (const c of r.ccamActs) ccamSet.add(c.code);
        if (r.gmt) gmtSet.add(r.gmt);
        if (r.gme && r.gme.length >= 4) gnSet.add(r.gme.slice(0, 4));
      }
      if (cimSet.size === 0 && ccamSet.size === 0 && gmtSet.size === 0 && gnSet.size === 0) return;

      setValidatingCodes(true);
      try {
        const resp = await fetch("/api/rhs-validate-codes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cimCodes: Array.from(cimSet),
            ccamCodes: Array.from(ccamSet),
            gmtCodes: Array.from(gmtSet),
            gnCodes: Array.from(gnSet),
          }),
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as RhsCodeRefMap & { gmtTarifs?: TarifsLookup };
        setCodeRefs({
          cim: data.cim || {},
          cmaCcam: data.cmaCcam || {},
          ccamLabels: data.ccamLabels || {},
          gnThresholds: data.gnThresholds || {},
        });
        setTarifs(data.gmtTarifs || null);
      } catch {
        // Silently degrade to structural checks if dictionary API is unreachable
      } finally {
        setValidatingCodes(false);
      }
    },
    [dictCheckEnabled],
  );

  const loadContent = useCallback(
    async (text: string, fileName: string) => {
      setLoading(true);
      setErrorMsg(null);
      setPage(1);
      setExpandedStay(null);
      setRuleFilter("");
      setCmFilter("");
      setGnFilter("");
      setSeverityFilter("ALL");
      setHospFilter("ALL");
      setCsarRateFilter("ALL");
      setIntensityFilter(null);
      setAvqItemFilter(null);
      setAvqDeltaFilter("");
      setWeekdayFilter(null);
      setSearchText("");
      setCodeRefs(null);
      setTarifs(null);
      setImportedSummary(null);
      setSnapshotMeta(null);
      setShareMeta(null);
      setPendingEncryptedHash(null);
      setShareModalOpen(false);
      setTemporalMetric(null);
      setExportMenuOpen(false);
      clearShareHash();

      try {
        const result = parseRhsContent(text, fileName);
        if (result.totalLines === 0) {
          setErrorMsg("Le fichier sélectionné est vide.");
          setParsed(null);
          return;
        }
        setParsed(result);
        setSubView("overview");
        void runCodeValidation(result);
      } catch {
        setErrorMsg("Impossible de lire le contenu du fichier RHS.");
      } finally {
        setLoading(false);
      }
    },
    [runCodeValidation],
  );

  const handleFile = useCallback(
    async (file: File) => {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        setErrorMsg(
          "Les fichiers Excel (.xlsx) ne sont pas lus directement : enregistrez votre export en CSV (séparateur point-virgule) ou importez un fichier RHS texte (.txt / .rhs).",
        );
        return;
      }
      setLoading(true);
      setErrorMsg(null);
      try {
        const buf = await file.arrayBuffer();
        let text = new TextDecoder("utf-8").decode(buf);
        // Fallback Latin-1 courant sur les fichiers PMSI Genrha/Windows
        if (text.includes("\uFFFD")) {
          text = new TextDecoder("iso-8859-1").decode(buf);
        }

        const trimmed = text.replace(/^\uFEFF/, "").trimStart();
        const looksLikeSnapshot =
          lower.endsWith(".json") ||
          (trimmed.startsWith("{") && trimmed.includes(RHS_SNAPSHOT_SCHEMA));

        if (looksLikeSnapshot) {
          const outcome = parseDashboardSnapshotJson(text);
          if (!outcome.ok) {
            setErrorMsg(outcome.error);
            setLoading(false);
            return;
          }
          const { snapshot } = outcome;
          setPage(1);
          setExpandedStay(null);
          setRuleFilter("");
          setCmFilter("");
          setGnFilter("");
          setSeverityFilter("ALL");
          setHospFilter("ALL");
          setCsarRateFilter("ALL");
          setIntensityFilter(null);
          setAvqItemFilter(null);
          setAvqDeltaFilter("");
          setWeekdayFilter(null);
          setSearchText("");
          setCodeRefs(null);
          setTarifs(null);
          setValidatingCodes(false);
          setExportMenuOpen(false);
          setShowRawPreview(false);
          setParsed({
            fileName: snapshot.source.fileName,
            sector: snapshot.source.sector,
            format: snapshot.source.format,
            detectedVersion: snapshot.source.detectedVersion,
            encodingHint: snapshot.source.encodingHint,
            totalLines: snapshot.source.totalLines,
            parsedLines: snapshot.source.parsedLines,
            malformedLines: snapshot.source.malformedLines,
            records: [],
            warnings: snapshot.source.warnings,
            sampleRawLines: [],
          });
          setImportedSummary(snapshot.summary);
          setSnapshotMeta({
            exportedAt: snapshot.exportedAt,
            hasCodeRefs: snapshot.hasCodeRefs,
          });
          setSubView("overview");
          setLoading(false);
          return;
        }

        await loadContent(text, file.name);
      } catch {
        setErrorMsg("Erreur lors de la lecture locale du fichier.");
        setLoading(false);
      }
    },
    [loadContent],
  );

  const handleLoadSample = useCallback(() => {
    const sample = generateSampleRhsFile();
    void loadContent(sample.content, sample.fileName);
  }, [loadContent]);

  const handleDownloadSample = useCallback(() => {
    const sample = generateSampleRhsFile();
    triggerDownload(sample.content, sample.fileName, "text/plain;charset=utf-8");
  }, []);

  const handleReset = () => {
    setParsed(null);
    setImportedSummary(null);
    setSnapshotMeta(null);
    setShareMeta(null);
    setPendingEncryptedHash(null);
    setSharePasswordInput("");
    setShareUnlockError(null);
    setShareModalOpen(false);
    setExportMenuOpen(false);
    setCodeRefs(null);
    setTarifs(null);
    setErrorMsg(null);
    setShowRawPreview(false);
    clearShareHash();
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // Analyse complète (ou restauration directe depuis un snapshot JSON importé)
  const fullSummary = useMemo(() => {
    if (importedSummary) return importedSummary;
    if (!parsed) return null;
    return auditAndAnalyzeRhs(parsed, { codeRefs, tarifs });
  }, [importedSummary, parsed, codeRefs, tarifs]);

  const filteredStays = useMemo(() => {
    if (!fullSummary) return [];
    const q = searchText.trim().toLowerCase();
    const list = fullSummary.stays.filter((s) => {
      if (hospFilter !== "ALL" && s.typeHosp !== hospFilter) return false;
      if (cmFilter && s.cm !== cmFilter) return false;
      if (gnFilter && s.gn !== gnFilter) return false;
      if (gmeFilter && s.gme !== gmeFilter) return false;
      if (severityFilter !== "ALL" && s.worstSeverity !== severityFilter) return false;
      if (ruleFilter && !s.issues.some((i) => i.ruleId === ruleFilter)) return false;
      if (csarRateFilter !== "ALL") {
        const rate = s.csarActsPerDay ?? 0;
        if (csarRateFilter === "ZERO" && s.csarCount > 0) return false;
        if (csarRateFilter === "LT1" && !(s.csarCount > 0 && rate < 1)) return false;
        if (csarRateFilter === "MID" && !(rate >= 1 && rate <= 1.5)) return false;
        if (csarRateFilter === "HIGH" && !(rate > 1.5)) return false;
      }
      if (intensityFilter && !matchesIntensityFilter(s, intensityFilter)) return false;
      if (avqItemFilter && !matchesAvqItemFilter(s, avqItemFilter)) return false;
      if (avqDeltaFilter && !matchesAvqDeltaFilter(s, avqDeltaFilter)) return false;
      if (weekdayFilter && !matchesWeekdayFilter(s, weekdayFilter)) return false;
      if (q) {
        const hay = `${s.numSejour} ${s.um} ${s.mmp} ${s.ae} ${s.fppc} ${s.gme} ${s.gmt} ${s.das.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      let cmp = 0;
      if (sortField === "severity") cmp = SEVERITY_RANK[a.worstSeverity] - SEVERITY_RANK[b.worstSeverity];
      else if (sortField === "numSejour") cmp = a.numSejour.localeCompare(b.numSejour);
      else if (sortField === "dms") cmp = a.calendarDays - b.calendarDays;
      else if (sortField === "days") cmp = a.presenceDays - b.presenceDays;
      else if (sortField === "avq") cmp = (a.avqPhyLast ?? -1) - (b.avqPhyLast ?? -1);
      else if (sortField === "csar") cmp = (a.csarPointsPerMonFriDay ?? -1) - (b.csarPointsPerMonFriDay ?? -1);
      else if (sortField === "issues") cmp = a.issues.length - b.issues.length;
      if (cmp === 0) cmp = a.numSejour.localeCompare(b.numSejour);
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [
    fullSummary,
    hospFilter,
    cmFilter,
    gnFilter,
    gmeFilter,
    severityFilter,
    ruleFilter,
    csarRateFilter,
    intensityFilter,
    avqItemFilter,
    avqDeltaFilter,
    weekdayFilter,
    searchText,
    sortField,
    sortAsc,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredStays.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedStays = filteredStays.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const cmOptions = useMemo(() => {
    if (!fullSummary) return [];
    return fullSummary.cmDistribution.map((r) => ({ key: r.key, label: r.label }));
  }, [fullSummary]);

  const filteredRules = useMemo(() => {
    if (!fullSummary) return [];
    return fullSummary.quality.byRule.filter((r) =>
      qualitySevFilter === "ALL" ? true : r.severity === qualitySevFilter,
    );
  }, [fullSummary, qualitySevFilter]);

  const hasActiveFilters = Boolean(
    hospFilter !== "ALL" ||
      cmFilter ||
      gnFilter ||
      gmeFilter ||
      severityFilter !== "ALL" ||
      ruleFilter ||
      csarRateFilter !== "ALL" ||
      intensityFilter ||
      avqItemFilter ||
      avqDeltaFilter ||
      weekdayFilter ||
      searchText.trim(),
  );

  const resetFilters = () => {
    setHospFilter("ALL");
    setCmFilter("");
    setGnFilter("");
    setGmeFilter("");
    setSeverityFilter("ALL");
    setRuleFilter("");
    setCsarRateFilter("ALL");
    setIntensityFilter(null);
    setAvqItemFilter(null);
    setAvqDeltaFilter("");
    setWeekdayFilter(null);
    setSearchText("");
    setPage(1);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) setSortAsc((v) => !v);
    else {
      setSortField(field);
      setSortAsc(field === "numSejour" || field === "severity");
    }
    setPage(1);
  };

  // === EMPTY / IMPORT STATE ===
  if (!parsed || !fullSummary) {
    if (pendingEncryptedHash) {
      return (
        <div className="mx-auto max-w-md rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
              <Lock className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Synthèse partagée chiffrée
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Saisissez le mot de passe pour déchiffrer localement (AES-256).
              </p>
            </div>
          </div>

          <form
            className="mt-4 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void handleUnlockShare();
            }}
          >
            <input
              type="password"
              autoFocus
              value={sharePasswordInput}
              onChange={(e) => setSharePasswordInput(e.target.value)}
              placeholder="Mot de passe du lien"
              className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            />
            {shareUnlockError && (
              <p className="text-xs text-rose-700 dark:text-rose-300">{shareUnlockError}</p>
            )}
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={unlockingShare}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950"
              >
                {unlockingShare && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Déverrouiller
              </button>
            </div>
          </form>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        {/* Sub-navigation Dashboard (accessible sans import RHS) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setEmptyTab("import")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                emptyTab === "import"
                  ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              Analyse RHS
            </button>
            <button
              type="button"
              onClick={() => setEmptyTab("formats")}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                emptyTab === "formats"
                  ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Formats
            </button>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            {emptyTab === "import"
              ? "Secteur actif : SMR · MCO, HAD, PSY à venir"
              : "16 classeurs ATIH 2026–2027 (standard, anonymes, Visual)"}
          </span>
        </div>

        {emptyTab === "formats" ? (
          <FormatsHistoryView />
        ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Dashboard qualité &amp; analyse RHS
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Secteur actif : <strong className="text-slate-700 dark:text-slate-200">SMR</strong> (formats RHS ATIH largeur fixe M0D/M1D, exports CSV/TSV &amp; snapshot dashboard <span className="font-mono">.json</span>) · MCO, HAD et PSY prévus ultérieurement.
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400">
              <Lock className="h-3.5 w-3.5" />
              Traitement 100 % local dans le navigateur
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.rhs,.dat,.csv,.tsv,.json,text/plain,text/csv,application/json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFile(file);
            }}
          />

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const file = e.dataTransfer.files?.[0];
              if (file) void handleFile(file);
            }}
            className={`mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-12 text-center transition ${
              dragActive
                ? "border-teal-500 bg-teal-50/60 dark:border-teal-400 dark:bg-teal-950/30"
                : "border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-800/30"
            }`}
          >
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-teal-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-teal-400 dark:ring-slate-700">
              {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Upload className="h-5 w-5" />}
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Déposez un fichier RHS SMR ou un snapshot JSON ici
            </p>
            <p className="mt-1 max-w-lg text-xs text-slate-500 dark:text-slate-400">
              Formats acceptés : <span className="font-mono">.txt</span>, <span className="font-mono">.rhs</span>, <span className="font-mono">.dat</span> (largeur fixe ATIH), <span className="font-mono">.csv</span> / <span className="font-mono">.tsv</span> (séparateur <span className="font-mono">;</span>, tabulation ou virgule) ou <span className="font-mono">.json</span> (snapshot dashboard exporté). Aucune donnée patient n&apos;est envoyée ni stockée.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <Upload className="h-3.5 w-3.5" />
                Choisir un fichier (RHS / JSON)
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <BarChart3 className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
                Charger un jeu d&apos;exemple SMR
              </button>
              <button
                type="button"
                onClick={handleDownloadSample}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-medium text-slate-600 transition hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
              >
                <Download className="h-3.5 w-3.5" />
                Télécharger .txt exemple
              </button>
            </div>

            <label className="mt-4 inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <input
                type="checkbox"
                checked={dictCheckEnabled}
                onChange={(e) => setDictCheckEnabled(e.target.checked)}
                className="accent-teal-600"
              />
              Vérifier les profils SMR / CMA via les référentiels intégrés (envoie uniquement la liste dédupliquée des codes, sans donnée patient)
            </label>
          </div>

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-200">
              {errorMsg}
            </div>
          )}

          {/* Aperçu des contrôles & spécification */}
          <div className="mt-5 grid gap-4 border-t border-slate-200 pt-4 text-xs dark:border-slate-800 md:grid-cols-3">
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">Vérification qualité</p>
              <p className="mt-1 leading-relaxed text-slate-500 dark:text-slate-400">
                Format, dates, doublons de semaines, MMP/FPPC/AE (Z96.6), profils CIM-10 SMR, GN 2303 niv. 2, HTP non A0, AVQ, actes CSAR(R), CMA potentielles.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">Indicateurs DMS &amp; activité</p>
              <p className="mt-1 leading-relaxed text-slate-500 dark:text-slate-400">
                DMS moyenne, médiane, P90 et histogramme (HC vs HTP), présence hebdomadaire, points CSAR/j (lun–ven), évolution AVQ physique/cognitive.
              </p>
            </div>
            <div>
              <p className="font-semibold text-slate-900 dark:text-slate-100">GME, CM &amp; valorisation</p>
              <p className="mt-1 leading-relaxed text-slate-500 dark:text-slate-400">
                Répartition par CM, GN, niveau de lourdeur (GL) et sévérité (GS), estimation DAF/OQN si les codes GMT figurent dans le fichier importé.
              </p>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-200 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowSpec((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              {showSpec ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Spécification du format fixe RHS SMR pris en charge (source : data/input/Formats/2027/standard/formats_smr_2027.xlsx)
            </button>
            <button
              type="button"
              onClick={() => setEmptyTab("formats")}
              className="ml-3 text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400"
            >
              Ouvrir le référentiel des formats →
            </button>

            {showSpec && (
              <div className="mt-3 space-y-2 text-xs">
                <p className="text-slate-600 dark:text-slate-400">
                  Le parseur accepte également tout export <span className="font-mono">CSV/TSV</span> avec en-têtes, en plus des formats ATIH.
                </p>
                <div className="max-h-64 overflow-auto rounded-lg border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-[11px]">
                    <thead className="sticky top-0 bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Champ</th>
                        <th className="px-3 py-2 text-right font-semibold">Pos.</th>
                        <th className="px-3 py-2 text-right font-semibold">Long.</th>
                        <th className="px-3 py-2 font-semibold">Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {SMR_RHS_FIXED_FIELDS.map((f) => (
                        <tr key={f.name} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                          <td className="px-3 py-1.5 font-mono text-slate-800 dark:text-slate-200">{f.name}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">{f.start}</td>
                          <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-500">
                            {f.length > 0 ? f.length : "var."}
                          </td>
                          <td className="px-3 py-1.5 text-slate-600 dark:text-slate-400">{f.label}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
        )}
      </div>
    );
  }

  const jumpToRule = (ruleId: string) => {
    setRuleFilter(ruleId);
    setSeverityFilter("ALL");
    setPage(1);
    setSubView("stays");
  };

  // === LOADED DASHBOARD STATE ===
  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.rhs,.dat,.csv,.tsv,.json,text/plain,text/csv,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void handleFile(file);
        }}
      />

      {/* Top file & action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
          {shareMeta ? (
            <Link2 className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          ) : snapshotMeta ? (
            <FileJson className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          ) : (
            <FileText className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
          )}
          <span className="truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
            {parsed.fileName}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {parsed.sector} · {parsed.detectedVersion} ·{" "}
            <span className="font-mono tabular-nums">{parsed.parsedLines}</span> RHS ·{" "}
            <span className="font-mono tabular-nums">{fullSummary.totalStays}</span> séjours
          </span>
          {shareMeta && (
            <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-400">
              Lien partagé (agrégé{shareMeta.encrypted ? ", chiffré" : ""}) ·{" "}
              {new Date(shareMeta.exportedAt).toLocaleDateString("fr-FR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })}
            </span>
          )}
          {!shareMeta && snapshotMeta && (
            <span className="inline-flex items-center gap-1 text-[11px] text-teal-700 dark:text-teal-400">
              Snapshot JSON · exporté le{" "}
              {new Date(snapshotMeta.exportedAt).toLocaleDateString("fr-FR", {
                day: "2-digit",
                month: "2-digit",
                year: "numeric",
              })}
              {snapshotMeta.hasCodeRefs ? " · CIM/CMA vérifiés" : ""}
            </span>
          )}
          {!shareMeta && !snapshotMeta && validatingCodes && (
            <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
              <Loader2 className="h-3 w-3 animate-spin" />
              Contrôle CIM/CMA…
            </span>
          )}
          {!shareMeta && !snapshotMeta && !validatingCodes && codeRefs && (
            <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-3 w-3" />
              Référentiels CIM/CMA vérifiés
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShareModalOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-teal-700 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <Share2 className="h-3.5 w-3.5" />
            Partager
          </button>

          <div ref={exportMenuRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={exportMenuOpen}
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-3.5 w-3.5" />
              Exporter
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${exportMenuOpen ? "rotate-180" : ""}`} />
            </button>

            {exportMenuOpen && (
              <div
                role="menu"
                className="absolute right-0 z-30 mt-1.5 w-80 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900"
              >
                <label className="mb-1 flex cursor-pointer items-center gap-2 rounded-lg bg-slate-50 px-2.5 py-2 text-[11.5px] font-medium text-slate-700 transition hover:bg-slate-100 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-800">
                  <input
                    type="checkbox"
                    checked={anonymizeHtml}
                    onChange={(e) => setAnonymizeHtml(e.target.checked)}
                    className="accent-teal-600"
                  />
                  <span>Anonymiser les n° de séjour (HTML)</span>
                </label>

                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const html = buildInteractiveDashboardHtmlReport(parsed, fullSummary, {
                      anonymize: anonymizeHtml,
                    });
                    triggerDownload(
                      html,
                      getExportFileName(
                        parsed.fileName,
                        anonymizeHtml ? "html-interactive-anon" : "html-interactive",
                      ),
                      "text/html;charset=utf-8",
                    );
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <BarChart3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                  <span>
                    <span className="block font-semibold text-slate-900 dark:text-slate-100">
                      Rapport HTML interactif (.html)
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Onglets, filtres, tris, infobulles &amp; mode sombre
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const html = buildDashboardHtmlReport(parsed, fullSummary, {
                      anonymize: anonymizeHtml,
                    });
                    triggerDownload(
                      html,
                      getExportFileName(parsed.fileName, anonymizeHtml ? "html-anon" : "html"),
                      "text/html;charset=utf-8",
                    );
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FileCode2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    <span className="block font-semibold text-slate-900 dark:text-slate-100">
                      Rapport HTML statique / PDF (.html)
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Sans JS, CSP stricte &amp; prêt à imprimer
                    </span>
                  </span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    const json = buildDashboardSnapshotJson(parsed, fullSummary, {
                      hasCodeRefs: Boolean(codeRefs || snapshotMeta?.hasCodeRefs),
                    });
                    triggerDownload(json, getExportFileName(parsed.fileName, "json"), "application/json;charset=utf-8");
                    setExportMenuOpen(false);
                  }}
                  className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <FileJson className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-600 dark:text-sky-400" />
                  <span>
                    <span className="block font-semibold text-slate-900 dark:text-slate-100">
                      Snapshot dashboard (.json)
                    </span>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Réimportable à l&apos;identique ici
                    </span>
                  </span>
                </button>

                {!shareMeta && (
                  <>
                    <div className="my-1 border-t border-slate-200 dark:border-slate-800" />

                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        triggerDownload(buildStaysCsv(filteredStays), getExportFileName(parsed.fileName, "stays-csv"));
                        setExportMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      Synthèse séjours (.csv)
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        triggerDownload(buildIssuesCsv(fullSummary.issues), getExportFileName(parsed.fileName, "issues-csv"));
                        setExportMenuOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                      Anomalies qualité (.csv)
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            {shareMeta ? "Fermer le lien" : "Changer de fichier"}
          </button>
        </div>
      </div>

      {/* Warnings (if malformed lines or header fallbacks) */}
      {parsed.warnings.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-2.5 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              {parsed.warnings.map((w, i) => (
                <p key={i}>{w}</p>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setShowRawPreview((v) => !v)}
              className="whitespace-nowrap font-semibold underline underline-offset-2"
            >
              {showRawPreview ? "Masquer l'aperçu brut" : "Aperçu lignes brutes"}
            </button>
          </div>
          {showRawPreview && (
            <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-[10px] leading-relaxed text-slate-100">
              {parsed.sampleRawLines.join("\n")}
            </pre>
          )}
        </div>
      )}

      {/* Sub-navigation & KPI strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
          {(
            shareMeta
              ? ([
                  ["overview", "Synthèse & Analytics", BarChart3],
                  ["clinical", "AVQ & Clinique", Activity],
                  ["quality", `Qualité du codage (${fullSummary.quality.totalIssues})`, ShieldAlert],
                  ["formats", "Formats", FileSpreadsheet],
                ] as const)
              : ([
                  ["overview", "Synthèse & Analytics", BarChart3],
                  ["clinical", "AVQ & Clinique", Activity],
                  ["quality", `Qualité du codage (${fullSummary.quality.totalIssues})`, ShieldAlert],
                  ["ongoing", `En cours (${fullSummary.inProgressStays})`, Clock],
                  ["stays", `Séjours (${filteredStays.length})`, FileText],
                  ["formats", "Formats", FileSpreadsheet],
                ] as const)
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSubView(key)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subView === key
                  ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                  : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
          <Lock className="h-3 w-3" />
          {shareMeta
            ? "Synthèse agrégée · aucune donnée patient incluse"
            : "Mémoire locale uniquement · non sauvegardé"}
        </span>
      </div>

      {/* === SUB-VIEW 1: OVERVIEW & ANALYTICS === */}
      {subView === "overview" && (
        <div className="space-y-4">
          {/* KPI Strip — flat single-elevation hairline-divided metrics */}
          <div className="grid grid-cols-2 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
            {(
              [
                {
                  metric: "kpiStays" as const,
                  title: "Séjours",
                  tooltip: "Explorer l'évolution temporelle des séjours actifs",
                  enabled: !shareMeta && fullSummary.stays.length > 0,
                  value: String(fullSummary.totalStays),
                  valueClass: "text-2xl text-slate-900 dark:text-slate-100",
                  sub: `${fullSummary.hcStays} HC · ${fullSummary.htpStays} HTP${
                    fullSummary.inProgressStays > 0 ? ` · ${fullSummary.inProgressStays} en cours` : ""
                  }`,
                },
                {
                  metric: "kpiDays" as const,
                  title: "RHS & Journées",
                  tooltip: "Explorer l'évolution temporelle des RHS et journées",
                  enabled: !shareMeta && fullSummary.stays.length > 0,
                  value: fullSummary.totalPresenceDays.toLocaleString("fr-FR"),
                  valueClass: "text-2xl text-slate-900 dark:text-slate-100",
                  sub: `${fullSummary.totalRhs} RHS · ${fullSummary.totalMonFriDays} j lun–ven`,
                },
                {
                  metric: "dms" as const,
                  title: "DMS (terminés)",
                  tooltip: "Explorer l'évolution temporelle de la DMS des séjours terminés (sorties)",
                  enabled: !shareMeta && fullSummary.stays.length > 0 && fullSummary.dms.overall.count > 0,
                  value:
                    fullSummary.dms.overall.count > 0 ? (
                      <>
                        {fullSummary.dms.overall.mean.toLocaleString("fr-FR")}{" "}
                        <span className="text-sm font-normal text-slate-500">j</span>
                      </>
                    ) : (
                      "—"
                    ),
                  valueClass: "text-2xl text-slate-900 dark:text-slate-100",
                  sub:
                    fullSummary.dms.overall.count > 0
                      ? `Méd. ${fullSummary.dms.overall.median.toLocaleString("fr-FR")} j · ${fullSummary.dms.overall.count} sorties`
                      : "Aucun séjour terminé",
                },
                {
                  metric: "kpiQuality" as const,
                  title: "Qualité du codage",
                  tooltip: "Explorer l'évolution temporelle des anomalies",
                  enabled: !shareMeta && fullSummary.stays.length > 0,
                  value: String(fullSummary.quality.criticalCount),
                  valueClass: "text-2xl text-rose-600 dark:text-rose-400",
                  sub: `critiques · ${fullSummary.quality.alertCount} alertes · ${fullSummary.quality.infoCount} info`,
                },
                {
                  metric: "kpiCsar" as const,
                  title: "Points CSAR / j",
                  tooltip: "Explorer l'évolution temporelle des points CSAR/j",
                  enabled: !shareMeta && fullSummary.stays.length > 0,
                  value:
                    fullSummary.avgCsarPointsPerMonFriDay !== null
                      ? fullSummary.avgCsarPointsPerMonFriDay.toLocaleString("fr-FR")
                      : "—",
                  valueClass: "text-2xl text-slate-900 dark:text-slate-100",
                  sub: `${fullSummary.totalCsarActs} actes (${fullSummary.avgCsarActsPerStay.toLocaleString("fr-FR")}/séj.)`,
                },
                {
                  metric: "kpiValorisation" as const,
                  title: "Valorisation ind.",
                  tooltip: "Explorer l'évolution temporelle de la valorisation indicative",
                  enabled: !shareMeta && fullSummary.stays.length > 0 && Boolean(fullSummary.valorisation),
                  value: fullSummary.valorisation ? formatEuro(fullSummary.valorisation.totalDaf) : "—",
                  valueClass: "text-xl text-teal-700 dark:text-teal-300",
                  sub: fullSummary.valorisation
                    ? `DAF · ${fullSummary.valorisation.pricedStays} séj. (OQN ${formatEuro(fullSummary.valorisation.totalOqn)})`
                    : "GMT absent du fichier",
                },
              ]
            ).map((kpi) => {
              const content = (
                <>
                  <div className="flex items-center justify-between gap-1.5">
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {kpi.title}
                    </p>
                    {kpi.enabled && (
                      <TrendingUp className="h-3 w-3 shrink-0 text-slate-300 transition group-hover:text-teal-600 dark:text-slate-600 dark:group-hover:text-teal-400" />
                    )}
                  </div>
                  <p className={`mt-1 font-mono font-bold tabular-nums ${kpi.valueClass}`}>
                    {kpi.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    {kpi.sub}
                  </p>
                </>
              );

              if (!kpi.enabled) {
                return (
                  <div key={kpi.metric} className="p-4">
                    {content}
                  </div>
                );
              }

              return (
                <button
                  key={kpi.metric}
                  type="button"
                  onClick={() => setTemporalMetric(kpi.metric)}
                  title={kpi.tooltip}
                  className="group p-4 text-left transition hover:bg-slate-50/90 focus:outline-none focus-visible:bg-teal-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 dark:hover:bg-slate-800/50 dark:focus-visible:bg-teal-950/30"
                >
                  {content}
                </button>
              );
            })}
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-7">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Distribution de la durée de séjour (DMS)
                </h3>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                    HC : {fullSummary.dms.hc.mean.toLocaleString("fr-FR")} j (méd. {fullSummary.dms.hc.median.toLocaleString("fr-FR")}) · HTP : {fullSummary.dms.htp.mean.toLocaleString("fr-FR")} j
                  </span>
                  {!shareMeta && fullSummary.stays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTemporalMetric("dms")}
                      title="Explorer l'évolution temporelle de la DMS"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Évolution
                    </button>
                  )}
                </div>
              </div>
              <DmsHistogramChart
                data={fullSummary.dmsHistogram}
                hcMean={fullSummary.dms.hc.mean}
                htpMean={fullSummary.dms.htp.mean}
              />
            </div>

            <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Conformité des séjours
                </h3>
                <div className="flex items-center gap-2">
                  {!shareMeta && fullSummary.stays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTemporalMetric("conformity")}
                      title="Explorer l'évolution temporelle de la conformité"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Évolution
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubView("quality")}
                    className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400"
                  >
                    Voir l&apos;audit →
                  </button>
                </div>
              </div>
              <div className="flex flex-1 items-center justify-center py-2">
                <SeverityRingChart
                  clean={fullSummary.quality.cleanStays}
                  infoOnly={fullSummary.quality.infoOnlyStays}
                  alertOnly={fullSummary.quality.alertOnlyStays}
                  critical={fullSummary.quality.criticalStays}
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Activité hebdomadaire (journées de présence)
                </h3>
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {fullSummary.weeklyActivity.length} semaines
                </span>
              </div>
              <WeeklyActivityChart data={fullSummary.weeklyActivity} />
            </div>

            <div className="grid gap-4 lg:col-span-6 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Lourdeur (GL)
                  </h3>
                  {!shareMeta && fullSummary.stays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTemporalMetric("gl")}
                      title="Explorer l'évolution temporelle de la lourdeur (GL)"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Évolution
                    </button>
                  )}
                </div>
                <DistributionBarList
                  rows={fullSummary.glDistribution}
                  barClassName="bg-teal-600 dark:bg-teal-500"
                />
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Sévérité (GS)
                  </h3>
                  {!shareMeta && fullSummary.stays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTemporalMetric("gs")}
                      title="Explorer l'évolution temporelle de la sévérité (GS)"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Évolution
                    </button>
                  )}
                </div>
                <DistributionBarList
                  rows={fullSummary.gsDistribution}
                  barClassName="bg-amber-500 dark:bg-amber-400"
                />
              </div>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Top Groupes Nosologiques (GN)
                </h3>
                {!shareMeta && fullSummary.stays.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTemporalMetric("gn")}
                    title="Explorer l'évolution temporelle des GN"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                  >
                    <TrendingUp className="h-3 w-3" />
                    Évolution
                  </button>
                )}
              </div>
              <DistributionBarList
                rows={fullSummary.gnDistribution.slice(0, 8)}
                activeKey={gnFilter}
                showDms
                barClassName="bg-slate-700 dark:bg-slate-400"
                onSelect={
                  shareMeta
                    ? undefined
                    : (key) => {
                        setGnFilter(key);
                        setPage(1);
                        if (key) setSubView("stays");
                      }
                }
              />
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Principales catégories majeures (CM)
                </h3>
                <div className="flex items-center gap-2">
                  {!shareMeta && (
                    <span className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:inline">
                      Cliquer pour filtrer
                    </span>
                  )}
                  {!shareMeta && fullSummary.stays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTemporalMetric("cm")}
                      title="Explorer l'évolution temporelle des CM"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Évolution
                    </button>
                  )}
                </div>
              </div>
              <DistributionBarList
                rows={fullSummary.cmDistribution.slice(0, 7)}
                activeKey={cmFilter}
                showDms
                onSelect={
                  shareMeta
                    ? undefined
                    : (key) => {
                        setCmFilter(key);
                        setPage(1);
                        if (key) setSubView("stays");
                      }
                }
              />
            </div>
          </div>

          {fullSummary.hasGmeData && (fullSummary.gmeDistribution?.length || 0) > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Top Groupes Médico-Économiques (GME)
                  </h3>
                  <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    {fullSummary.gmeDistribution!.length} GME distinct(s)
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {!shareMeta && (
                    <span className="hidden text-[11px] text-slate-500 dark:text-slate-400 sm:inline">
                      Cliquer pour filtrer
                    </span>
                  )}
                  {!shareMeta && fullSummary.stays.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTemporalMetric("gme")}
                      title="Explorer l'évolution temporelle des GME"
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition hover:border-teal-300 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:text-teal-300"
                    >
                      <TrendingUp className="h-3 w-3" />
                      Évolution
                    </button>
                  )}
                </div>
              </div>
              <DistributionBarList
                rows={fullSummary.gmeDistribution!.slice(0, 10)}
                activeKey={gmeFilter}
                showDms
                barClassName="bg-teal-600 dark:bg-teal-500"
                onSelect={
                  shareMeta
                    ? undefined
                    : (key) => {
                        setGmeFilter(key);
                        setPage(1);
                        if (key) setSubView("stays");
                      }
                }
              />
            </div>
          )}
        </div>
      )}

      {/* === SUB-VIEW 2: QUALITÉ DU CODAGE === */}
      {subView === "quality" && (
        <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Audit qualité du codage SMR
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {fullSummary.quality.totalIssues} anomalie(s) détectée(s) sur {fullSummary.totalStays - fullSummary.quality.cleanStays} séjour(s)
              </p>
            </div>
            <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-0.5 text-xs dark:bg-slate-800">
              {(
                [
                  ["ALL", `Toutes (${fullSummary.quality.byRule.length})`],
                  ["critique", `Critiques (${fullSummary.quality.byRule.filter((r) => r.severity === "critique").length})`],
                  ["alerte", `Alertes (${fullSummary.quality.byRule.filter((r) => r.severity === "alerte").length})`],
                  ["info", `Info (${fullSummary.quality.byRule.filter((r) => r.severity === "info").length})`],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setQualitySevFilter(k)}
                  className={`whitespace-nowrap rounded-md px-2.5 py-1 font-medium transition ${
                    qualitySevFilter === k
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {filteredRules.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucune anomalie pour ce niveau de gravité.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRules.map((rule) => (
                <div
                  key={rule.ruleId}
                  className="flex flex-col justify-between gap-3 px-4 py-3.5 transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityLabel severity={rule.severity} />
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {rule.label}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rule.category}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {rule.description}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-4">
                    <div className="text-right font-mono text-xs tabular-nums">
                      <p className="font-bold text-slate-900 dark:text-slate-100">
                        {rule.stayCount} séj.
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rule.count} occurrence(s)
                      </p>
                    </div>
                    {!shareMeta && (
                      <button
                        type="button"
                        onClick={() => jumpToRule(rule.ruleId)}
                        className="whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-teal-300 dark:hover:bg-slate-700"
                      >
                        Voir les séjours
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* === SUB-VIEW 2B: AVQ & CLINIQUE === */}
      {subView === "clinical" && (
        <RhsClinicalAnalysisView
          summary={fullSummary}
          isShareView={Boolean(shareMeta)}
          onFilterCode={(code) => {
            setHospFilter("ALL");
            setIntensityFilter(null);
            setAvqItemFilter(null);
            setAvqDeltaFilter("");
            setWeekdayFilter(null);
            setRuleFilter("");
            setSearchText(code);
            setPage(1);
            setSubView("stays");
          }}
          onFilterRule={jumpToRule}
          onFilterIntensity={(f) => {
            setHospFilter("ALL");
            setAvqItemFilter(null);
            setAvqDeltaFilter("");
            setWeekdayFilter(null);
            setRuleFilter("");
            setSearchText("");
            setIntensityFilter(f);
            setPage(1);
            setSubView("stays");
          }}
          onFilterAvqItem={(f) => {
            setHospFilter("ALL");
            setIntensityFilter(null);
            setAvqDeltaFilter("");
            setWeekdayFilter(null);
            setRuleFilter("");
            setSearchText("");
            setAvqItemFilter(f);
            setPage(1);
            setSubView("stays");
          }}
          onFilterAvqDelta={(f) => {
            setHospFilter("ALL");
            setIntensityFilter(null);
            setAvqItemFilter(null);
            setWeekdayFilter(null);
            setRuleFilter("");
            setSearchText("");
            setAvqDeltaFilter(f);
            setPage(1);
            setSubView("stays");
          }}
          onFilterWeekday={(f) => {
            setHospFilter("ALL");
            setIntensityFilter(null);
            setAvqItemFilter(null);
            setAvqDeltaFilter("");
            setRuleFilter("");
            setSearchText("");
            setWeekdayFilter(f);
            setPage(1);
            setSubView("stays");
          }}
          onOpenTemporal={
            !shareMeta && fullSummary.stays.length > 0
              ? (metric) => setTemporalMetric(metric)
              : undefined
          }
        />
      )}

      {/* === SUB-VIEW 3: TABLE DES SÉJOURS === */}
      {subView === "stays" && (
        <div className="space-y-3">
          {/* Filter bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
            <div className="relative min-w-[200px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                value={searchText}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setPage(1);
                }}
                placeholder="Filtrer par n° séjour, UM, MMP, AE, GME, DAS…"
                className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              />
            </div>

            <select
              value={hospFilter}
              onChange={(e) => {
                setHospFilter(e.target.value as "ALL" | "HC" | "HTP");
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Tous modes</option>
              <option value="HC">HC uniquement</option>
              <option value="HTP">HTP uniquement</option>
            </select>

            <select
              value={cmFilter}
              onChange={(e) => {
                setCmFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="">Toutes CM</option>
              {cmOptions.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.label}
                </option>
              ))}
            </select>

            <select
              value={severityFilter}
              onChange={(e) => {
                setSeverityFilter(e.target.value as "ALL" | IssueSeverity | "ok");
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Tous statuts</option>
              <option value="critique">Critiques</option>
              <option value="alerte">Alertes</option>
              <option value="info">Info</option>
              <option value="ok">Conformes</option>
            </select>

            <select
              value={csarRateFilter}
              onChange={(e) => {
                setCsarRateFilter(e.target.value as "ALL" | "ZERO" | "LT1" | "MID" | "HIGH");
                setPage(1);
              }}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="ALL">Tous CSAR / j</option>
              <option value="ZERO">0 acte CSAR</option>
              <option value="LT1">&lt; 1 acte / j</option>
              <option value="MID">1 – 1,5 actes / j</option>
              <option value="HIGH">&gt; 1,5 actes / j</option>
            </select>

            {gmeFilter && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                GME : <span className="font-mono">{gmeFilter}</span>
                <button
                  type="button"
                  onClick={() => {
                    setGmeFilter("");
                    setPage(1);
                  }}
                  aria-label={`Retirer le filtre GME ${gmeFilter}`}
                  className="ml-0.5 rounded-xs p-0.5 text-teal-700 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-900/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {ruleFilter && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                Règle : {ruleFilter}
                <button
                  type="button"
                  onClick={() => {
                    setRuleFilter("");
                    setPage(1);
                  }}
                  aria-label={`Retirer le filtre règle ${ruleFilter}`}
                  className="ml-0.5 rounded-xs p-0.5 text-teal-700 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-900/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {intensityFilter && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                Intensité {intensityFilter.mode} : {intensityFilter.code}
                <button
                  type="button"
                  onClick={() => {
                    setIntensityFilter(null);
                    setPage(1);
                  }}
                  aria-label={`Retirer le filtre intensité ${intensityFilter.mode} ${intensityFilter.code}`}
                  className="ml-0.5 rounded-xs p-0.5 text-teal-700 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-900/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {avqItemFilter && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {AVQ_ITEM_LABELS[avqItemFilter.key]} = {avqItemFilter.score}
                <button
                  type="button"
                  onClick={() => {
                    setAvqItemFilter(null);
                    setPage(1);
                  }}
                  aria-label={`Retirer le filtre ${AVQ_ITEM_LABELS[avqItemFilter.key]} score ${avqItemFilter.score}`}
                  className="ml-0.5 rounded-xs p-0.5 text-teal-700 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-900/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {avqDeltaFilter && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {formatAvqDeltaLabel(avqDeltaFilter)}
                <button
                  type="button"
                  onClick={() => {
                    setAvqDeltaFilter("");
                    setPage(1);
                  }}
                  aria-label="Retirer le filtre évolution AVQ"
                  className="ml-0.5 rounded-xs p-0.5 text-teal-700 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-900/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {weekdayFilter && (
              <span className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {formatWeekdayFilterLabel(weekdayFilter)}
                <button
                  type="button"
                  onClick={() => {
                    setWeekdayFilter(null);
                    setPage(1);
                  }}
                  aria-label={`Retirer le filtre ${formatWeekdayFilterLabel(weekdayFilter)}`}
                  className="ml-0.5 rounded-xs p-0.5 text-teal-700 hover:bg-teal-100 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-900/70"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            )}

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-900 hover:underline dark:text-slate-400 dark:hover:text-slate-100"
              >
                Réinitialiser
              </button>
            )}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300">
                  <tr>
                    <th className="w-8 px-3 py-2.5" />
                    <th className="cursor-pointer px-3 py-2.5" onClick={() => toggleSort("numSejour")}>
                      Séjour / UM
                    </th>
                    <th className="px-3 py-2.5">Mode</th>
                    <th className="px-3 py-2.5">Dates</th>
                    <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort("dms")}>
                      DMS (j)
                    </th>
                    <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort("days")}>
                      Prés.
                    </th>
                    <th className="px-3 py-2.5">FPPC / MMP / AE</th>
                    <th className="px-3 py-2.5">GME / GMT</th>
                    <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort("avq")}>
                      AVQ
                    </th>
                    <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort("csar")}>
                      CSAR / j
                    </th>
                    <th className="cursor-pointer px-3 py-2.5 text-right" onClick={() => toggleSort("severity")}>
                      Statut
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {pagedStays.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                        Aucun séjour ne correspond aux filtres sélectionnés.
                      </td>
                    </tr>
                  ) : (
                    pagedStays.map((s) => (
                      <StayRow
                        key={s.numSejour}
                        stay={s}
                        codeRefs={codeRefs}
                        expanded={expandedStay === s.numSejour}
                        onToggle={() =>
                          setExpandedStay((prev) => (prev === s.numSejour ? null : s.numSejour))
                        }
                      />
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
                <span className="tabular-nums">
                  {filteredStays.length} séjour(s) · page {safePage} / {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                  >
                    Préc.
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="rounded-lg border border-slate-200 px-2.5 py-1 font-medium text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:text-slate-200"
                  >
                    Suiv.
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {subView === "ongoing" && !shareMeta && (
        <RhsOngoingTab
          summary={fullSummary}
          codeRefs={codeRefs}
          onOpenStay={(numSejour) => {
            resetFilters();
            setSearchText(numSejour);
            setExpandedStay(numSejour);
            setPage(1);
            setSubView("stays");
          }}
        />
      )}

      {subView === "formats" && <FormatsHistoryView />}

      <RhsShareModal
        open={shareModalOpen}
        onClose={() => setShareModalOpen(false)}
        parsed={parsed}
        summary={fullSummary}
      />

      {temporalMetric && !shareMeta && fullSummary.stays.length > 0 && (
        <RhsTemporalModal
          metric={temporalMetric}
          stays={fullSummary.stays}
          codeRefs={codeRefs}
          onClose={() => setTemporalMetric(null)}
        />
      )}
    </div>
  );
}

function StayRow({
  stay,
  codeRefs,
  expanded,
  onToggle,
}: {
  stay: RhsStay;
  codeRefs: RhsCodeRefMap | null;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <>
      <tr
        onClick={onToggle}
        className="cursor-pointer transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
      >
        <td className="px-3 py-2.5 text-slate-400">
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </td>
        <td className="px-3 py-2.5">
          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
            {stay.numSejour}
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400">
            {stay.um || "—"} {stay.age !== null ? `· ${stay.age} ans` : ""}
          </div>
        </td>
        <td className="px-3 py-2.5 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300">
          {stay.typeHosp}
        </td>
        <td className="px-3 py-2.5 font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
          <div>{formatDateFr(stay.entryDate)}</div>
          <div className="text-slate-400">
            {stay.inProgress ? "en cours" : formatDateFr(stay.exitDate)}
          </div>
        </td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100">
          {stay.calendarDays}
        </td>
        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
          {stay.presenceDays}
          <span className="text-slate-400"> ({stay.weekCount} s.)</span>
        </td>
        <td className="px-3 py-2.5 font-mono text-[11px] text-slate-700 dark:text-slate-300">
          <span className="text-slate-500">{stay.fppc || "—"}</span>
          {" / "}
          <strong className="text-slate-900 dark:text-slate-100">{stay.mmp || "—"}</strong>
          {stay.ae ? <span className="text-slate-500"> / {stay.ae}</span> : null}
        </td>
        <td className="px-3 py-2.5 font-mono text-[11px]">
          <div className="font-semibold text-teal-700 dark:text-teal-300">{stay.gme || "—"}</div>
          {stay.gmt && <div className="text-slate-400">GMT {stay.gmt}</div>}
        </td>
        <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
          {stay.avqPhyLast !== null ? (
            <>
              {stay.avqPhyFirst}→{stay.avqPhyLast}
              {stay.avqCogLast !== null ? <span className="text-slate-400"> / {stay.avqCogLast}</span> : null}
            </>
          ) : (
            "—"
          )}
        </td>
        <td className="px-3 py-2.5 text-right font-mono text-[11px] tabular-nums text-slate-700 dark:text-slate-300">
          {stay.csarPointsPerMonFriDay !== null ? stay.csarPointsPerMonFriDay.toLocaleString("fr-FR") : "—"}
        </td>
        <td className="px-3 py-2.5 text-right">
          <SeverityLabel severity={stay.worstSeverity} />
        </td>
      </tr>

      {expanded && (
        <tr className="bg-slate-50/70 dark:bg-slate-950/60">
          <td colSpan={11} className="px-6 py-4">
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-7">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Détail hebdomadaire ({stay.records.length} RHS)
                </p>
                <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
                  <table className="w-full text-left text-[11px]">
                    <thead className="border-b border-slate-100 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/60">
                      <tr>
                        <th className="px-3 py-1.5 font-semibold">Semaine</th>
                        <th className="px-3 py-1.5 font-semibold">Présence L→D</th>
                        <th className="px-3 py-1.5 font-semibold">MMP</th>
                        {stay.records.some((r) => r.gme) && (
                          <th className="px-3 py-1.5 font-semibold">GME</th>
                        )}
                        <th className="px-3 py-1.5 text-right font-semibold">AVQ phy/cog</th>
                        <th className="px-3 py-1.5 text-right font-semibold">CSAR (pts)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {stay.records.map((r, i) => {
                        const pts = r.csarActs.reduce((acc, a) => acc + a.points, 0);
                        return (
                          <tr key={`${r.numSemaine}-${i}`}>
                            <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                              {r.numSemaine || "—"}
                            </td>
                            <td className="px-3 py-1.5">
                              <PresenceDots presence={r.presence} />
                            </td>
                            <td className="px-3 py-1.5 font-mono text-slate-800 dark:text-slate-200">
                              {r.mmp || "—"}
                            </td>
                            {stay.records.some((rec) => rec.gme) && (
                              <td className="px-3 py-1.5 font-mono text-slate-700 dark:text-slate-300">
                                {r.gme || "—"}
                              </td>
                            )}
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {r.avqPhy ?? "—"} / {r.avqCog ?? "—"}
                            </td>
                            <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {r.csarActs.length} ({Math.round(pts * 10) / 10})
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {stay.das.length > 0 && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400">
                    <strong className="text-slate-800 dark:text-slate-200">DAS ({stay.das.length}) :</strong>{" "}
                    <span className="font-mono">{stay.das.join(", ")}</span>
                  </p>
                )}

                {stay.ccamCodes.length > 0 && (
                  <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-400">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">
                      Actes CCAM ({stay.ccamCodes.length}) :
                    </p>
                    <ul className="space-y-1">
                      {stay.ccamCodes.map((code) => {
                        const code7 = code.slice(0, 7).toUpperCase();
                        const label2026 = codeRefs?.ccamLabels?.[code7];
                        const isCma = Boolean(codeRefs?.cmaCcam?.[code7]);
                        const isMissing = Boolean(codeRefs?.ccamLabels && !label2026);
                        return (
                          <li
                            key={code}
                            className="flex flex-wrap items-baseline gap-1.5 rounded-md border border-slate-200/80 bg-white/80 px-2 py-1 dark:border-slate-800 dark:bg-slate-900/80"
                          >
                            <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                              {code}
                            </span>
                            {isCma && (
                              <span className="rounded bg-rose-100 px-1 py-0.5 text-[9px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                                CMA
                              </span>
                            )}
                            {isMissing && (
                              <span className="rounded bg-amber-100 px-1 py-0.5 text-[9px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                                Absent CCAM 2026
                              </span>
                            )}
                            {label2026 && (
                              <span className="text-slate-600 dark:text-slate-300">{label2026}</span>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>

              <div className="space-y-2 lg:col-span-5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Contrôles qualité ({stay.issues.length})
                </p>
                {stay.issues.length === 0 ? (
                  <p className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3 py-2.5 text-xs text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                    Aucune anomalie détectée sur ce séjour.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {stay.issues.map((iss) => (
                      <div
                        key={iss.id}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <SeverityLabel severity={iss.severity} />
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {iss.ruleLabel}
                          </span>
                        </div>
                        <p className="mt-1 text-slate-600 dark:text-slate-300">{iss.message}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {iss.recommendation}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </td>
        </tr>
      )}
    </>
  );
}
