import type {
  DistributionRow,
  IssueSeverity,
  ParsedFileFormat,
  PmsiSector,
  RhsDashboardSummary,
  RhsParseResult,
  RhsStay,
  WeeklyActivityPoint,
} from "./rhsTypes";

export const RHS_SNAPSHOT_SCHEMA = "outil-dim-rhs-snapshot" as const;
export const RHS_SNAPSHOT_VERSION = 1 as const;

export interface RhsSnapshotSource {
  fileName: string;
  sector: PmsiSector;
  format: ParsedFileFormat;
  detectedVersion: string;
  encodingHint: string;
  totalLines: number;
  parsedLines: number;
  malformedLines: number;
  warnings: string[];
  sampleRawLines?: string[];
}

export interface RhsDashboardSnapshot {
  schema: typeof RHS_SNAPSHOT_SCHEMA;
  version: typeof RHS_SNAPSHOT_VERSION;
  exportedAt: string;
  source: RhsSnapshotSource;
  hasCodeRefs: boolean;
  summary: RhsDashboardSummary;
}

export function escapeHtml(raw: string | number | null | undefined): string {
  const s = raw === null || raw === undefined ? "" : String(raw);
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fmtFr(n: number | null | undefined, fallback = "—"): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return fallback;
  return n.toLocaleString("fr-FR");
}

function fmtDateFr(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "—";
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
}

function fmtDateTimeFr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function safeFileSlug(name: string): string {
  const base = name.replace(/\.[^.]+$/, "");
  return base.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "rhs";
}

export function getExportFileName(
  sourceName: string,
  kind:
    | "html"
    | "html-anon"
    | "html-interactive"
    | "html-interactive-anon"
    | "json"
    | "stays-csv"
    | "issues-csv",
): string {
  const slug = safeFileSlug(sourceName);
  if (kind === "html-interactive") return `rapport_rhs_${slug}_interactif.html`;
  if (kind === "html-interactive-anon") return `rapport_rhs_${slug}_interactif_anonymise.html`;
  if (kind === "html") return `rapport_rhs_${slug}.html`;
  if (kind === "html-anon") return `rapport_rhs_${slug}_anonymise.html`;
  if (kind === "json") return `snapshot_dashboard_${slug}.json`;
  if (kind === "stays-csv") return `synthese_sejours_${slug}.csv`;
  return `anomalies_rhs_${slug}.csv`;
}

/**
 * Construit un snapshot JSON compact (sans lignes brutes `rawLine`)
 * permettant de réimporter le dashboard à l'identique dans l'application.
 */
export function buildDashboardSnapshotJson(
  parsed: Pick<
    RhsParseResult,
    | "fileName"
    | "sector"
    | "format"
    | "detectedVersion"
    | "encodingHint"
    | "totalLines"
    | "parsedLines"
    | "malformedLines"
    | "warnings"
  >,
  summary: RhsDashboardSummary,
  options?: { hasCodeRefs?: boolean; exportedAt?: string },
): string {
  const compactStays: RhsStay[] = summary.stays.map((s) => ({
    ...s,
    records: s.records.map((r) => ({
      ...r,
      rawLine: "", // évite de dupliquer les lignes brutes dans le snapshot JSON
    })),
  }));

  const snapshot: RhsDashboardSnapshot = {
    schema: RHS_SNAPSHOT_SCHEMA,
    version: RHS_SNAPSHOT_VERSION,
    exportedAt: options?.exportedAt || new Date().toISOString(),
    source: {
      fileName: parsed.fileName,
      sector: parsed.sector,
      format: parsed.format,
      detectedVersion: parsed.detectedVersion,
      encodingHint: parsed.encodingHint,
      totalLines: parsed.totalLines,
      parsedLines: parsed.parsedLines,
      malformedLines: parsed.malformedLines,
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings : [],
    },
    hasCodeRefs: Boolean(options?.hasCodeRefs),
    summary: {
      ...summary,
      stays: compactStays,
    },
  };

  return JSON.stringify(snapshot, null, 2);
}

