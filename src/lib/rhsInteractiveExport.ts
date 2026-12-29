import { escapeHtml, type RhsSnapshotSource } from "./rhsExport";
import type { RhsDashboardSummary, RhsIssue, RhsStay } from "./rhsTypes";

/**
 * Sérialise un objet JSON de façon sûre pour une balise <script type="application/json">.
 * Empêche toute évasion </script> et neutralise U+2028/U+2029.
 */
export function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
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

function anonymizeIssue(
  issue: RhsIssue,
  map: Map<string, string>,
  rawIdsSorted: string[],
): RhsIssue {
  const maskedId = map.get(issue.numSejour) || "SEJ-XXXX";
  let msg = issue.message;
  for (const rawId of rawIdsSorted) {
    if (rawId && msg.includes(rawId)) {
      msg = msg.split(rawId).join(map.get(rawId) || "SEJ-XXXX");
    }
  }
  return {
    ...issue,
    numSejour: maskedId,
    message: msg,
  };
}

interface InteractivePayload {
  source: Pick<
    RhsSnapshotSource,
    "fileName" | "sector" | "detectedVersion" | "encodingHint" | "parsedLines"
  >;
  exportedAt: string;
  anonymize: boolean;
  summary: RhsDashboardSummary;
}

function buildInteractivePayload(
  source: Pick<
    RhsSnapshotSource,
    "fileName" | "sector" | "detectedVersion" | "encodingHint" | "parsedLines"
  >,
  summary: RhsDashboardSummary,
  anonymize: boolean,
  exportedAt: string,
): InteractivePayload {
  const anonMap = anonymize ? buildAnonymizedStayMap(summary.stays) : null;
  const rawIdsSorted = anonMap
    ? Array.from(anonMap.keys()).sort((a, b) => b.length - a.length)
    : [];

  const compactStays: RhsStay[] = summary.stays.map((s) => {
    const maskedId = anonMap ? anonMap.get(s.numSejour) || "SEJ-XXXX" : s.numSejour;
    return {
      ...s,
      numSejour: maskedId,
      issues: anonMap
        ? s.issues.map((i) => anonymizeIssue(i, anonMap, rawIdsSorted))
        : s.issues,
      records: s.records.map((r) => ({
        ...r,
        numSejour: maskedId,
        rawLine: "", // aucune ligne brute embarquée
      })),
    };
  });

  const cleanIssues: RhsIssue[] = anonMap
    ? summary.issues.map((i) => anonymizeIssue(i, anonMap, rawIdsSorted))
    : summary.issues;

  return {
    source: {
      fileName: source.fileName,
      sector: source.sector,
      detectedVersion: source.detectedVersion,
      encodingHint: source.encodingHint,
      parsedLines: source.parsedLines,
    },
    exportedAt,
    anonymize,
    summary: {
      ...summary,
      stays: compactStays,
      issues: cleanIssues,
    },
  };
}

const INTERACTIVE_CSS = `
:root {
  --bg: #f8fafc;
  --surface: #ffffff;
  --surface-alt: #f1f5f9;
  --surface-hover: #f8fafc;
  --bd: #e2e8f0;
  --bd-strong: #cbd5e1;
  --tx: #0f172a;
  --tx-2: #334155;
  --mu: #64748b;
  --teal: #0d9488;
  --teal-tx: #0f766e;
  --teal-soft: #f0fdfa;
  --amber: #f59e0b;
  --amber-tx: #92400e;
  --amber-soft: #fffbeb;
  --rose: #e11d48;
  --rose-tx: #be123c;
  --rose-soft: #fff1f2;
  --emerald: #059669;
  --emerald-tx: #047857;
  --emerald-soft: #ecfdf5;
  --sky: #0ea5e9;
  --sky-tx: #0369a1;
  --sky-soft: #f0f9ff;
  --bar-slate: #334155;
  --shadow: 0 10px 25px -10px rgba(15, 23, 42, 0.16);
}
[data-theme="dark"] {
  --bg: #020617;
  --surface: #0f172a;
  --surface-alt: #1e293b;
  --surface-hover: #172033;
  --bd: #1e293b;
  --bd-strong: #334155;
  --tx: #f1f5f9;
  --tx-2: #cbd5e1;
  --mu: #94a3b8;
  --teal: #14b8a6;
  --teal-tx: #2dd4bf;
  --teal-soft: rgba(20, 184, 166, 0.14);
  --amber: #f59e0b;
  --amber-tx: #fcd34d;
  --amber-soft: rgba(245, 158, 11, 0.14);
  --rose: #fb7185;
  --rose-tx: #fda4af;
  --rose-soft: rgba(225, 29, 72, 0.16);
  --emerald: #34d399;
  --emerald-tx: #6ee7b7;
  --emerald-soft: rgba(16, 185, 129, 0.14);
  --sky: #38bdf8;
  --sky-tx: #7dd3fc;
  --sky-soft: rgba(14, 165, 233, 0.14);
  --bar-slate: #64748b;
  --shadow: 0 14px 30px -10px rgba(0, 0, 0, 0.55);
}
* { box-sizing: border-box; }
html, body { margin: 0; padding: 0; }
body {
  font-family: ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
  background: var(--bg);
  color: var(--tx);
  font-size: 13px;
  line-height: 1.45;
  transition: background-color 0.2s ease, color 0.2s ease;
}
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-variant-numeric: tabular-nums; }
.muted { color: var(--mu); }
.wrap { max-width: 1320px; margin: 0 auto; padding: 20px 24px 36px; }
.topbar {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px;
  background: var(--surface); border: 1px solid var(--bd); border-radius: 14px;
  padding: 14px 18px; margin-bottom: 14px;
}
.brand { display: flex; align-items: center; gap: 12px; min-width: 0; }
.brand-mark {
  width: 36px; height: 36px; border-radius: 10px; flex-shrink: 0;
  background: linear-gradient(135deg, #0d9488, #0f766e);
  color: #fff; display: flex; align-items: center; justify-content: center;
  font-weight: 800; font-size: 14px; letter-spacing: -0.02em;
}
.brand h1 { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 62vw; }
.brand-sub { font-size: 11.5px; color: var(--mu); margin-top: 2px; display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: center; }
.tag-anon { color: var(--emerald-tx); font-weight: 600; }
.top-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.btn {
  appearance: none; border: 1px solid var(--bd-strong); background: var(--surface);
  color: var(--tx-2); border-radius: 9px; padding: 6px 12px; font-size: 12px; font-weight: 600;
  cursor: pointer; display: inline-flex; align-items: center; gap: 6px; white-space: nowrap;
  transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.12s ease;
}
.btn:hover { background: var(--surface-alt); border-color: var(--mu); }
.btn:active { transform: translateY(1px); }
.btn-sm { padding: 4px 9px; font-size: 11.5px; border-radius: 7px; }
.btn-primary { background: var(--teal); border-color: var(--teal); color: #fff; }
.btn-primary:hover { filter: brightness(0.94); background: var(--teal); border-color: var(--teal); }
.btn-link {
  border: none; background: transparent; color: var(--teal-tx); font-size: 12px; font-weight: 600;
  padding: 2px 4px; cursor: pointer; white-space: nowrap;
}
.btn-link:hover { text-decoration: underline; }
.tabs-row {
  display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 10px;
  margin-bottom: 14px;
}
.tabs {
  display: inline-flex; gap: 4px; padding: 4px; border-radius: 11px;
  background: var(--surface-alt); border: 1px solid var(--bd);
}
.tab {
  appearance: none; border: none; background: transparent; color: var(--mu);
  padding: 7px 14px; border-radius: 8px; font-size: 12.5px; font-weight: 600;
  cursor: pointer; white-space: nowrap; transition: all 0.18s ease;
}
.tab:hover { color: var(--tx); }
.tab.active { background: var(--surface); color: var(--teal-tx); box-shadow: 0 1px 3px rgba(15, 23, 42, 0.08); }
.privacy-note { font-size: 11.5px; color: var(--mu); display: inline-flex; align-items: center; gap: 6px; }
.panel { animation: panelIn 0.22s ease both; }
@keyframes panelIn {
  from { opacity: 0; transform: translateY(6px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes barGrow {
  from { transform: scaleY(0); }
  to { transform: scaleY(1); }
}
@keyframes fillGrow {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
.kpi-strip {
  display: grid; grid-template-columns: repeat(6, 1fr);
  background: var(--surface); border: 1px solid var(--bd); border-radius: 14px;
  overflow: hidden; margin-bottom: 16px;
}
.kpi {
  padding: 14px 16px; border-right: 1px solid var(--bd);
  transition: background-color 0.15s ease;
}
.kpi:last-child { border-right: none; }
.kpi.clickable { cursor: pointer; }
.kpi.clickable:hover { background: var(--surface-hover); }
.kpi-lbl { font-size: 11px; font-weight: 500; color: var(--mu); }
.kpi-val { font-size: 22px; font-weight: 700; margin: 4px 0 2px; line-height: 1.15; }
.kpi-val.crit { color: var(--rose); }
.kpi-val.teal { color: var(--teal-tx); font-size: 19px; }
.kpi-sub { font-size: 11px; color: var(--mu); }
.grid-75 { display: grid; grid-template-columns: 7fr 5fr; gap: 16px; margin-bottom: 16px; }
.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 16px; }
.grid-2-tight { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
.card {
  background: var(--surface); border: 1px solid var(--bd); border-radius: 14px; padding: 16px 18px;
  break-inside: avoid;
}
.card-head { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; margin-bottom: 10px; }
.card h2 { margin: 0; font-size: 13.5px; font-weight: 700; }
.card-meta { font-size: 11px; color: var(--mu); }
.legend { display: flex; flex-wrap: wrap; gap: 14px; font-size: 11.5px; color: var(--mu); margin-bottom: 12px; }
.dot { display: inline-block; width: 9px; height: 9px; border-radius: 2px; margin-right: 5px; vertical-align: middle; }
.bar-chart { display: flex; align-items: flex-end; gap: 8px; height: 176px; padding-top: 10px; border-bottom: 1px solid var(--bd); }
.bar-col {
  flex: 1; min-width: 34px; height: 100%; display: flex; flex-direction: column;
  align-items: center; justify-content: flex-end; cursor: default;
  border-radius: 6px 6px 0 0; padding: 0 2px; transition: background-color 0.14s ease;
}
.bar-col:hover { background: var(--surface-alt); }
.bar-track {
  width: 100%; flex: 1; display: flex; flex-direction: column;
  align-items: center; justify-content: flex-end;
}
.bar-val { font-size: 11px; color: var(--mu); margin-bottom: 3px; min-height: 15px; line-height: 1; }
.bar-stack {
  width: 100%; max-width: 46px; display: flex; flex-direction: column; justify-content: flex-end;
  border-radius: 5px 5px 0 0; overflow: hidden; background: var(--surface-alt);
  transform-origin: bottom; animation: barGrow 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.seg-hc { background: var(--teal); width: 100%; transition: opacity 0.15s ease; }
.seg-htp { background: var(--amber); width: 100%; transition: opacity 0.15s ease; }
.bar-col:hover .bar-stack { filter: brightness(1.06); }
.bar-lbl { font-size: 10.5px; color: var(--mu); margin-top: 6px; white-space: nowrap; }
.ring-layout { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
.ring-wrap { position: relative; width: 136px; height: 136px; flex-shrink: 0; }
.ring-svg { width: 136px; height: 136px; transform: rotate(-90deg); }
.ring-seg { cursor: pointer; transition: stroke-width 0.18s ease, opacity 0.18s ease; }
.ring-seg.dim { opacity: 0.32; }
.ring-center {
  position: absolute; inset: 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; pointer-events: none; text-align: center;
}
.ring-pct { font-size: 21px; font-weight: 700; line-height: 1.1; }
.ring-sub { font-size: 10.5px; color: var(--mu); margin-top: 2px; max-width: 82px; }
.ring-legend { flex: 1; min-width: 165px; }
.ring-item {
  width: 100%; appearance: none; border: 1px solid transparent; background: transparent;
  color: var(--tx); display: flex; justify-content: space-between; align-items: center;
  font-size: 12px; padding: 5px 8px; border-radius: 8px; cursor: pointer; margin-bottom: 3px;
  transition: background-color 0.15s ease, border-color 0.15s ease;
}
.ring-item:hover, .ring-item.active { background: var(--surface-alt); border-color: var(--bd); }
.clin-grid {
  display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px;
  margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--bd); text-align: center;
}
.clin-val { font-size: 13px; font-weight: 700; margin-top: 2px; }
.dist-row {
  display: block; width: 100%; text-align: left; appearance: none; border: none;
  background: transparent; color: inherit; padding: 5px 6px; margin: 0 -6px 4px;
  border-radius: 8px; transition: background-color 0.14s ease;
}
.dist-row.clickable { cursor: pointer; }
.dist-row.clickable:hover { background: var(--surface-alt); }
.dist-head { display: flex; justify-content: space-between; gap: 10px; font-size: 12px; margin-bottom: 4px; }
.dist-lbl { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
.dist-val { font-size: 11px; color: var(--mu); white-space: nowrap; }
.dist-track { height: 7px; background: var(--surface-alt); border-radius: 999px; overflow: hidden; }
.dist-fill {
  height: 100%; border-radius: 999px; transform-origin: left;
  animation: fillGrow 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
}
.filters {
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 12px;
}
.input, .select {
  border: 1px solid var(--bd-strong); background: var(--surface); color: var(--tx);
  border-radius: 8px; padding: 6px 10px; font-size: 12px; outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.input { min-width: 220px; flex: 1; max-width: 340px; }
.input:focus, .select:focus { border-color: var(--teal); box-shadow: 0 0 0 2px var(--teal-soft); }
.chip-group { display: inline-flex; gap: 4px; flex-wrap: wrap; }
.chip {
  appearance: none; border: 1px solid var(--bd-strong); background: var(--surface);
  color: var(--tx-2); border-radius: 8px; padding: 5px 10px; font-size: 11.5px; font-weight: 600;
  cursor: pointer; transition: all 0.15s ease;
}
.chip:hover { background: var(--surface-alt); }
.chip.active { background: var(--teal); border-color: var(--teal); color: #fff; }
.table-wrap { overflow-x: auto; border: 1px solid var(--bd); border-radius: 12px; background: var(--surface); }
table { width: 100%; border-collapse: collapse; font-size: 12px; }
th {
  text-align: left; font-size: 11px; color: var(--mu); font-weight: 600;
  background: var(--surface-alt); border-bottom: 1px solid var(--bd);
  padding: 9px 10px; white-space: nowrap; user-select: none;
}
th.sortable { cursor: pointer; }
th.sortable:hover { color: var(--tx); }
th.num, td.num { text-align: right; }
td { padding: 8px 10px; border-bottom: 1px solid var(--bd); vertical-align: top; }
tbody tr.data-row { cursor: pointer; transition: background-color 0.12s ease; }
tbody tr.data-row:hover { background: var(--surface-hover); }
tbody tr.data-row.open { background: var(--teal-soft); }
tr.detail-row td { background: var(--surface-alt); padding: 12px 14px; }
.sub { font-size: 11px; color: var(--mu); margin-top: 1px; }
.teal-tx { color: var(--teal-tx); font-weight: 600; }
.badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 5px; font-size: 11px; font-weight: 600; white-space: nowrap; }
.b-crit { background: var(--rose-soft); color: var(--rose-tx); }
.b-warn { background: var(--amber-soft); color: var(--amber-tx); }
.b-info { background: var(--sky-soft); color: var(--sky-tx); }
.b-ok { background: var(--emerald-soft); color: var(--emerald-tx); }
.chev { display: inline-block; width: 14px; color: var(--mu); transition: transform 0.18s ease; }
.open .chev { transform: rotate(90deg); color: var(--teal-tx); }
.presence { display: inline-flex; gap: 2px; align-items: center; }
.pday {
  width: 15px; height: 15px; border-radius: 3px; font-size: 9px; font-weight: 700;
  display: inline-flex; align-items: center; justify-content: center;
  background: var(--surface); color: var(--mu); border: 1px solid var(--bd);
}
.pday.on { background: var(--teal); color: #fff; border-color: var(--teal); }
.pday.on.we { background: var(--bar-slate); border-color: var(--bar-slate); }
.detail-section-title { font-size: 11px; font-weight: 700; color: var(--mu); text-transform: uppercase; letter-spacing: 0.04em; margin: 0 0 6px; }
.issue-list { display: grid; gap: 5px; margin-bottom: 12px; }
.issue-item {
  display: flex; gap: 8px; align-items: flex-start; background: var(--surface);
  border: 1px solid var(--bd); border-radius: 8px; padding: 7px 10px; font-size: 12px;
}
.pager {
  display: flex; justify-content: space-between; align-items: center; gap: 10px;
  padding: 10px 12px; font-size: 12px; color: var(--mu);
}
.tooltip {
  position: fixed; z-index: 9999; pointer-events: none; opacity: 0;
  background: #0f172a; color: #f8fafc; border-radius: 9px; padding: 8px 10px;
  font-size: 11.5px; line-height: 1.4; box-shadow: var(--shadow);
  transition: opacity 0.12s ease; max-width: 240px;
}
[data-theme="dark"] .tooltip { background: #f1f5f9; color: #0f172a; }
.tooltip.show { opacity: 1; }
.tt-title { font-weight: 700; margin-bottom: 2px; }
.footer { text-align: center; font-size: 11px; color: var(--mu); margin-top: 22px; }
.empty { text-align: center; padding: 28px 16px; color: var(--mu); font-size: 12.5px; }
.active-rule-bar {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  background: var(--teal-soft); border: 1px solid var(--teal); border-radius: 9px;
  padding: 7px 12px; margin-bottom: 10px; font-size: 12px; color: var(--teal-tx);
}
@media (max-width: 980px) {
  .kpi-strip { grid-template-columns: repeat(2, 1fr); }
  .kpi { border-bottom: 1px solid var(--bd); }
  .grid-75, .grid-2, .grid-2-tight { grid-template-columns: 1fr; }
}
@media print {
  [data-theme="dark"] {
    --bg: #fff; --surface: #fff; --surface-alt: #f8fafc; --surface-hover: #fff;
    --bd: #cbd5e1; --bd-strong: #94a3b8; --tx: #0f172a; --tx-2: #334155; --mu: #64748b;
  }
  body { background: #fff; }
  .wrap { padding: 8px; max-width: none; }
  .top-actions, .tabs-row .tabs, .filters, .pager, .tooltip { display: none !important; }
  .bar-stack, .dist-fill, .panel { animation: none !important; }
}
`;