export type SnapshotParseOutcome =
  | { ok: true; snapshot: RhsDashboardSnapshot }
  | { ok: false; error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Valide strictement la structure d'un fichier JSON de snapshot avant restauration.
 */
export function parseDashboardSnapshotJson(rawText: string): SnapshotParseOutcome {
  let data: unknown;
  try {
    data = JSON.parse(rawText.replace(/^\uFEFF/, ""));
  } catch {
    return { ok: false, error: "Le fichier JSON est invalide ou corrompu." };
  }

  if (!isRecord(data)) {
    return { ok: false, error: "Format de snapshot non reconnu (objet JSON attendu)." };
  }

  if (data.schema !== RHS_SNAPSHOT_SCHEMA) {
    return {
      ok: false,
      error: "Ce fichier JSON n’est pas un snapshot exporté depuis le Dashboard RHS.",
    };
  }

  if (data.version !== RHS_SNAPSHOT_VERSION) {
    return {
      ok: false,
      error: `Version de snapshot non prise en charge (${String(data.version)}).`,
    };
  }

  const src = data.source;
  const sum = data.summary;
  if (!isRecord(src) || typeof src.fileName !== "string" || !isRecord(sum)) {
    return { ok: false, error: "Snapshot incomplet : métadonnées ou synthèse manquantes." };
  }

  if (
    typeof sum.totalStays !== "number" ||
    typeof sum.totalRhs !== "number" ||
    !isRecord(sum.dms) ||
    !isRecord(sum.dms.overall) ||
    !isRecord(sum.quality) ||
    !Array.isArray(sum.stays) ||
    !Array.isArray(sum.issues) ||
    !Array.isArray(sum.dmsHistogram) ||
    !Array.isArray(sum.weeklyActivity) ||
    !Array.isArray(sum.cmDistribution) ||
    !Array.isArray(sum.gnDistribution) ||
    !Array.isArray(sum.glDistribution) ||
    !Array.isArray(sum.gsDistribution) ||
    !Array.isArray(sum.quality.byRule)
  ) {
    return { ok: false, error: "Snapshot incomplet : sections analytiques manquantes." };
  }

  return { ok: true, snapshot: data as unknown as RhsDashboardSnapshot };
}

function buildAnonymizedStayMap(stays: RhsStay[]): Map<string, string> {
  const map = new Map<string, string>();
  let idx = 1;
  for (const s of stays) {
    if (!map.has(s.numSejour)) {
      map.set(s.numSejour, `SEJ-${String(idx).padStart(4, "0")}`);
      idx += 1;
    }
  }
  return map;
}

function renderDmsHistogramHtml(
  data: { label: string; hc: number; htp: number; total: number }[],
): string {
  const maxVal = Math.max(1, ...data.map((d) => d.total));
  const cols = data
    .map((b) => {
      const totalPct = Math.max(b.total > 0 ? 6 : 2, Math.round((b.total / maxVal) * 100));
      const hcPct = b.total > 0 ? Math.round((b.hc / b.total) * 100) : 0;
      const htpPct = b.total > 0 ? Math.max(0, 100 - hcPct) : 0;
      return `
        <div class="bar-col">
          <div class="bar-val">${b.total > 0 ? b.total : ""}</div>
          <div class="bar-track">
            <div class="bar-stack" style="height:${totalPct}%">
              ${b.htp > 0 ? `<div class="seg-htp" style="height:${htpPct}%"></div>` : ""}
              ${b.hc > 0 ? `<div class="seg-hc" style="height:${hcPct}%"></div>` : ""}
            </div>
          </div>
          <div class="bar-lbl">${escapeHtml(b.label)}</div>
        </div>`;
    })
    .join("");
  return `<div class="bar-chart">${cols}</div>`;
}

function renderWeeklyActivityHtml(data: WeeklyActivityPoint[]): string {
  if (data.length === 0) return `<p class="muted">Aucune donnée hebdomadaire.</p>`;
  const maxDays = Math.max(1, ...data.map((d) => d.presenceDays));
  const cols = data
    .map((pt) => {
      const totalPct = Math.max(pt.presenceDays > 0 ? 6 : 2, Math.round((pt.presenceDays / maxDays) * 100));
      const hcPct = pt.presenceDays > 0 ? Math.round((pt.hcDays / pt.presenceDays) * 100) : 0;
      const htpPct = pt.presenceDays > 0 ? Math.max(0, 100 - hcPct) : 0;
      return `
        <div class="bar-col">
          <div class="bar-val">${pt.presenceDays}</div>
          <div class="bar-track">
            <div class="bar-stack" style="height:${totalPct}%">
              ${pt.htpDays > 0 ? `<div class="seg-htp" style="height:${htpPct}%"></div>` : ""}
              ${pt.hcDays > 0 ? `<div class="seg-hc" style="height:${hcPct}%"></div>` : ""}
            </div>
          </div>
          <div class="bar-lbl">${escapeHtml(pt.label)}</div>
        </div>`;
    })
    .join("");
  return `<div class="bar-chart">${cols}</div>`;
}

function renderRingSvg(clean: number, infoOnly: number, alertOnly: number, critical: number): string {
  const total = Math.max(0, clean + infoOnly + alertOnly + critical);
  const r = 46;
  const circ = 2 * Math.PI * r;
  const segs = [
    { count: clean, color: "#059669" },
    { count: infoOnly, color: "#0ea5e9" },
    { count: alertOnly, color: "#f59e0b" },
    { count: critical, color: "#e11d48" },
  ];
  let offset = 0;
  const circles = total > 0
    ? segs
        .filter((s) => s.count > 0)
        .map((s) => {
          const dash = (s.count / total) * circ;
          const cur = offset;
          offset += dash;
          return `<circle cx="60" cy="60" r="${r}" fill="none" stroke="${s.color}" stroke-width="14" stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}" stroke-dashoffset="${(-cur).toFixed(2)}" />`;
        })
        .join("")
    : "";
  const pct = total > 0 ? Math.round((clean / total) * 100) : 0;
  return `
    <div class="ring-wrap">
      <svg viewBox="0 0 120 120" width="128" height="128" style="transform:rotate(-90deg)">
        <circle cx="60" cy="60" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="14" />
        ${circles}
      </svg>
      <div class="ring-center">
        <div class="ring-pct">${pct}%</div>
        <div class="ring-sub">conformes</div>
      </div>
    </div>`;
}

function renderDistributionList(
  rows: DistributionRow[],
  color: string,
  showDms = false,
): string {
  if (rows.length === 0) return `<p class="muted">Aucune donnée groupée.</p>`;
  const max = Math.max(1, ...rows.map((r) => r.count));
  return rows
    .map((r) => {
      const w = Math.max(4, Math.round((r.count / max) * 100));
      const dmsText = showDms && r.meanDms !== undefined ? ` · DMS ${fmtFr(r.meanDms)} j` : "";
      return `
        <div class="dist-row">
          <div class="dist-head">
            <span class="dist-lbl">${escapeHtml(r.label)}</span>
            <span class="dist-val"><strong>${r.count}</strong> (${fmtFr(r.pct)}%)${escapeHtml(dmsText)}</span>
          </div>
          <div class="dist-track"><div class="dist-fill" style="width:${w}%;background:${color}"></div></div>
        </div>`;
    })
    .join("");
}

function sevBadgeHtml(sev: IssueSeverity | "ok"): string {
  if (sev === "critique") return `<span class="badge b-crit">Critique</span>`;
  if (sev === "alerte") return `<span class="badge b-warn">Alerte</span>`;
  if (sev === "info") return `<span class="badge b-info">Info</span>`;
  return `<span class="badge b-ok">Conforme</span>`;
}

/**
 * Génère un rapport HTML autonome (hors ligne, zéro JS, CSP stricte, imprimable en PDF)
 * contenant l'intégralité du dashboard : KPI, graphiques SVG/CSS, audit qualité et table des séjours.
 */
export function buildDashboardHtmlReport(
  source: Pick<RhsSnapshotSource, "fileName" | "sector" | "detectedVersion" | "encodingHint" | "parsedLines">,
  summary: RhsDashboardSummary,
  options?: { anonymize?: boolean; exportedAt?: string },
): string {
  const anonymize = Boolean(options?.anonymize);
  const exportedAt = options?.exportedAt || new Date().toISOString();
  const anonMap = anonymize ? buildAnonymizedStayMap(summary.stays) : null;
  const maskStay = (id: string) => (anonMap ? anonMap.get(id) || "SEJ-XXXX" : id);

  const ruleRowsHtml = summary.quality.byRule.length === 0
    ? `<p class="muted">Aucune anomalie détectée.</p>`
    : `
      <table>
        <thead>
          <tr>
            <th>Gravité</th>
            <th>Règle</th>
            <th>Catégorie</th>
            <th class="num">Séjours</th>
            <th class="num">Occurrences</th>
            <th>Explication</th>
          </tr>
        </thead>
        <tbody>
          ${summary.quality.byRule
            .map(
              (r) => `
            <tr>
              <td>${sevBadgeHtml(r.severity)}</td>
              <td><strong>${escapeHtml(r.label)}</strong></td>
              <td class="muted">${escapeHtml(r.category)}</td>
              <td class="num mono">${r.stayCount}</td>
              <td class="num mono">${r.count}</td>
              <td class="muted">${escapeHtml(r.description)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>`;

  const staysRowsHtml = summary.stays
    .map(
      (s) => `
      <tr>
        <td class="mono"><strong>${escapeHtml(maskStay(s.numSejour))}</strong><div class="sub">${escapeHtml(s.um || "—")}${s.age !== null ? ` · ${s.age} ans` : ""}</div></td>
        <td class="mono">${escapeHtml(s.typeHosp)}</td>
        <td class="mono">${escapeHtml(fmtDateFr(s.entryDate))}<div class="sub">${s.inProgress ? "en cours" : escapeHtml(fmtDateFr(s.exitDate))}</div></td>
        <td class="num mono">${s.calendarDays}</td>
        <td class="num mono">${s.presenceDays} <span class="muted">(${s.weekCount} s.)</span></td>
        <td class="mono">${escapeHtml(s.mmp || "—")}${s.ae ? `<div class="sub">AE ${escapeHtml(s.ae)}</div>` : ""}</td>
        <td class="mono teal">${escapeHtml(s.gme || "—")}${s.gmt ? `<div class="sub">GMT ${escapeHtml(s.gmt)}</div>` : ""}</td>
        <td class="num mono">${s.avqPhyLast !== null ? `${s.avqPhyFirst}→${s.avqPhyLast}` : "—"}</td>
        <td class="num mono">${s.csarPointsPerMonFriDay !== null ? escapeHtml(fmtFr(s.csarPointsPerMonFriDay)) : "—"}</td>
        <td class="num">${sevBadgeHtml(s.worstSeverity)}</td>
      </tr>`,
    )
    .join("");

  const valText = summary.valorisation
    ? `${fmtFr(summary.valorisation.totalDaf)} €`
    : "—";
  const valSub = summary.valorisation
    ? `DAF · ${summary.valorisation.pricedStays} séj. (OQN ${fmtFr(summary.valorisation.totalOqn)} €)`
    : "GMT absent du fichier";

  const subtitle = [
    `${source.sector} · ${source.detectedVersion}`,
    `${source.parsedLines} RHS · ${summary.totalStays} séjours`,
    `Exporté le ${fmtDateTimeFr(exportedAt)}`,
    anonymize ? "Identifiants de séjour anonymisés" : "Usage interne DIM",
  ].join(" · ");

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:;" />
  <title>Rapport RHS — ${escapeHtml(source.fileName)}</title>
  <style>
    :root { --bg:#f8fafc; --card:#fff; --bd:#e2e8f0; --tx:#0f172a; --mu:#64748b; --teal:#0d9488; --amber:#f59e0b; --rose:#e11d48; --green:#059669; --sky:#0ea5e9; }
    * { box-sizing:border-box; }
    body { margin:0; font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--tx); font-size:13px; line-height:1.45; }
    .wrap { max-width:1280px; margin:0 auto; padding:24px; }
    .header { display:flex; flex-wrap:wrap; justify-content:space-between; align-items:flex-end; gap:12px; padding-bottom:16px; border-bottom:1px solid var(--bd); margin-bottom:20px; }
    h1 { margin:0; font-size:20px; letter-spacing:-0.01em; }
    h2 { margin:0 0 12px; font-size:14px; }
    .sub-head { color:var(--mu); font-size:12px; margin-top:4px; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-variant-numeric: tabular-nums; }
    .muted { color:var(--mu); }
    .teal { color:#0f766e; font-weight:600; }
    .sub { font-size:11px; color:var(--mu); }
    .card { background:var(--card); border:1px solid var(--bd); border-radius:12px; padding:16px; margin-bottom:16px; break-inside:avoid; }
    .kpi-grid { display:grid; grid-template-columns:repeat(6, 1fr); background:var(--card); border:1px solid var(--bd); border-radius:12px; overflow:hidden; margin-bottom:16px; }
    .kpi { padding:14px 16px; border-right:1px solid var(--bd); }
    .kpi:last-child { border-right:none; }
    .kpi-lbl { font-size:11px; color:var(--mu); font-weight:500; }
    .kpi-val { font-size:22px; font-weight:700; margin:4px 0 2px; }
    .kpi-val.crit { color:var(--rose); }
    .kpi-val.teal { color:#0f766e; font-size:19px; }
    .grid-2 { display:grid; grid-template-columns:7fr 5fr; gap:16px; margin-bottom:16px; }
    .grid-eq { display:grid; grid-template-columns:1fr 1fr; gap:16px; margin-bottom:16px; }
    .grid-eq .card, .grid-2 .card { margin-bottom:0; }
    .legend { display:flex; gap:16px; font-size:11px; color:var(--mu); margin-bottom:8px; }
    .dot { display:inline-block; width:9px; height:9px; border-radius:2px; margin-right:5px; vertical-align:middle; }
    .bar-chart { display:flex; align-items:flex-end; gap:8px; height:160px; padding-top:8px; border-bottom:1px solid var(--bd); }
    .bar-col { flex:1; min-width:34px; height:100%; display:flex; flex-direction:column; align-items:center; justify-content:flex-end; }
    .bar-val { font-size:11px; color:var(--mu); font-family:ui-monospace, monospace; margin-bottom:3px; min-height:14px; }
    .bar-track { width:100%; flex:1; display:flex; align-items:flex-end; justify-content:center; }
    .bar-stack { width:100%; max-width:44px; display:flex; flex-direction:column; justify-content:flex-end; border-radius:5px 5px 0 0; overflow:hidden; background:#f1f5f9; }
    .seg-hc { background:var(--teal); width:100%; }
    .seg-htp { background:var(--amber); width:100%; }
    .bar-lbl { font-size:10px; color:var(--mu); font-family:ui-monospace, monospace; margin-top:6px; white-space:nowrap; }
    .ring-layout { display:flex; align-items:center; gap:20px; flex-wrap:wrap; }
    .ring-wrap { position:relative; width:128px; height:128px; flex-shrink:0; }
    .ring-center { position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; }
    .ring-pct { font-family:ui-monospace, monospace; font-size:20px; font-weight:700; }
    .ring-sub { font-size:10px; color:var(--mu); }
    .ring-legend { flex:1; min-width:160px; }
    .ring-item { display:flex; justify-content:space-between; font-size:12px; margin-bottom:6px; }
    .clin-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; margin-top:14px; padding-top:12px; border-top:1px solid #f1f5f9; text-align:center; }
    .dist-row { margin-bottom:10px; }
    .dist-head { display:flex; justify-content:space-between; gap:8px; font-size:12px; margin-bottom:3px; }
    .dist-lbl { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-weight:500; }
    .dist-val { font-family:ui-monospace, monospace; font-size:11px; color:var(--mu); white-space:nowrap; }
    .dist-track { height:7px; background:#f1f5f9; border-radius:999px; overflow:hidden; }
    .dist-fill { height:100%; border-radius:999px; }
    table { width:100%; border-collapse:collapse; font-size:12px; }
    th { text-align:left; font-size:11px; color:var(--mu); font-weight:600; background:#f8fafc; border-bottom:1px solid var(--bd); padding:8px 10px; white-space:nowrap; }
    td { padding:7px 10px; border-bottom:1px solid #f1f5f9; vertical-align:top; }
    .num { text-align:right; }
    .badge { display:inline-block; padding:2px 6px; border-radius:4px; font-size:11px; font-weight:600; white-space:nowrap; }
    .b-crit { background:#fff1f2; color:#be123c; }
    .b-warn { background:#fffbeb; color:#92400e; }
    .b-info { background:#f0f9ff; color:#0369a1; }
    .b-ok { background:#ecfdf5; color:#047857; }
    .table-scroll { overflow-x:auto; }
    .footer { text-align:center; font-size:11px; color:var(--mu); margin-top:20px; }
    @media (max-width:960px) {
      .kpi-grid { grid-template-columns:repeat(2,1fr); }
      .kpi { border-bottom:1px solid var(--bd); }
      .grid-2, .grid-eq { grid-template-columns:1fr; }
    }
    @media print {
      body { background:#fff; }
      .wrap { padding:8px; max-width:none; }
      .card, .kpi-grid { border-color:#cbd5e1; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="header">
      <div>
        <h1>Rapport Dashboard RHS — ${escapeHtml(source.fileName)}</h1>
        <div class="sub-head">${escapeHtml(subtitle)}</div>
      </div>
      <div class="sub-head mono">${escapeHtml(source.encodingHint)}</div>
    </div>

    <div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-lbl">Séjours</div>
        <div class="kpi-val mono">${summary.totalStays}</div>
        <div class="sub">${summary.hcStays} HC · ${summary.htpStays} HTP${summary.inProgressStays > 0 ? ` · ${summary.inProgressStays} en cours` : ""}</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">RHS &amp; Journées</div>
        <div class="kpi-val mono">${escapeHtml(fmtFr(summary.totalPresenceDays))}</div>
        <div class="sub">${summary.totalRhs} RHS · ${summary.totalMonFriDays} j lun–ven</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">DMS globale</div>
        <div class="kpi-val mono">${escapeHtml(fmtFr(summary.dms.overall.mean))} <span class="sub">j</span></div>
        <div class="sub">Méd. ${escapeHtml(fmtFr(summary.dms.overall.median))} j · P90 ${escapeHtml(fmtFr(summary.dms.overall.p90))} j</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Qualité du codage</div>
        <div class="kpi-val mono crit">${summary.quality.criticalCount}</div>
        <div class="sub">critiques · ${summary.quality.alertCount} alertes · ${summary.quality.infoCount} info</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Points CSAR / j</div>
        <div class="kpi-val mono">${escapeHtml(fmtFr(summary.avgCsarPointsPerMonFriDay))}</div>
        <div class="sub">${summary.totalCsarActs} actes (${escapeHtml(fmtFr(summary.avgCsarActsPerStay))}/séj.)</div>
      </div>
      <div class="kpi">
        <div class="kpi-lbl">Valorisation ind.</div>
        <div class="kpi-val mono teal">${escapeHtml(valText)}</div>
        <div class="sub">${escapeHtml(valSub)}</div>
      </div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>Distribution de la durée de séjour (DMS)</h2>
        <div class="legend">
          <span><span class="dot" style="background:var(--teal)"></span>HC (moy. ${escapeHtml(fmtFr(summary.dms.hc.mean))} j · méd. ${escapeHtml(fmtFr(summary.dms.hc.median))} j)</span>
          <span><span class="dot" style="background:var(--amber)"></span>HTP (moy. ${escapeHtml(fmtFr(summary.dms.htp.mean))} j)</span>
        </div>
        ${renderDmsHistogramHtml(summary.dmsHistogram)}
      </div>

      <div class="card">
        <h2>Conformité des séjours</h2>
        <div class="ring-layout">
          ${renderRingSvg(
            summary.quality.cleanStays,
            summary.quality.infoOnlyStays,
            summary.quality.alertOnlyStays,
            summary.quality.criticalStays,
          )}
          <div class="ring-legend">
            ${[
              ["Conformes", summary.quality.cleanStays, "#059669"],
              ["Info", summary.quality.infoOnlyStays, "#0ea5e9"],
              ["Alertes", summary.quality.alertOnlyStays, "#f59e0b"],
              ["Critiques", summary.quality.criticalStays, "#e11d48"],
            ]
              .map(([lbl, cnt, col]) => {
                const n = Number(cnt);
                const p = summary.totalStays > 0 ? Math.round((n / summary.totalStays) * 1000) / 10 : 0;
                return `<div class="ring-item"><span><span class="dot" style="background:${col}"></span>${lbl}</span><span class="mono"><strong>${n}</strong> (${fmtFr(p)}%)</span></div>`;
              })
              .join("")}
          </div>
        </div>
        <div class="clin-grid">
          <div><div class="sub">Âge moyen</div><div class="mono"><strong>${summary.avgAge !== null ? `${escapeHtml(fmtFr(summary.avgAge))} ans` : "—"}</strong></div></div>
          <div><div class="sub">AVQ phy. / cog.</div><div class="mono"><strong>${escapeHtml(fmtFr(summary.avgAvqPhy))} / ${escapeHtml(fmtFr(summary.avgAvqCog))}</strong></div></div>
          <div><div class="sub">DAS / RHS</div><div class="mono"><strong>${escapeHtml(fmtFr(summary.avgDasPerRhs))}</strong></div></div>
        </div>
      </div>
    </div>

    <div class="grid-eq">
      <div class="card">
        <h2>Activité hebdomadaire (journées de présence)</h2>
        <div class="legend">
          <span><span class="dot" style="background:var(--teal)"></span>Jours HC</span>
          <span><span class="dot" style="background:var(--amber)"></span>Jours HTP</span>
        </div>
        ${renderWeeklyActivityHtml(summary.weeklyActivity)}
      </div>
      <div class="card">
        <h2>Principales catégories majeures (CM)</h2>
        ${renderDistributionList(summary.cmDistribution.slice(0, 7), "#0d9488", true)}
      </div>
    </div>

    <div class="grid-eq">
      <div class="card">
        <h2>Top Groupes Nosologiques (GN)</h2>
        ${renderDistributionList(summary.gnDistribution.slice(0, 8), "#334155", true)}
      </div>
      <div class="grid-eq" style="margin-bottom:0">
        <div class="card">
          <h2>Lourdeur (GL)</h2>
          ${renderDistributionList(summary.glDistribution, "#0d9488")}
        </div>
        <div class="card">
          <h2>Sévérité (GS)</h2>
          ${renderDistributionList(summary.gsDistribution, "#f59e0b")}
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Audit qualité du codage (${summary.quality.totalIssues} anomalie(s))</h2>
      <div class="table-scroll">${ruleRowsHtml}</div>
    </div>

    <div class="card">
      <h2>Synthèse des séjours (${summary.stays.length})</h2>
      <div class="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Séjour / UM</th>
              <th>Mode</th>
              <th>Dates</th>
              <th class="num">DMS (j)</th>
              <th class="num">Prés.</th>
              <th>MMP / AE</th>
              <th>GME / GMT</th>
              <th class="num">AVQ</th>
              <th class="num">CSAR / j</th>
              <th class="num">Statut</th>
            </tr>
          </thead>
          <tbody>${staysRowsHtml}</tbody>
        </table>
      </div>
    </div>

    <div class="footer">
      Outil DIM · Rapport statique généré localement (aucune donnée transmise à un serveur externe) · Imprimable en PDF depuis le navigateur.
    </div>
  </div>
</body>
</html>`;
}