// Script autonome 100 % hors ligne (aucun fetch/XHR, échappement HTML systématique)
const INTERACTIVE_JS = `
(function () {
  var dataEl = document.getElementById("rhs-data");
  if (!dataEl) return;
  var DATA = JSON.parse(dataEl.textContent || "{}");
  var SRC = DATA.source || {};
  var SUM = DATA.summary || {};
  var STAYS = Array.isArray(SUM.stays) ? SUM.stays : [];
  var ISSUES = Array.isArray(SUM.issues) ? SUM.issues : [];
  var QUALITY = SUM.quality || { byRule: [] };
  var RULES = Array.isArray(QUALITY.byRule) ? QUALITY.byRule : [];

  var PAGE_SIZE = 20;
  var SEV_RANK = { critique: 0, alerte: 1, info: 2, ok: 3 };
  var state = {
    tab: "overview",
    qualitySev: "ALL",
    hosp: "ALL",
    cm: "",
    gn: "",
    sev: "ALL",
    rule: "",
    q: "",
    sort: "severity",
    asc: true,
    page: 1,
    openStay: null,
    ringHover: null,
    dark: false,
    animatePanel: true
  };

  function esc(v) {
    if (v === null || v === undefined) return "";
    return String(v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function fmtFr(n, fb) {
    if (n === null || n === undefined || !isFinite(n)) return fb === undefined ? "—" : fb;
    return Number(n).toLocaleString("fr-FR");
  }

  function fmtDateFr(iso) {
    if (!iso || !/^\\d{4}-\\d{2}-\\d{2}$/.test(iso)) return "—";
    var p = iso.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

  function fmtDateTimeFr(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso || "");
    return d.toLocaleString("fr-FR", {
      day: "2-digit", month: "2-digit", year: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  }

  function badgeHtml(sev) {
    if (sev === "critique") return '<span class="badge b-crit">Critique</span>';
    if (sev === "alerte") return '<span class="badge b-warn">Alerte</span>';
    if (sev === "info") return '<span class="badge b-info">Info</span>';
    return '<span class="badge b-ok">Conforme</span>';
  }

  function presenceDots(pres) {
    var labels = ["L", "M", "M", "J", "V", "S", "D"];
    var clean = String(pres || "").padEnd(7, "0");
    var html = '<span class="presence" title="Présence lun–dim : ' + esc(clean) + '">';
    for (var i = 0; i < 7; i++) {
      var on = clean.charAt(i) === "1";
      var cls = "pday" + (on ? " on" + (i >= 5 ? " we" : "") : "");
      html += '<span class="' + cls + '">' + labels[i] + '</span>';
    }
    return html + "</span>";
  }

  var tooltip = document.getElementById("tt");
  function showTip(x, y, title, lines) {
    var body = '<div class="tt-title">' + esc(title) + '</div>';
    for (var i = 0; i < lines.length; i++) {
      body += '<div>' + esc(lines[i]) + '</div>';
    }
    tooltip.innerHTML = body;
    tooltip.classList.add("show");
    moveTip(x, y);
  }
  function moveTip(x, y) {
    var pad = 14;
    var w = tooltip.offsetWidth || 180;
    var h = tooltip.offsetHeight || 60;
    var lx = x + pad;
    var ly = y + pad;
    if (lx + w > window.innerWidth - 8) lx = x - w - pad;
    if (ly + h > window.innerHeight - 8) ly = y - h - pad;
    tooltip.style.left = Math.max(8, lx) + "px";
    tooltip.style.top = Math.max(8, ly) + "px";
  }
  function hideTip() {
    tooltip.classList.remove("show");
  }

  function ruleLabel(id) {
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i].ruleId === id) return RULES[i].label;
    }
    return id;
  }

  function getFilteredStays() {
    var q = state.q.trim().toLowerCase();
    var arr = STAYS.filter(function (s) {
      if (state.hosp !== "ALL" && s.typeHosp !== state.hosp) return false;
      if (state.cm && s.cm !== state.cm) return false;
      if (state.gn && s.gn !== state.gn) return false;
      if (state.sev !== "ALL" && s.worstSeverity !== state.sev) return false;
      if (state.rule) {
        var found = false;
        for (var i = 0; i < s.issues.length; i++) {
          if (s.issues[i].ruleId === state.rule) { found = true; break; }
        }
        if (!found) return false;
      }
      if (q) {
        var hay = [s.numSejour, s.um, s.mmp, s.ae, s.fppc, s.gme, s.gmt, (s.das || []).join(" ")].join(" ").toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
    arr.sort(function (a, b) {
      var c = 0;
      if (state.sort === "severity") c = (SEV_RANK[a.worstSeverity] || 9) - (SEV_RANK[b.worstSeverity] || 9);
      else if (state.sort === "numSejour") c = String(a.numSejour).localeCompare(String(b.numSejour));
      else if (state.sort === "dms") c = a.calendarDays - b.calendarDays;
      else if (state.sort === "days") c = a.presenceDays - b.presenceDays;
      else if (state.sort === "avq") c = (a.avqPhyLast === null ? -1 : a.avqPhyLast) - (b.avqPhyLast === null ? -1 : b.avqPhyLast);
      else if (state.sort === "csar") c = (a.csarPointsPerMonFriDay === null ? -1 : a.csarPointsPerMonFriDay) - (b.csarPointsPerMonFriDay === null ? -1 : b.csarPointsPerMonFriDay);
      else if (state.sort === "issues") c = a.issues.length - b.issues.length;
      if (c === 0) c = String(a.numSejour).localeCompare(String(b.numSejour));
      return state.asc ? c : -c;
    });
    return arr;
  }

  function renderDmsHistogram() {
    var data = SUM.dmsHistogram || [];
    var maxVal = 1;
    for (var i = 0; i < data.length; i++) if (data[i].total > maxVal) maxVal = data[i].total;
    var cols = "";
    for (var j = 0; j < data.length; j++) {
      var b = data[j];
      var pct = Math.max(b.total > 0 ? 6 : 2, Math.round((b.total / maxVal) * 100));
      var hcPct = b.total > 0 ? Math.round((b.hc / b.total) * 100) : 0;
      var htpPct = b.total > 0 ? Math.max(0, 100 - hcPct) : 0;
      var share = SUM.totalStays > 0 ? Math.round((b.total / SUM.totalStays) * 1000) / 10 : 0;
      cols +=
        '<div class="bar-col" data-tip-title="DMS ' + esc(b.label) + '" data-tip-lines="' +
        esc(["Total : " + b.total + " séj. (" + fmtFr(share) + "%)", "HC : " + b.hc + " · HTP : " + b.htp].join("\\n")) + '">' +
        '<div class="bar-track">' +
        '<div class="bar-val mono">' + (b.total > 0 ? b.total : "") + '</div>' +
        '<div class="bar-stack" style="height:' + pct + '%;animation-delay:' + (j * 40) + 'ms">' +
        (b.htp > 0 ? '<div class="seg-htp" style="height:' + htpPct + '%"></div>' : "") +
        (b.hc > 0 ? '<div class="seg-hc" style="height:' + hcPct + '%"></div>' : "") +
        '</div></div>' +
        '<div class="bar-lbl mono">' + esc(b.label) + '</div></div>';
    }
    return '<div class="bar-chart">' + cols + '</div>';
  }

  function renderWeeklyChart() {
    var data = SUM.weeklyActivity || [];
    if (!data.length) return '<p class="muted">Aucune donnée hebdomadaire.</p>';
    var maxDays = 1;
    for (var i = 0; i < data.length; i++) if (data[i].presenceDays > maxDays) maxDays = data[i].presenceDays;
    var cols = "";
    for (var j = 0; j < data.length; j++) {
      var pt = data[j];
      var pct = Math.max(pt.presenceDays > 0 ? 6 : 2, Math.round((pt.presenceDays / maxDays) * 100));
      var hcPct = pt.presenceDays > 0 ? Math.round((pt.hcDays / pt.presenceDays) * 100) : 0;
      var htpPct = pt.presenceDays > 0 ? Math.max(0, 100 - hcPct) : 0;
      cols +=
        '<div class="bar-col" data-tip-title="Semaine ' + esc(pt.label) + '" data-tip-lines="' +
        esc([pt.presenceDays + " journée(s) · " + pt.rhsCount + " RHS", "HC : " + pt.hcDays + " j · HTP : " + pt.htpDays + " j"].join("\\n")) + '">' +
        '<div class="bar-track">' +
        '<div class="bar-val mono">' + pt.presenceDays + '</div>' +
        '<div class="bar-stack" style="height:' + pct + '%;animation-delay:' + (j * 35) + 'ms">' +
        (pt.htpDays > 0 ? '<div class="seg-htp" style="height:' + htpPct + '%"></div>' : "") +
        (pt.hcDays > 0 ? '<div class="seg-hc" style="height:' + hcPct + '%"></div>' : "") +
        '</div></div>' +
        '<div class="bar-lbl mono">' + esc(pt.label) + '</div></div>';
    }
    return '<div class="bar-chart">' + cols + '</div>';
  }

  function renderRing() {
    var segs = [
      { key: "ok", label: "Conformes", count: QUALITY.cleanStays || 0, color: "#059669" },
      { key: "info", label: "Info", count: QUALITY.infoOnlyStays || 0, color: "#0ea5e9" },
      { key: "alerte", label: "Alertes", count: QUALITY.alertOnlyStays || 0, color: "#f59e0b" },
      { key: "critique", label: "Critiques", count: QUALITY.criticalStays || 0, color: "#e11d48" }
    ];
    var total = 0;
    for (var i = 0; i < segs.length; i++) total += segs[i].count;
    var r = 46;
    var circ = 2 * Math.PI * r;
    var offset = 0;
    var circles = "";
    for (var j = 0; j < segs.length; j++) {
      var s = segs[j];
      if (s.count <= 0 || total <= 0) continue;
      var dash = (s.count / total) * circ;
      var active = state.ringHover === s.key;
      var dim = state.ringHover && !active;
      circles += '<circle class="ring-seg' + (dim ? " dim" : "") + '" data-ring="' + s.key + '" cx="60" cy="60" r="' + r + '" fill="none" stroke="' + s.color + '" stroke-width="' + (active ? 18 : 14) + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (circ - dash).toFixed(2) + '" stroke-dashoffset="' + (-offset).toFixed(2) + '" />';
      offset += dash;
    }
    var centerSeg = segs[0];
    if (state.ringHover) {
      for (var k = 0; k < segs.length; k++) if (segs[k].key === state.ringHover) centerSeg = segs[k];
    }
    var centerPct = total > 0 ? Math.round((centerSeg.count / total) * 100) : 0;
    var legend = "";
    for (var m = 0; m < segs.length; m++) {
      var sg = segs[m];
      var p = total > 0 ? Math.round((sg.count / total) * 1000) / 10 : 0;
      legend += '<button type="button" class="ring-item' + (state.ringHover === sg.key ? " active" : "") + '" data-ring-filter="' + sg.key + '" data-ring-hover="' + sg.key + '">' +
        '<span><span class="dot" style="background:' + sg.color + '"></span>' + esc(sg.label) + '</span>' +
        '<span class="mono"><strong>' + sg.count + '</strong> (' + fmtFr(p) + '%)</span></button>';
    }
    return '<div class="ring-layout">' +
      '<div class="ring-wrap">' +
      '<svg class="ring-svg" viewBox="0 0 120 120">' +
      '<circle cx="60" cy="60" r="' + r + '" fill="none" stroke="var(--surface-alt)" stroke-width="14" />' +
      circles + '</svg>' +
      '<div class="ring-center" id="ring-center">' +
      '<div class="ring-pct mono">' + centerPct + '%</div>' +
      '<div class="ring-sub">' + esc(centerSeg.label.toLowerCase()) + '</div></div></div>' +
      '<div class="ring-legend">' + legend + '</div></div>';
  }

  function renderDistList(rows, color, showDms, filterKey) {
    if (!rows || !rows.length) return '<p class="muted">Aucune donnée groupée.</p>';
    var max = 1;
    for (var i = 0; i < rows.length; i++) if (rows[i].count > max) max = rows[i].count;
    var html = "";
    for (var j = 0; j < rows.length; j++) {
      var r = rows[j];
      var w = Math.max(4, Math.round((r.count / max) * 100));
      var dms = showDms && r.meanDms !== undefined ? " · DMS " + fmtFr(r.meanDms) + " j" : "";
      if (filterKey) {
        html += '<button type="button" class="dist-row clickable" data-filter-key="' + filterKey + '" data-filter-val="' + esc(r.key) + '">';
      } else {
        html += '<div class="dist-row">';
      }
      html += '<div class="dist-head"><span class="dist-lbl" title="' + esc(r.label) + '">' + esc(r.label) + '</span>' +
        '<span class="dist-val mono"><strong>' + r.count + '</strong> (' + fmtFr(r.pct) + '%)' + esc(dms) + '</span></div>' +
        '<div class="dist-track"><div class="dist-fill" style="width:' + w + '%;background:' + color + ';animation-delay:' + (j * 35) + 'ms"></div></div>' +
        (filterKey ? "</button>" : "</div>");
    }
    return html;
  }

  function renderOverview() {
    var val = SUM.valorisation;
    var valText = val ? fmtFr(val.totalDaf) + " €" : "—";
    var valSub = val ? "DAF · " + val.pricedStays + " séj. (OQN " + fmtFr(val.totalOqn) + " €)" : "GMT absent du fichier";
    var dms = SUM.dms || { overall: {}, hc: {}, htp: {} };

    return '<div class="' + (state.animatePanel ? "panel" : "") + '">' +
      '<div class="kpi-strip">' +
      '<div class="kpi clickable" data-go-tab="stays"><div class="kpi-lbl">Séjours</div><div class="kpi-val mono">' + SUM.totalStays + '</div><div class="kpi-sub">' + SUM.hcStays + ' HC · ' + SUM.htpStays + ' HTP' + (SUM.inProgressStays > 0 ? ' · ' + SUM.inProgressStays + ' en cours' : '') + '</div></div>' +
      '<div class="kpi"><div class="kpi-lbl">RHS &amp; Journées</div><div class="kpi-val mono">' + fmtFr(SUM.totalPresenceDays) + '</div><div class="kpi-sub">' + SUM.totalRhs + ' RHS · ' + SUM.totalMonFriDays + ' j lun–ven</div></div>' +
      '<div class="kpi"><div class="kpi-lbl">DMS globale</div><div class="kpi-val mono">' + fmtFr(dms.overall.mean) + ' <span class="kpi-sub">j</span></div><div class="kpi-sub">Méd. ' + fmtFr(dms.overall.median) + ' j · P90 ' + fmtFr(dms.overall.p90) + ' j</div></div>' +
      '<div class="kpi clickable" data-go-tab="quality"><div class="kpi-lbl">Qualité du codage</div><div class="kpi-val mono crit">' + (QUALITY.criticalCount || 0) + '</div><div class="kpi-sub">critiques · ' + (QUALITY.alertCount || 0) + ' alertes · ' + (QUALITY.infoCount || 0) + ' info</div></div>' +
      '<div class="kpi"><div class="kpi-lbl">Points CSAR / j</div><div class="kpi-val mono">' + fmtFr(SUM.avgCsarPointsPerMonFriDay) + '</div><div class="kpi-sub">' + SUM.totalCsarActs + ' actes (' + fmtFr(SUM.avgCsarActsPerStay) + '/séj.)</div></div>' +
      '<div class="kpi"><div class="kpi-lbl">Valorisation ind.</div><div class="kpi-val mono teal">' + esc(valText) + '</div><div class="kpi-sub">' + esc(valSub) + '</div></div>' +
      '</div>' +

      '<div class="grid-75">' +
      '<div class="card"><div class="card-head"><h2>Distribution de la durée de séjour (DMS)</h2><span class="card-meta mono">HC : ' + fmtFr(dms.hc.mean) + ' j (méd. ' + fmtFr(dms.hc.median) + ') · HTP : ' + fmtFr(dms.htp.mean) + ' j</span></div>' +
      '<div class="legend"><span><span class="dot" style="background:var(--teal)"></span>HC</span><span><span class="dot" style="background:var(--amber)"></span>HTP</span></div>' +
      renderDmsHistogram() + '</div>' +
      '<div class="card"><div class="card-head"><h2>Conformité des séjours</h2><button type="button" class="btn-link" data-go-tab="quality">Voir l’audit →</button></div>' +
      '<div id="ring-host">' + renderRing() + '</div>' +
      '<div class="clin-grid">' +
      '<div><div class="kpi-lbl">Âge moyen</div><div class="clin-val mono">' + (SUM.avgAge !== null ? fmtFr(SUM.avgAge) + ' ans' : '—') + '</div></div>' +
      '<div><div class="kpi-lbl">AVQ phy. / cog.</div><div class="clin-val mono">' + fmtFr(SUM.avgAvqPhy) + ' / ' + fmtFr(SUM.avgAvqCog) + '</div></div>' +
      '<div><div class="kpi-lbl">DAS / RHS</div><div class="clin-val mono">' + fmtFr(SUM.avgDasPerRhs) + '</div></div>' +
      '</div></div></div>' +

      '<div class="grid-2">' +
      '<div class="card"><div class="card-head"><h2>Activité hebdomadaire (journées de présence)</h2><span class="card-meta">' + (SUM.weeklyActivity || []).length + ' semaines</span></div>' +
      '<div class="legend"><span><span class="dot" style="background:var(--teal)"></span>Jours HC</span><span><span class="dot" style="background:var(--amber)"></span>Jours HTP</span></div>' +
      renderWeeklyChart() + '</div>' +
      '<div class="card"><div class="card-head"><h2>Principales catégories majeures (CM)</h2><span class="card-meta">Cliquer pour filtrer</span></div>' +
      renderDistList((SUM.cmDistribution || []).slice(0, 7), "var(--teal)", true, "cm") + '</div></div>' +

      '<div class="grid-2">' +
      '<div class="card"><div class="card-head"><h2>Top Groupes Nosologiques (GN)</h2><span class="card-meta">Cliquer pour filtrer</span></div>' +
      renderDistList((SUM.gnDistribution || []).slice(0, 8), "var(--bar-slate)", true, "gn") + '</div>' +
      '<div class="grid-2-tight">' +
      '<div class="card"><div class="card-head"><h2>Lourdeur (GL)</h2></div>' + renderDistList(SUM.glDistribution || [], "var(--teal)", false, "") + '</div>' +
      '<div class="card"><div class="card-head"><h2>Sévérité (GS)</h2></div>' + renderDistList(SUM.gsDistribution || [], "var(--amber)", false, "") + '</div>' +
      '</div></div></div>';
  }

  function renderQuality() {
    var rules = RULES.filter(function (r) {
      return state.qualitySev === "ALL" ? true : r.severity === state.qualitySev;
    });
    var sevCounts = { ALL: RULES.length, critique: 0, alerte: 0, info: 0 };
    for (var i = 0; i < RULES.length; i++) sevCounts[RULES[i].severity] = (sevCounts[RULES[i].severity] || 0) + 1;

    var chips = [
      ["ALL", "Toutes (" + sevCounts.ALL + ")"],
      ["critique", "Critiques (" + sevCounts.critique + ")"],
      ["alerte", "Alertes (" + sevCounts.alerte + ")"],
      ["info", "Infos (" + sevCounts.info + ")"]
    ].map(function (c) {
      return '<button type="button" class="chip' + (state.qualitySev === c[0] ? " active" : "") + '" data-qsev="' + c[0] + '">' + esc(c[1]) + '</button>';
    }).join("");

    var rows = "";
    if (!rules.length) {
      rows = '<tr><td colspan="6" class="empty">Aucune anomalie pour ce niveau de gravité.</td></tr>';
    } else {
      for (var j = 0; j < rules.length; j++) {
        var r = rules[j];
        rows += '<tr>' +
          '<td>' + badgeHtml(r.severity) + '</td>' +
          '<td><strong>' + esc(r.label) + '</strong><div class="sub">' + esc(r.description) + '</div></td>' +
          '<td class="muted">' + esc(r.category) + '</td>' +
          '<td class="num mono">' + r.stayCount + '</td>' +
          '<td class="num mono">' + r.count + '</td>' +
          '<td class="num"><button type="button" class="btn btn-sm" data-jump-rule="' + esc(r.ruleId) + '">Voir séjours →</button></td></tr>';
      }
    }

    var issues = ISSUES.filter(function (x) {
      return state.qualitySev === "ALL" ? true : x.severity === state.qualitySev;
    }).slice(0, 80);
    var issHtml = "";
    for (var k = 0; k < issues.length; k++) {
      var it = issues[k];
      issHtml += '<div class="issue-item">' + badgeHtml(it.severity) +
        '<div style="flex:1"><div><strong class="mono">' + esc(it.numSejour) + '</strong>' + (it.numSemaine ? ' <span class="muted mono">· S' + esc(it.numSemaine) + '</span>' : '') + ' — ' + esc(it.ruleLabel) + '</div>' +
        '<div class="sub">' + esc(it.message) + '</div></div>' +
        '<button type="button" class="btn-link" data-open-stay="' + esc(it.numSejour) + '">Ouvrir</button></div>';
    }

    return '<div class="' + (state.animatePanel ? "panel" : "") + '">' +
      '<div class="card" style="margin-bottom:16px">' +
      '<div class="card-head"><h2>Synthèse des règles qualité (' + (QUALITY.totalIssues || 0) + ' anomalie(s))</h2><div class="chip-group">' + chips + '</div></div>' +
      '<div class="table-wrap"><table><thead><tr><th>Gravité</th><th>Règle &amp; explication</th><th>Catégorie</th><th class="num">Séjours</th><th class="num">Occurr.</th><th class="num">Action</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      (issues.length ? '<div class="card"><div class="card-head"><h2>Détail des anomalies</h2><span class="card-meta">Affichage des ' + issues.length + ' premières occurrences</span></div><div class="issue-list">' + issHtml + '</div></div>' : "") +
      '</div>';
  }

  function renderStayDetail(s) {
    var html = "";
    if (s.issues && s.issues.length) {
      html += '<div class="detail-section-title">Anomalies du séjour (' + s.issues.length + ')</div><div class="issue-list">';
      for (var i = 0; i < s.issues.length; i++) {
        var it = s.issues[i];
        html += '<div class="issue-item">' + badgeHtml(it.severity) +
          '<div><strong>' + esc(it.ruleLabel) + '</strong>' + (it.numSemaine ? ' <span class="muted mono">· S' + esc(it.numSemaine) + '</span>' : '') +
          '<div class="sub">' + esc(it.message) + '</div></div></div>';
      }
      html += '</div>';
    }
    html += '<div class="detail-section-title">Détail hebdomadaire RHS (' + (s.records ? s.records.length : 0) + ')</div>';
    html += '<div class="table-wrap"><table><thead><tr><th>Semaine</th><th>Présence</th><th>MMP / AE / FPPC</th><th>DAS</th><th class="num">AVQ</th><th class="num">CSAR</th><th>GME / GMT</th></tr></thead><tbody>';
    var recs = s.records || [];
    for (var j = 0; j < recs.length; j++) {
      var r = recs[j];
      var csarPts = 0;
      var csarCnt = 0;
      var ca = r.csarActs || [];
      for (var c = 0; c < ca.length; c++) { csarPts += (ca[c].points || 0) * (ca[c].count || 1); csarCnt += ca[c].count || 1; }
      var dasStr = (r.das && r.das.length) ? r.das.join(", ") : "—";
      html += '<tr>' +
        '<td class="mono"><strong>' + esc(r.numSemaine || "—") + '</strong><div class="sub">' + esc(r.typeHosp) + ' · ' + r.presenceDays + ' j</div></td>' +
        '<td>' + presenceDots(r.presence) + '</td>' +
        '<td class="mono">' + esc(r.mmp || "—") + (r.ae ? ' / ' + esc(r.ae) : '') + (r.fppc ? '<div class="sub">FPPC ' + esc(r.fppc) + '</div>' : '') + '</td>' +
        '<td class="mono" style="max-width:200px">' + esc(dasStr) + '</td>' +
        '<td class="num mono">' + (r.avqPhy !== null ? r.avqPhy + ' / ' + (r.avqCog !== null ? r.avqCog : '—') : '—') + '</td>' +
        '<td class="num mono">' + (csarCnt > 0 ? fmtFr(Math.round(csarPts * 10) / 10) + ' pt<div class="sub">' + csarCnt + ' acte(s)</div>' : '—') + '</td>' +
        '<td class="mono teal-tx">' + esc(r.gme || "—") + (r.gmt ? '<div class="sub">GMT ' + esc(r.gmt) + '</div>' : '') + '</td></tr>';
    }
    html += '</tbody></table></div>';
    return html;
  }

  function sortIndicator(field) {
    if (state.sort !== field) return "";
    return state.asc ? " ↑" : " ↓";
  }

  function renderStays() {
    var list = getFilteredStays();
    var totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    var start = (state.page - 1) * PAGE_SIZE;
    var slice = list.slice(start, start + PAGE_SIZE);

    var cmOpts = '<option value="">Toutes CM</option>';
    var cms = SUM.cmDistribution || [];
    for (var i = 0; i < cms.length; i++) {
      cmOpts += '<option value="' + esc(cms[i].key) + '"' + (state.cm === cms[i].key ? " selected" : "") + '>' + esc(cms[i].label) + '</option>';
    }

    var hasFilters = state.hosp !== "ALL" || state.cm || state.gn || state.sev !== "ALL" || state.rule || state.q.trim();
    var rows = "";
    if (!slice.length) {
      rows = '<tr><td colspan="10" class="empty">Aucun séjour ne correspond aux filtres sélectionnés.</td></tr>';
    } else {
      for (var j = 0; j < slice.length; j++) {
        var s = slice[j];
        var isOpen = state.openStay === s.numSejour;
        rows += '<tr class="data-row' + (isOpen ? " open" : "") + '" data-toggle-stay="' + esc(s.numSejour) + '">' +
          '<td><span class="chev">▸</span> ' + badgeHtml(s.worstSeverity) + (s.issues.length ? '<div class="sub mono" style="padding-left:18px">' + s.issues.length + ' anom.</div>' : '') + '</td>' +
          '<td class="mono"><strong>' + esc(s.numSejour) + '</strong><div class="sub">' + esc(s.um || "—") + (s.age !== null ? ' · ' + s.age + ' ans' : '') + '</div></td>' +
          '<td class="mono">' + esc(s.typeHosp) + '</td>' +
          '<td class="mono">' + esc(fmtDateFr(s.entryDate)) + '<div class="sub">' + (s.inProgress ? "en cours" : esc(fmtDateFr(s.exitDate))) + '</div></td>' +
          '<td class="num mono">' + s.calendarDays + '</td>' +
          '<td class="num mono">' + s.presenceDays + '<div class="sub">' + s.weekCount + ' sem.</div></td>' +
          '<td class="mono">' + esc(s.mmp || "—") + (s.ae ? '<div class="sub">AE ' + esc(s.ae) + '</div>' : '') + '</td>' +
          '<td class="mono teal-tx">' + esc(s.gme || "—") + (s.gmt ? '<div class="sub">GMT ' + esc(s.gmt) + '</div>' : '') + '</td>' +
          '<td class="num mono">' + (s.avqPhyLast !== null ? s.avqPhyFirst + '→' + s.avqPhyLast : '—') + '</td>' +
          '<td class="num mono">' + (s.csarPointsPerMonFriDay !== null ? fmtFr(s.csarPointsPerMonFriDay) : '—') + '</td></tr>';
        if (isOpen) {
          rows += '<tr class="detail-row"><td colspan="10">' + renderStayDetail(s) + '</td></tr>';
        }
      }
    }

    var activeChip = "";
    if (state.rule || state.gn) {
      activeChip = '<div class="active-rule-bar"><span>' +
        (state.rule ? 'Filtre règle : <strong>' + esc(ruleLabel(state.rule)) + '</strong>' : '') +
        (state.rule && state.gn ? ' · ' : '') +
        (state.gn ? 'Filtre GN : <strong class="mono">' + esc(state.gn) + '</strong>' : '') +
        '</span><button type="button" class="btn btn-sm" id="btn-clear-special">Retirer</button></div>';
    }

    return '<div class="' + (state.animatePanel ? "panel" : "") + '">' +
      activeChip +
      '<div class="filters">' +
      '<input id="stay-search" class="input" type="search" placeholder="Rechercher séjour, UM, MMP, GME, DAS…" value="' + esc(state.q) + '" />' +
      '<select id="f-hosp" class="select"><option value="ALL"' + (state.hosp === "ALL" ? " selected" : "") + '>Tous modes</option><option value="HC"' + (state.hosp === "HC" ? " selected" : "") + '>HC</option><option value="HTP"' + (state.hosp === "HTP" ? " selected" : "") + '>HTP</option></select>' +
      '<select id="f-cm" class="select">' + cmOpts + '</select>' +
      '<select id="f-sev" class="select"><option value="ALL"' + (state.sev === "ALL" ? " selected" : "") + '>Toutes sévérités</option><option value="critique"' + (state.sev === "critique" ? " selected" : "") + '>Critique</option><option value="alerte"' + (state.sev === "alerte" ? " selected" : "") + '>Alerte</option><option value="info"' + (state.sev === "info" ? " selected" : "") + '>Info</option><option value="ok"' + (state.sev === "ok" ? " selected" : "") + '>Conforme</option></select>' +
      (hasFilters ? '<button type="button" class="btn btn-sm" id="btn-reset-filters">Réinitialiser</button>' : '') +
      '<span class="muted mono" style="margin-left:auto">' + list.length + ' / ' + STAYS.length + ' séjours</span></div>' +
      '<div class="table-wrap"><table><thead><tr>' +
      '<th class="sortable" data-sort="severity">Statut' + sortIndicator("severity") + '</th>' +
      '<th class="sortable" data-sort="numSejour">Séjour / UM' + sortIndicator("numSejour") + '</th>' +
      '<th>Mode</th><th>Dates</th>' +
      '<th class="num sortable" data-sort="dms">DMS (j)' + sortIndicator("dms") + '</th>' +
      '<th class="num sortable" data-sort="days">Prés.' + sortIndicator("days") + '</th>' +
      '<th>MMP / AE</th><th>GME / GMT</th>' +
      '<th class="num sortable" data-sort="avq">AVQ' + sortIndicator("avq") + '</th>' +
      '<th class="num sortable" data-sort="csar">CSAR / j' + sortIndicator("csar") + '</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="pager"><span>Page ' + state.page + ' / ' + totalPages + '</span><div style="display:flex;gap:6px">' +
      '<button type="button" class="btn btn-sm" id="pg-prev"' + (state.page <= 1 ? " disabled" : "") + '>Précédent</button>' +
      '<button type="button" class="btn btn-sm" id="pg-next"' + (state.page >= totalPages ? " disabled" : "") + '>Suivant</button></div></div></div></div>';
  }

  function renderTabs() {
    var btns = [
      ["overview", "Synthèse & Analytics"],
      ["quality", "Qualité du codage (" + (QUALITY.totalIssues || 0) + ")"],
      ["stays", "Séjours (" + STAYS.length + ")"]
    ];
    var html = "";
    for (var i = 0; i < btns.length; i++) {
      html += '<button type="button" class="tab' + (state.tab === btns[i][0] ? " active" : "") + '" data-tab="' + btns[i][0] + '">' + esc(btns[i][1]) + '</button>';
    }
    document.getElementById("tabs").innerHTML = html;
  }

  function render() {
    renderTabs();
    var view = document.getElementById("view");
    if (state.tab === "overview") view.innerHTML = renderOverview();
    else if (state.tab === "quality") view.innerHTML = renderQuality();
    else view.innerHTML = renderStays();
    state.animatePanel = false;
    bindViewEvents();
  }

  function bindViewEvents() {
    var search = document.getElementById("stay-search");
    if (search) {
      search.addEventListener("input", function (e) {
        var pos = e.target.selectionStart;
        state.q = e.target.value;
        state.page = 1;
        render();
        var next = document.getElementById("stay-search");
        if (next) { next.focus(); if (pos !== null) next.setSelectionRange(pos, pos); }
      });
    }
    var fHosp = document.getElementById("f-hosp");
    if (fHosp) fHosp.addEventListener("change", function (e) { state.hosp = e.target.value; state.page = 1; render(); });
    var fCm = document.getElementById("f-cm");
    if (fCm) fCm.addEventListener("change", function (e) { state.cm = e.target.value; state.page = 1; render(); });
    var fSev = document.getElementById("f-sev");
    if (fSev) fSev.addEventListener("change", function (e) { state.sev = e.target.value; state.page = 1; render(); });
    var btnReset = document.getElementById("btn-reset-filters");
    if (btnReset) btnReset.addEventListener("click", function () {
      state.hosp = "ALL"; state.cm = ""; state.gn = ""; state.sev = "ALL"; state.rule = ""; state.q = ""; state.page = 1; render();
    });
    var btnClearSpecial = document.getElementById("btn-clear-special");
    if (btnClearSpecial) btnClearSpecial.addEventListener("click", function () {
      state.rule = ""; state.gn = ""; state.page = 1; render();
    });
    var prev = document.getElementById("pg-prev");
    if (prev) prev.addEventListener("click", function () { if (state.page > 1) { state.page -= 1; render(); } });
    var next = document.getElementById("pg-next");
    if (next) next.addEventListener("click", function () { state.page += 1; render(); });

    // Donut hover (update only ring host to avoid replaying bar animations)
    var ringHost = document.getElementById("ring-host");
    if (ringHost) {
      var segs = ringHost.querySelectorAll("[data-ring], [data-ring-hover]");
      for (var i = 0; i < segs.length; i++) {
        segs[i].addEventListener("mouseenter", function (ev) {
          var key = ev.currentTarget.getAttribute("data-ring") || ev.currentTarget.getAttribute("data-ring-hover");
          if (state.ringHover !== key) {
            state.ringHover = key;
            ringHost.innerHTML = renderRing();
            bindViewEvents();
          }
        });
        segs[i].addEventListener("mouseleave", function () {
          if (state.ringHover !== null) {
            state.ringHover = null;
            ringHost.innerHTML = renderRing();
            bindViewEvents();
          }
        });
      }
    }
  }

  document.addEventListener("click", function (ev) {
    var t = ev.target;
    if (!t || !t.closest) return;

    var tabBtn = t.closest("[data-tab]");
    if (tabBtn) { state.tab = tabBtn.getAttribute("data-tab"); state.animatePanel = true; hideTip(); render(); return; }

    var goTab = t.closest("[data-go-tab]");
    if (goTab) { state.tab = goTab.getAttribute("data-go-tab"); state.animatePanel = true; hideTip(); render(); return; }

    var ringFilter = t.closest("[data-ring-filter]");
    if (ringFilter) {
      state.sev = ringFilter.getAttribute("data-ring-filter");
      state.rule = ""; state.page = 1; state.tab = "stays"; state.animatePanel = true; render(); return;
    }

    var filterRow = t.closest("[data-filter-key]");
    if (filterRow) {
      var fk = filterRow.getAttribute("data-filter-key");
      var fv = filterRow.getAttribute("data-filter-val");
      state.cm = fk === "cm" ? fv : "";
      state.gn = fk === "gn" ? fv : "";
      state.page = 1; state.tab = "stays"; state.animatePanel = true; render(); return;
    }

    var qsev = t.closest("[data-qsev]");
    if (qsev) { state.qualitySev = qsev.getAttribute("data-qsev"); render(); return; }

    var jumpRule = t.closest("[data-jump-rule]");
    if (jumpRule) {
      state.rule = jumpRule.getAttribute("data-jump-rule");
      state.sev = "ALL"; state.page = 1; state.tab = "stays"; state.animatePanel = true; render(); return;
    }

    var openStay = t.closest("[data-open-stay]");
    if (openStay) {
      var id = openStay.getAttribute("data-open-stay");
      state.q = id; state.sev = "ALL"; state.rule = ""; state.hosp = "ALL"; state.cm = ""; state.gn = "";
      state.openStay = id; state.page = 1; state.tab = "stays"; state.animatePanel = true; render(); return;
    }

    var sortTh = t.closest("[data-sort]");
    if (sortTh) {
      var field = sortTh.getAttribute("data-sort");
      if (state.sort === field) state.asc = !state.asc;
      else { state.sort = field; state.asc = field === "numSejour" || field === "severity"; }
      state.page = 1; render(); return;
    }

    var stayRow = t.closest("[data-toggle-stay]");
    if (stayRow) {
      var sid = stayRow.getAttribute("data-toggle-stay");
      state.openStay = state.openStay === sid ? null : sid;
      render(); return;
    }
  });

  document.addEventListener("mouseover", function (ev) {
    var col = ev.target && ev.target.closest ? ev.target.closest("[data-tip-title]") : null;
    if (!col) return;
    var title = col.getAttribute("data-tip-title") || "";
    var rawLines = col.getAttribute("data-tip-lines") || "";
    showTip(ev.clientX, ev.clientY, title, rawLines ? rawLines.split("\\n") : []);
  });
  document.addEventListener("mousemove", function (ev) {
    if (tooltip.classList.contains("show")) moveTip(ev.clientX, ev.clientY);
  });
  document.addEventListener("mouseout", function (ev) {
    var col = ev.target && ev.target.closest ? ev.target.closest("[data-tip-title]") : null;
    if (col && (!ev.relatedTarget || !col.contains(ev.relatedTarget))) hideTip();
  });

  document.getElementById("btn-theme").addEventListener("click", function () {
    state.dark = !state.dark;
    document.documentElement.setAttribute("data-theme", state.dark ? "dark" : "light");
    this.textContent = state.dark ? "Mode clair" : "Mode sombre";
  });
  document.getElementById("btn-print").addEventListener("click", function () {
    window.print();
  });

  // Sous-titre en-tête
  document.getElementById("meta-line").textContent = [
    SRC.sector + " · " + SRC.detectedVersion,
    SRC.parsedLines + " RHS · " + SUM.totalStays + " séjours",
    "Exporté le " + fmtDateTimeFr(DATA.exportedAt)
  ].join(" · ");

  render();
})();
`;

/**
 * Génère un rapport HTML autonome INTERACTIF (100 % hors ligne, aucun appel réseau,
 * CSP stricte autorisant uniquement inline CSS/JS) conservant onglets, infobulles,
 * animations, filtres, tris, recherche, détail hebdomadaire et thème clair/sombre.
 */
export function buildInteractiveDashboardHtmlReport(
  source: Pick<
    RhsSnapshotSource,
    "fileName" | "sector" | "detectedVersion" | "encodingHint" | "parsedLines"
  >,
  summary: RhsDashboardSummary,
  options?: { anonymize?: boolean; exportedAt?: string },
): string {
  const anonymize = Boolean(options?.anonymize);
  const exportedAt = options?.exportedAt || new Date().toISOString();
  const payload = buildInteractivePayload(source, summary, anonymize, exportedAt);
  const safeData = safeJsonForScript(payload);

  return `<!DOCTYPE html>
<html lang="fr" data-theme="light">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:;" />
  <title>Dashboard RHS interactif — ${escapeHtml(source.fileName)}</title>
  <style>${INTERACTIVE_CSS}</style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">DIM</div>
        <div style="min-width:0">
          <h1>${escapeHtml(source.fileName)}</h1>
          <div class="brand-sub">
            <span id="meta-line" class="mono"></span>
            ${anonymize ? '<span class="tag-anon">· Identifiants anonymisés</span>' : ""}
          </div>
        </div>
      </div>
      <div class="top-actions">
        <button type="button" class="btn" id="btn-theme">Mode sombre</button>
        <button type="button" class="btn btn-primary" id="btn-print">Imprimer / PDF</button>
      </div>
    </header>

    <div class="tabs-row">
      <nav class="tabs" id="tabs" aria-label="Sections du dashboard"></nav>
      <div class="privacy-note">Rapport interactif 100 % hors ligne · aucune donnée transmise</div>
    </div>

    <main id="view"></main>

    <footer class="footer">
      Outil DIM · Rapport HTML interactif généré localement (aucune connexion réseau requise) · Imprimable en PDF.
    </footer>
  </div>

  <div class="tooltip" id="tt" role="tooltip"></div>
  <script id="rhs-data" type="application/json">${safeData}</script>
  <script>${INTERACTIVE_JS}</script>
</body>
</html>`;
}
