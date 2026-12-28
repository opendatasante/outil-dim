"use client";

import {
  AlertCircle,
  Calculator,
  Check,
  ChevronDown,
  Euro,
  Info,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Truck,
  Wrench,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeGmtValuation,
  defaultSegurIndexForSector,
  formatEur as fmtEur,
  formatSegurShortLabel,
  getForfaitPeriods,
  getGmtGn,
  getPalliativeVariant,
  isDailyOnlyGmt,
  isShortStayGmt,
  isSingleDayForfait,
  ONC_DAILY_AMOUNT,
  SHORT_STAY_MAX_DAYS,
} from "@/lib/smrCalc";
import {
  MAX_COMPARE_ITEMS,
  SERIES_PALETTE,
} from "@/lib/smrCompare";
import { useLocalStorage } from "@/lib/useLocalStorage";
import { GmtComparatorPanel } from "./GmtComparatorPanel";
import {
  BalneoPtsCard,
  TelereadaptationCard,
  type GmtRowWithWeekly,
} from "./MedicoEcoExtras";
import { useTheme } from "./ThemeProvider";

interface RefTables {
  coefGeo: { label: string; value: number }[];
  coefSegur: { label: string; value: number }[];
  pts: { name: string; amount: number }[];
  transportDaf: { group: string; label: string; tarif: number }[];
  transportOqn: { group: string; label: string; tarif: number }[];
}

function rowKey(r: GmtRowWithWeekly) {
  return `${r.gmt}-${r.gme}`;
}

function ForfaitCurveChart({
  row,
  days,
  factor,
  oncSupplement,
  chartMode,
  onChangeChartMode,
}: {
  row: GmtRowWithWeekly;
  days: number;
  factor: number;
  oncSupplement: boolean;
  chartMode: "total" | "perDay";
  onChangeChartMode: (m: "total" | "perDay") => void;
}) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const [hoverDay, setHoverDay] = useState<number | null>(null);
  const dzf = row.dzf ?? 1;
  const fzf = row.fzf ?? dzf;
  const isSingleDay = isSingleDayForfait(row);
  const dailyOnly = isDailyOnlyGmt(row);
  const isShortStay = isShortStayGmt(row);

  if (isSingleDay) {
    const val = computeGmtValuation(row, 1, factor, { oncSupplement });
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-300">
        Forfait à la journée / séance (HTP) : montant fixe de{" "}
        <strong className="font-mono text-teal-800 dark:text-teal-300">
          {fmtEur(val.perUnitAmount)}
        </strong>{" "}
        par venue (pas de zone basse ni haute).
      </div>
    );
  }

  const periods = getForfaitPeriods(row);
  const maxDay = isShortStay
    ? SHORT_STAY_MAX_DAYS
    : Math.max(
        days + 5,
        fzf + Math.max(10, Math.round(fzf * 0.4)),
        dailyOnly ? 14 : 30,
      );

  // Échantillonnage jour par jour (y compris J0 si sélectionné)
  const startDay = days === 0 ? 0 : 1;
  const allPoints = Array.from({ length: maxDay - startDay + 1 }, (_, i) => {
    const d = startDay + i;
    const res = computeGmtValuation(row, d, factor, {
      weeklyGmt: row.weeklyGmt,
      oncSupplement,
    });
    const val = chartMode === "perDay" ? res.adjustedAmount / Math.max(1, d) : res.adjustedAmount;
    return { d, val, ...res };
  });

  const maxVal = Math.max(...allPoints.map((p) => p.val), 10);
  const W = 460;
  const H = 210;
  const PAD = { top: 20, right: 16, bottom: 32, left: 62 };
  const innerW = W - PAD.left - PAD.right;
  const innerH = H - PAD.top - PAD.bottom;

  const x = (d: number) =>
    PAD.left + ((d - startDay) / Math.max(1, maxDay - startDay)) * innerW;
  const y = (v: number) => PAD.top + innerH - (v / maxVal) * innerH;

  const toPath = (arr: typeof allPoints) =>
    arr
      .map((p, idx) => `${idx === 0 ? "M" : "L"}${x(p.d).toFixed(1)},${y(p.val).toFixed(1)}`)
      .join(" ");

  const lowPts = allPoints.filter((p) => p.d < dzf);
  const midPts = allPoints.filter((p) => p.d >= dzf && p.d <= fzf && p.d <= 90);
  const highPts = allPoints.filter((p) => p.d > fzf && p.d <= 90);
  const cap90Pts = allPoints.filter(
    (p) => p.d >= 90 && !row.gmt.startsWith("7") && !isShortStay,
  );

  const curDay = Math.min(Math.max(startDay, hoverDay ?? days), maxDay);
  const curPt = allPoints.find((p) => p.d === curDay) || allPoints[0];
  const prevPt = allPoints.find((p) => p.d === curDay - 1) || null;
  const yTicks = [0, 0.5, 1].map((t) => maxVal * t);
  const periodFills = isDark
    ? ["#134e4a", "#115e59", "#0f766e"]
    : ["#ccfbf1", "#99f6e4", "#5eead4"];
  const zbFill = isDark ? "#78350f" : "#fef3c7";
  const zhFill = isDark ? "#0c4a6e" : "#e0f2fe";
  const gridStroke = isDark ? "#334155" : "#cbd5e1";
  const axisText = isDark ? "#94a3b8" : "#64748b";
  const tealText = isDark ? "#5eead4" : "#0f766e";
  const cursorStroke = isDark ? "#f1f5f9" : "#0f172a";
  const cursorHalo = isDark ? "#0f172a" : "#ffffff";
  const zbLine = isDark ? "#fbbf24" : "#d97706";
  const zfLine = isDark ? "#2dd4bf" : "#0d9488";
  const zhLine = isDark ? "#38bdf8" : "#0284c7";
  const j90Line = isDark ? "#c084fc" : "#7e22ce";

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * W;
    const ratio = (relX - PAD.left) / innerW;
    const d = Math.round(startDay + ratio * (maxDay - startDay));
    setHoverDay(Math.min(maxDay, Math.max(startDay, d)));
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-950/60">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-slate-700 dark:text-slate-200">Courbe tarifaire</span>
          <div className="flex rounded-md bg-slate-100 p-0.5 text-[10px] font-semibold dark:bg-slate-800">
            <button
              type="button"
              onClick={() => onChangeChartMode("total")}
              className={`rounded px-2 py-0.5 transition ${chartMode === "total"
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
            >
              Total
            </button>
            <button
              type="button"
              onClick={() => onChangeChartMode("perDay")}
              className={`rounded px-2 py-0.5 transition ${chartMode === "perDay"
                ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
            >
              Tarif / jour
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-[10px] font-medium">
          <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-400">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            {dailyOnly ? "Journalière" : "ZB"}
          </span>
          {!dailyOnly && (
            <>
              <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                <span className="h-2 w-2 rounded-full bg-teal-600 dark:bg-teal-400" />
                {periods.length > 1 ? "TZF1/2/3" : "ZF"}
              </span>
              <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-400">
                <span className="h-2 w-2 rounded-full bg-sky-600 dark:bg-sky-400" />
                ZH
              </span>
            </>
          )}
          {isShortStay && (
            <span className="inline-flex items-center gap-1 text-rose-700 dark:text-rose-400">
              Plafond J7
            </span>
          )}
          {maxDay > 90 && !row.gmt.startsWith("7") && !isShortStay && (
            <span className="inline-flex items-center gap-1 text-purple-700 dark:text-purple-400">
              <span className="h-2 w-2 rounded-full bg-purple-600 dark:bg-purple-400" />
              &gt; J90 (7xxx)
            </span>
          )}
        </div>
      </div>

      {curPt && (
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-2.5 py-1.5 font-mono text-[10px] text-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <span>
            <strong className="text-slate-900 dark:text-white">J{curPt.d}</strong> · {curPt.zone}
          </span>
          <div className="flex flex-wrap items-center gap-2.5">
            <span>
              Total : <strong>{fmtEur(curPt.adjustedAmount, 0)}</strong>
            </span>
            <span className="text-teal-700 dark:text-teal-300">
              /jour : <strong>{fmtEur(curPt.perUnitAmount)}</strong>
            </span>
            {prevPt && curPt.d > 1 && (
              <span
                className={
                  curPt.perUnitAmount >= prevPt.perUnitAmount
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-600 dark:text-rose-400"
                }
              >
                Δ/j vs J{prevPt.d} :{" "}
                {curPt.perUnitAmount - prevPt.perUnitAmount >= 0 ? "+" : ""}
                {(curPt.perUnitAmount - prevPt.perUnitAmount).toFixed(1)}€
              </span>
            )}
          </div>
        </div>
      )}

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full cursor-crosshair"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoverDay(null)}
      >
        <rect
          x={x(startDay)}
          y={PAD.top}
          width={Math.max(0, x(Math.min(dzf, maxDay)) - x(startDay))}
          height={innerH}
          fill={zbFill}
          opacity={isDark ? 0.35 : 0.45}
        />
        {!dailyOnly &&
          periods.map((p, idx) => (
            <rect
              key={p.key}
              x={x(p.start)}
              y={PAD.top}
              width={Math.max(
                0,
                x(idx < periods.length - 1 ? periods[idx + 1].start : fzf) - x(p.start),
              )}
              height={innerH}
              fill={periodFills[idx] || periodFills[0]}
              opacity={isDark ? 0.42 : 0.5}
            />
          ))}
        {!dailyOnly && fzf < maxDay && (
          <rect
            x={x(fzf)}
            y={PAD.top}
            width={Math.max(0, x(Math.min(90, maxDay)) - x(fzf))}
            height={innerH}
            fill={zhFill}
            opacity={isDark ? 0.35 : 0.45}
          />
        )}

        {yTicks.map((tv) => (
          <g key={tv}>
            <line
              x1={PAD.left}
              x2={W - PAD.right}
              y1={y(tv)}
              y2={y(tv)}
              stroke={gridStroke}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
            <text x={PAD.left - 6} y={y(tv) + 3} textAnchor="end" fontSize={9} fill={axisText}>
              {chartMode === "perDay"
                ? `${Math.round(tv)}€/j`
                : `${Math.round((tv / 1000) * 10) / 10}k€`}
            </text>
          </g>
        ))}

        {maxDay > 90 && !row.gmt.startsWith("7") && !isShortStay && (
          <>
            <line
              x1={x(90)}
              x2={x(90)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke={j90Line}
              strokeDasharray="4 3"
              strokeWidth={1.2}
            />
            <text x={x(90)} y={PAD.top + 10} textAnchor="middle" fontSize={8.5} fontWeight="bold" fill={j90Line}>
              J90
            </text>
          </>
        )}

        {lowPts.length > 0 && (
          <path
            d={toPath([...lowPts, allPoints.find((p) => p.d === dzf)!].filter(Boolean))}
            fill="none"
            stroke={zbLine}
            strokeWidth={2.2}
          />
        )}
        {!dailyOnly && midPts.length > 0 && (
          <path d={toPath(midPts)} fill="none" stroke={zfLine} strokeWidth={2.5} />
        )}
        {!dailyOnly && highPts.length > 0 && (
          <path
            d={toPath([allPoints.find((p) => p.d === fzf)!, ...highPts].filter(Boolean))}
            fill="none"
            stroke={zhLine}
            strokeWidth={2.2}
          />
        )}
        {cap90Pts.length > 1 && (
          <path d={toPath(cap90Pts)} fill="none" stroke={j90Line} strokeWidth={2.2} />
        )}

        {curPt && (
          <>
            <line
              x1={x(curPt.d)}
              x2={x(curPt.d)}
              y1={PAD.top}
              y2={PAD.top + innerH}
              stroke={cursorStroke}
              strokeWidth={1.2}
              strokeDasharray="2 2"
            />
            <circle
              cx={x(curPt.d)}
              cy={y(curPt.val)}
              r={5}
              fill={hoverDay !== null ? cursorStroke : tealText}
              stroke={cursorHalo}
              strokeWidth={2}
            />
          </>
        )}

        <text x={x(startDay)} y={H - 12} textAnchor="start" fontSize={9} fill={axisText}>
          {startDay}j
        </text>
        {!dailyOnly &&
          periods.map((p, idx) => (
            <text
              key={`lbl-${p.key}`}
              x={x(p.start)}
              y={H - 12}
              textAnchor="middle"
              fontSize={8.5}
              fontWeight={idx === 0 ? "bold" : "normal"}
              fill={tealText}
            >
              {p.start}j
            </text>
          ))}
        {!dailyOnly && fzf !== dzf && fzf <= maxDay && (
          <text x={x(fzf)} y={H - 12} textAnchor="middle" fontSize={9} fontWeight="bold" fill={tealText}>
            {fzf}j
          </text>
        )}
        <text x={x(maxDay)} y={H - 12} textAnchor="end" fontSize={9} fill={axisText}>
          {maxDay}j
        </text>
      </svg>
    </div>
  );
}

export function MedicoEcoTab() {
  const [sector, setSector] = useLocalStorage<"daf" | "oqn">("dim:eco:sector", "daf");
  const [mode, setMode] = useLocalStorage<"all" | "htp" | "hc">("dim:eco:mode", "all");
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<GmtRowWithWeekly[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refs, setRefs] = useState<RefTables | null>(null);
  const refsRequestedRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  const [selected, setSelected] = useState<GmtRowWithWeekly | null>(null);
  const [compareList, setCompareList] = useState<GmtRowWithWeekly[]>([]);
  const [compareRefKey, setCompareRefKey] = useState<string | null>(null);
  const [days, setDays] = useLocalStorage<number>("dim:eco:days", 30);
  const [chartMode, setChartMode] = useLocalStorage<"total" | "perDay">("dim:eco:chartMode", "perDay");
  const [geoIdx, setGeoIdx] = useLocalStorage<number>("dim:eco:geoIdx", -1);
  const [segurIdx, setSegurIdx] = useLocalStorage<number>("dim:eco:segurIdx", 0);
  const [honorairePct, setHonorairePct] = useLocalStorage<number>("dim:eco:honPct", 0);
  const [oncEnabled, setOncEnabled] = useLocalStorage<boolean>("dim:eco:onc", false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [showPtsList, setShowPtsList] = useState(false);
  const [showTransportList, setShowTransportList] = useState(false);
  const [transportCounts, setTransportCounts] = useState<Record<string, number>>({});
  const activeExtraOptionsCount = (honorairePct !== 0 ? 1 : 0) + (oncEnabled ? 1 : 0);

  const fetchTarifs = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const withRefs = !refsRequestedRef.current;
    if (withRefs) refsRequestedRef.current = true;

    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams({
        sector,
        mode,
        limit: "60",
      });
      if (q.trim()) sp.set("q", q.trim());
      if (withRefs) sp.set("refs", "1");
      const res = await fetch(`/api/tarifs-smr?${sp.toString()}`, {
        signal: controller.signal,
      });
      if (!res.ok) {
        if (withRefs) refsRequestedRef.current = false;
        setError(`Impossible de charger les tarifs SMR (${res.status}).`);
        return;
      }
      const data = await res.json();
      const nextRows = (data.results || []) as GmtRowWithWeekly[];
      setRows(nextRows);
      setTotal(data.total || 0);
      if (data.refs) {
        setRefs(data.refs);
      }
      setSelected((prev) => {
        if (prev && nextRows.some((r) => rowKey(r) === rowKey(prev))) return prev;
        return nextRows[0] || null;
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (withRefs) refsRequestedRef.current = false;
      setError("Erreur réseau lors du chargement des tarifs SMR.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, [sector, mode, q]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchTarifs();
    }, 180);
    return () => {
      clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [fetchTarifs]);

  const coefGeo =
    geoIdx >= 0 && refs?.coefGeo[geoIdx] ? refs.coefGeo[geoIdx].value : 0;
  const coefSegur =
    segurIdx >= 0 && refs?.coefSegur[segurIdx] ? refs.coefSegur[segurIdx].value : 0;
  const coefHon = honorairePct / 100;
  const totalFactor = (1 + coefGeo) * (1 + coefSegur) * (1 + coefHon);

  const isSelectedSingleDay = selected ? isSingleDayForfait(selected) : false;
  const isSelectedDailyOnly = selected ? isDailyOnlyGmt(selected) : false;
  const isSelectedShortStay = selected ? isShortStayGmt(selected) : false;

  const effectiveDays = isSelectedSingleDay ? Math.max(1, days) : Math.max(0, days);

  const valuation = useMemo(() => {
    if (!selected) return null;
    return computeGmtValuation(selected, effectiveDays, totalFactor, {
      weeklyGmt: selected.weeklyGmt,
      oncSupplement: oncEnabled,
      coefHonoraire: coefHon,
    });
  }, [selected, effectiveDays, totalFactor, oncEnabled, coefHon]);

  const transportList = sector === "oqn" ? refs?.transportOqn : refs?.transportDaf;

  const transportTotalBase = useMemo(() => {
    if (!transportList) return 0;
    return transportList.reduce((acc, t) => {
      const k = `${t.group}-${t.label}`;
      return acc + (transportCounts[k] || 0) * t.tarif;
    }, 0);
  }, [transportList, transportCounts]);

  const transportTotalAdjusted = transportTotalBase * totalFactor;
  const grandTotalAdjusted = (valuation?.adjustedAmount ?? 0) + transportTotalAdjusted;

  const toggleCompare = useCallback((r: GmtRowWithWeekly) => {
    const k = rowKey(r);
    setCompareList((prev) => {
      const exists = prev.some((x) => rowKey(x) === k);
      if (exists) {
        const next = prev.filter((x) => rowKey(x) !== k);
        setCompareRefKey((rk) => (rk === k ? (next[0] ? rowKey(next[0]) : null) : rk));
        return next;
      }
      if (prev.length >= MAX_COMPARE_ITEMS) return prev;
      if (prev.length === 0) setCompareRefKey(k);
      return [...prev, r];
    });
  }, []);

  const removeCompareKey = useCallback((k: string) => {
    setCompareList((prev) => {
      const next = prev.filter((x) => rowKey(x) !== k);
      setCompareRefKey((rk) => (rk === k ? (next[0] ? rowKey(next[0]) : null) : rk));
      return next;
    });
  }, []);

  const clearCompare = useCallback(() => {
    setCompareList([]);
    setCompareRefKey(null);
  }, []);

  return (
    <div className="space-y-5">
      {/* Header / Search / Inline simulation parameters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900 dark:text-slate-100">
              <Euro className="h-5 w-5 text-teal-600 dark:text-teal-400" />
              Tarifs GMT / GME SMR 2026
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Arrêté tarifaire SMR 2026 · Dotation de transition :{" "}
              <strong className="text-slate-700 dark:text-slate-200">50 % en 2026</strong> (25 % en
              2027, fin en 2028)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
              {(["daf", "oqn"] as const).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    if (s === sector) return;
                    setSector(s);
                    setSelected(null);
                    setCompareList([]);
                    setCompareRefKey(null);
                    if (refs?.coefSegur) {
                      setSegurIdx(defaultSegurIndexForSector(s, refs.coefSegur));
                    }
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-semibold uppercase transition ${sector === s
                    ? "bg-white text-teal-700 shadow-xs dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                    }`}
                >
                  {s === "daf" ? "DAF (Public / EBNL)" : "OQN (Privé luc.)"}
                </button>
              ))}
            </div>

            <select
              aria-label="Mode d'hospitalisation"
              value={mode}
              onChange={(e) => setMode(e.target.value as "all" | "htp" | "hc")}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value="all">Tous modes (HC & HTP)</option>
              <option value="hc">Hospitalisation complète (HC)</option>
              <option value="htp">Hospitalisation à temps partiel (HTP)</option>
            </select>
          </div>
        </div>

        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Rechercher un GMT (ex: 0006, 7000, 8001), un GME (ex: 0106SA2) ou un libellé…"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-teal-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:bg-slate-900"
          />
          {q && (
            <button
              aria-label="Effacer la recherche GMT"
              onClick={() => setQ("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Dedicated simulation parameters bar */}
        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3 dark:border-slate-800">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
            <SlidersHorizontal className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
            Simulation :
          </span>

          <div className="flex items-center gap-1.5">
            <label htmlFor="eco-units-input" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              {isSelectedSingleDay ? "Venues" : "Durée (j)"}
            </label>
            <input
              id="eco-units-input"
              type="number"
              min={isSelectedSingleDay ? 1 : 0}
              max={365}
              value={effectiveDays}
              onChange={(e) => {
                const raw = Number(e.target.value);
                setDays(Number.isNaN(raw) ? 0 : Math.min(365, Math.max(isSelectedSingleDay ? 1 : 0, raw)));
              }}
              className="w-20 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-900"
            />
            {selected?.dzf && !isSelectedSingleDay && !isSelectedDailyOnly && (
              <button
                type="button"
                onClick={() =>
                  setDays(Math.round((selected.dzf! + (selected.fzf || selected.dzf!)) / 2))
                }
                title="Caler la durée au milieu de la zone forfaitaire"
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[10px] font-medium text-slate-600 transition hover:border-teal-300 hover:bg-teal-50 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-700 dark:hover:bg-teal-950/50 dark:hover:text-teal-300"
              >
                Milieu ZF
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="eco-geo" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Géo
            </label>
            <select
              id="eco-geo"
              value={geoIdx}
              onChange={(e) => setGeoIdx(Number(e.target.value))}
              className="max-w-[190px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value={-1}>Métropole (0 %)</option>
              {(refs?.coefGeo || []).map((c, idx) => (
                <option key={c.label} value={idx}>
                  {c.label} (+{(c.value * 100).toFixed(0)} %)
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="eco-segur" className="text-xs font-medium text-slate-600 dark:text-slate-300">
              Statut
            </label>
            <select
              id="eco-segur"
              value={segurIdx}
              onChange={(e) => setSegurIdx(Number(e.target.value))}
              className="max-w-[200px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <option value={-1}>Aucun (0 %)</option>
              {(refs?.coefSegur || []).map((c, idx) => (
                <option key={c.label} value={idx}>
                  {formatSegurShortLabel(c.label)} ({c.value >= 0 ? "+" : ""}
                  {(c.value * 100).toFixed(2)} %)
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreOptions((v) => !v)}
            aria-expanded={showMoreOptions}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
              showMoreOptions || activeExtraOptionsCount > 0
                ? "border-teal-300 bg-teal-50/70 text-teal-800 dark:border-teal-700 dark:bg-teal-950/40 dark:text-teal-200"
                : "border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:bg-slate-700"
            }`}
          >
            {showMoreOptions ? "− d'options" : "+ d'options"}
            {!showMoreOptions && activeExtraOptionsCount > 0 && (
              <span className="rounded-full bg-teal-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white dark:bg-teal-500">
                {activeExtraOptionsCount}
              </span>
            )}
          </button>

          {showMoreOptions && (
            <>
              <div className="flex items-center gap-1.5">
                <label htmlFor="eco-hon" className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Honoraires (%)
                </label>
                <input
                  id="eco-hon"
                  type="number"
                  step="0.1"
                  min={-50}
                  max={10}
                  value={honorairePct}
                  onChange={(e) => setHonorairePct(Number(e.target.value) || 0)}
                  title="Coefficient honoraires (notifié par l'ARS, LFSS 2026)"
                  className="w-16 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                />
              </div>

              <label
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-fuchsia-200 bg-fuchsia-50/70 px-2.5 py-1.5 text-xs font-semibold text-fuchsia-800 dark:border-fuchsia-800/70 dark:bg-fuchsia-950/40 dark:text-fuchsia-200"
                title="Supplément Cancérologie 2026 (17 €/jour, UM 62C ou 56C, 8 GN éligibles)"
              >
                <input
                  type="checkbox"
                  checked={oncEnabled}
                  onChange={(e) => setOncEnabled(e.target.checked)}
                  className="accent-fuchsia-600"
                />
                Suppl. ONC (+{ONC_DAILY_AMOUNT} €/j)
              </label>
            </>
          )}
        </div>
      </div>

      {/* Multi-GMT Comparator Panel (up to 6 GMTs) */}
      <GmtComparatorPanel
        items={compareList}
        activeRow={selected}
        refKey={compareRefKey}
        days={effectiveDays}
        factor={totalFactor}
        sector={sector}
        oncSupplement={oncEnabled}
        transportAdjusted={transportTotalAdjusted}
        onSetRefKey={setCompareRefKey}
        onRemoveItem={removeCompareKey}
        onAddActive={() => {
          if (selected) toggleCompare(selected);
        }}
        onClearAll={clearCompare}
        onSelectDay={(d) => setDays(isSelectedSingleDay ? Math.max(1, d) : Math.max(0, d))}
      />

      {/* Main Split: GMT Table + Valuation & Curve */}
      <div className="grid items-start gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              <strong className="text-slate-800 dark:text-slate-100">{total.toLocaleString("fr-FR")}</strong> GMT
              {total > rows.length ? ` · affichage des ${rows.length} premiers` : ""}
            </span>
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-600 dark:text-teal-400" />}
          </div>
          <div className="scrollbar-thin max-h-[560px] divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
            {error && (
              <div className="flex items-start gap-2 bg-rose-50 px-4 py-3 text-xs text-rose-700 dark:bg-rose-950/60 dark:text-rose-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
            {!error && rows.length === 0 && !loading && (
              <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucun GMT ne correspond à votre recherche.
              </div>
            )}
            {rows.map((r) => {
              const k = rowKey(r);
              const active = selected ? rowKey(selected) === k : false;
              const cmpIdx = compareList.findIndex((x) => rowKey(x) === k);
              const isPinned = cmpIdx >= 0;
              const cmpColor = isPinned ? SERIES_PALETTE[cmpIdx % SERIES_PALETTE.length] : null;
              const compareFull = !isPinned && compareList.length >= MAX_COMPARE_ITEMS;
              const singleDay = isSingleDayForfait(r);
              const dailyOnly = isDailyOnlyGmt(r);
              const shortStay = isShortStayGmt(r);
              const pall = getPalliativeVariant(r);
              const isWeeklyPall = r.gmt.startsWith("7") && getGmtGn(r) === "2303";
              const zfLabel = singleDay
                ? "HTP · / venue"
                : dailyOnly
                  ? `Journalière · ${fmtEur(r.szb)}/j`
                  : `ZF: ${r.dzf ?? "—"}-${r.fzf ?? "—"}j`;
              return (
                <div
                  key={`${sector}-${k}`}
                  className={`flex items-start justify-between gap-2 px-4 py-3 transition ${active
                    ? "bg-teal-50/70 dark:bg-teal-950/35"
                    : "hover:bg-slate-50 dark:hover:bg-slate-800/60"
                    }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelected(r)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded bg-teal-600 px-2 py-0.5 font-mono text-xs font-bold text-white">
                          GMT {r.gmt}
                        </span>
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          GME {r.gme}
                        </span>
                        {dailyOnly && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            Sans ZF
                          </span>
                        )}
                        {shortStay && (
                          <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-800 dark:bg-rose-950/70 dark:text-rose-300">
                            ≤ 7 j
                          </span>
                        )}
                        {pall && (
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              pall.code === "usp"
                                ? "bg-fuchsia-100 text-fuchsia-800 dark:bg-fuchsia-950/70 dark:text-fuchsia-300"
                                : pall.code === "lisp"
                                  ? "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300"
                                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
                            }`}
                          >
                            {pall.shortLabel}
                          </span>
                        )}
                        {isWeeklyPall && (
                          <span className="rounded bg-purple-100 px-1.5 py-0.5 text-[10px] font-semibold text-purple-800 dark:bg-purple-950/70 dark:text-purple-300">
                            Tarif unique
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                        <span className="text-slate-500 dark:text-slate-400">{zfLabel}</span>
                        <span className="font-bold text-teal-700 dark:text-teal-300">
                          {dailyOnly ? `${fmtEur(r.szb)}` : fmtEur(r.tzf1)}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-700 dark:text-slate-200">{r.label}</p>
                  </button>
                  <button
                    type="button"
                    disabled={compareFull}
                    onClick={() => toggleCompare(r)}
                    title={
                      isPinned
                        ? "Retirer du comparateur"
                        : compareFull
                          ? `Maximum de ${MAX_COMPARE_ITEMS} GMT atteint`
                          : "Ajouter au comparateur"
                    }
                    aria-label={
                      isPinned
                        ? `Retirer GMT ${r.gmt} du comparateur`
                        : `Ajouter GMT ${r.gmt} au comparateur`
                    }
                    className={`mt-0.5 inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2 py-1 text-[11px] font-medium transition disabled:cursor-not-allowed disabled:opacity-45 ${
                      isPinned && cmpColor
                        ? `${cmpColor.ringClass} ${cmpColor.softBgClass} ${cmpColor.textClass}`
                        : "border-slate-200 bg-white text-slate-600 hover:border-teal-400 hover:text-teal-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:border-teal-600 dark:hover:text-teal-300"
                    }`}
                  >
                    {isPinned && cmpColor ? (
                      <>
                        <span className={`h-2 w-2 rounded-full ${cmpColor.dotClass}`} />
                        <span className="font-mono font-bold">{cmpColor.tag}</span>
                        <Check className="h-3 w-3" />
                      </>
                    ) : (
                      <>
                        <Plus className="h-3 w-3" />
                        Comparer
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Detail + Curve */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:sticky lg:top-[76px] lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              <Calculator className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Valorisation ({sector.toUpperCase()}) · {effectiveDays}{" "}
              {isSelectedSingleDay
                ? `venue${effectiveDays > 1 ? "s" : ""}`
                : `jour${effectiveDays > 1 ? "s" : ""}`}
              {valuation?.isShortStayOutOfRange && (
                <span className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                  (plaf. {SHORT_STAY_MAX_DAYS} j)
                </span>
              )}
            </h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              Facteur × {totalFactor.toFixed(4)}
            </span>
          </div>

          {!selected || !valuation ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Sélectionnez un GMT dans la liste pour visualiser ses forfaits et simuler la recette brute.
            </p>
          ) : (
            <div className="mt-3 space-y-4">
              <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-800/70 dark:bg-teal-950/40">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-teal-800 dark:text-teal-300">
                      GMT {selected.gmt} · GME {selected.gme}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        valuation.periodKey === "J7_CAP"
                          ? "bg-rose-600 text-white"
                          : valuation.periodKey === "ZB"
                            ? "bg-amber-600 text-white"
                            : valuation.periodKey === "ZH"
                              ? "bg-sky-700 text-white"
                              : valuation.periodKey === "J90+"
                                ? "bg-purple-700 text-white"
                                : "bg-teal-700 text-white"
                      }`}
                    >
                      {valuation.zone}
                    </span>
                    {valuation.palliativeVariant && (
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          valuation.palliativeVariant.code === "usp"
                            ? "bg-fuchsia-700 text-white"
                            : valuation.palliativeVariant.code === "lisp"
                              ? "bg-indigo-700 text-white"
                              : "bg-slate-600 text-white"
                        }`}
                      >
                        {valuation.palliativeVariant.shortLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-2xl font-bold text-teal-900 dark:text-teal-100">
                      {fmtEur(grandTotalAdjusted)}
                    </p>
                    <p className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                      {fmtEur(valuation.perUnitAmount)} {valuation.unitLabel}
                      {transportTotalAdjusted > 0 ? ` · + ${fmtEur(transportTotalAdjusted)} transport` : ""}
                    </p>
                  </div>
                </div>
                <p className="mt-1 text-xs text-slate-700 dark:text-slate-200">{selected.label}</p>
                <p className="mt-1.5 text-[11px] text-teal-800 dark:text-teal-300">
                  Base : {valuation.formula}
                </p>

                {valuation.oncEligible && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-fuchsia-800 dark:text-fuchsia-300">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    {oncEnabled
                      ? `Supplément ONC inclus (GN ${getGmtGn(selected)}, UM 62C/56C) : +${fmtEur(valuation.oncAdjusted)} (${effectiveDays} × ${ONC_DAILY_AMOUNT} € × facteur)`
                      : `GN ${getGmtGn(selected)} éligible au supplément Cancérologie ONC (17 €/j si UM 62C ou 56C).`}
                  </p>
                )}

                {valuation.shortStayWarning && (
                  <div
                    role="alert"
                    className="mt-2.5 rounded-lg border border-rose-300 bg-rose-50/90 p-2.5 text-[11px] text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200"
                  >
                    <div className="flex items-start gap-1.5">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-600 dark:text-rose-400" />
                      <div className="space-y-1.5">
                        <p className="font-medium leading-snug">{valuation.shortStayWarning}</p>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setDays(SHORT_STAY_MAX_DAYS)}
                            className="rounded-md border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-800 transition hover:bg-rose-100 dark:border-rose-700 dark:bg-rose-900/50 dark:text-rose-100 dark:hover:bg-rose-900"
                          >
                            Borner à {SHORT_STAY_MAX_DAYS} j
                          </button>
                          <button
                            type="button"
                            onClick={() => setQ(selected.gme)}
                            className="rounded-md border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-rose-800 transition hover:bg-rose-100 dark:border-rose-700 dark:bg-rose-900/50 dark:text-rose-100 dark:hover:bg-rose-900"
                          >
                            Voir GME {selected.gme}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {valuation.dailyOnlyReason && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-amber-800 dark:text-amber-300">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    {valuation.dailyOnlyReason}
                  </p>
                )}

                {valuation.palliativeVariant && (
                  <p className="mt-1 text-[10px] text-slate-600 dark:text-slate-400">
                    Distinction Base / LISP / USP déduite du triplet tarifaire SMR 2026 (ratios constants 1,00× / 1,30× / 1,50× — libellés identiques dans l&apos;annexe Excel).
                  </p>
                )}

                {valuation.isCappedAt90 && (
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] text-purple-800 dark:text-purple-300">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    Séjour &gt; 90 j : GMT principal plafonné à J90 + {valuation.extraDaysAfter90} j en{" "}
                    {selected.weeklyGmt
                      ? `GMT hebdo ${selected.weeklyGmt.gmt} (${fmtEur(valuation.weeklyExtraAdjusted)} ajusté)`
                      : "tarif journalier SZH"}
                    .
                  </p>
                )}
              </div>

              <ForfaitCurveChart
                row={selected}
                days={effectiveDays}
                factor={totalFactor}
                oncSupplement={oncEnabled}
                chartMode={chartMode}
                onChangeChartMode={setChartMode}
              />

              {/* Threshold grid */}
              {isSelectedSingleDay ? (
                <div className="rounded-lg border border-teal-200 bg-teal-50/60 p-3 dark:border-teal-800/60 dark:bg-teal-950/35">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-teal-800 dark:text-teal-300">
                        TZF1 · Forfait par venue
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        Ajusté : {fmtEur((selected.tzf1 ?? 0) * totalFactor)} / venue
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-teal-900 dark:text-teal-100">
                      {fmtEur(selected.tzf1)}
                    </div>
                  </div>
                </div>
              ) : isSelectedDailyOnly ? (
                <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 dark:border-amber-800/60 dark:bg-amber-950/35">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                        Tarification journalière pure (sans zone forfaitaire)
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-400">
                        Ajusté : {fmtEur((selected.szb ?? 0) * totalFactor)} / jour ·{" "}
                        {isSelectedShortStay
                          ? `Plafond réglementaire : ${SHORT_STAY_MAX_DAYS} j = ${fmtEur((selected.szb ?? 0) * SHORT_STAY_MAX_DAYS)} brut`
                          : `Référence table : ${selected.dzf} j = ${fmtEur(selected.tzb)}`}
                      </div>
                    </div>
                    <div className="font-mono text-sm font-bold text-amber-900 dark:text-amber-100">
                      {fmtEur(selected.szb)} / j
                    </div>
                  </div>
                </div>
              ) : (
                <div
                  className={`grid grid-cols-2 gap-2 ${valuation.periods.length > 1 ? "sm:grid-cols-5" : "sm:grid-cols-3"
                    }`}
                >
                  <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 dark:border-amber-800/60 dark:bg-amber-950/35">
                    <div className="text-[10px] font-semibold uppercase text-amber-800 dark:text-amber-300">
                      Zone basse (&lt; {selected.dzf ?? "—"}j)
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                      {fmtEur(selected.tzb)}
                    </div>
                    <div className="font-mono text-[10px] text-slate-600 dark:text-slate-400">
                      −{fmtEur(selected.szb)} / j
                    </div>
                  </div>

                  {valuation.periods.map((p) => {
                    const isActive = valuation.periodKey === p.key;
                    const rangeLabel = p.start === p.end ? `${p.start}j` : `${p.start}–${p.end}j`;
                    return (
                      <div
                        key={p.key}
                        className={`rounded-lg border p-2.5 ${isActive
                          ? "border-teal-500 bg-teal-100/70 ring-1 ring-teal-500/30 dark:border-teal-500 dark:bg-teal-950/70"
                          : "border-teal-200 bg-teal-50/60 dark:border-teal-800/60 dark:bg-teal-950/35"
                          }`}
                      >
                        <div className="text-[10px] font-semibold uppercase text-teal-800 dark:text-teal-300">
                          {p.key} ({rangeLabel})
                        </div>
                        <div className="mt-1 font-mono text-xs font-bold text-teal-900 dark:text-teal-100">
                          {fmtEur(p.amount)}
                        </div>
                        <div className="font-mono text-[10px] text-teal-700 dark:text-teal-300">
                          Ajusté : {fmtEur(p.amount * totalFactor, 0)}
                        </div>
                      </div>
                    );
                  })}

                  <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-2.5 dark:border-sky-800/60 dark:bg-sky-950/35">
                    <div className="text-[10px] font-semibold uppercase text-sky-800 dark:text-sky-300">
                      Zone haute (&gt; {selected.fzf ?? "—"}j)
                    </div>
                    <div className="mt-1 font-mono text-xs font-bold text-slate-900 dark:text-slate-100">
                      +{fmtEur(selected.szh)}
                    </div>
                    <div className="font-mono text-[10px] text-slate-600 dark:text-slate-400">
                      SZH / j jusqu’à J90
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Calculators: Balnéothérapie PTS + Téléréadaptation HTP */}
      <div className="grid items-start gap-4 md:grid-cols-2">
        <BalneoPtsCard />
        <TelereadaptationCard
          selectedHtpTarif={isSelectedSingleDay ? (selected?.tzf1 ?? null) : null}
          factor={totalFactor}
        />
      </div>

      {/* Reference Tables (PTS + Suppléments transport intégrés au total) */}
      {refs && (
        <div className="grid items-start gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setShowPtsList((v) => !v)}
              aria-expanded={showPtsList}
              className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Wrench className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Forfaits PTS ({refs.pts.length})
              </h3>
              <ChevronDown
                className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${showPtsList ? "rotate-180" : ""}`}
              />
            </button>
            {showPtsList && (
              <div className="border-t border-slate-100 px-4 pb-4 pt-1 dark:border-slate-800">
                <div className="scrollbar-thin max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs dark:divide-slate-800">
                  {refs.pts.map((p) => (
                    <div key={p.name} className="flex items-start justify-between gap-2 py-2">
                      <span className="text-slate-700 dark:text-slate-300">
                        {p.name}
                        {p.name.toLowerCase().includes("balnéo") && (
                          <span className="ml-1.5 text-[10px] text-slate-400">(part variable / m³)</span>
                        )}
                      </span>
                      <span className="shrink-0 font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {fmtEur(p.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setShowTransportList((v) => !v)}
              aria-expanded={showTransportList}
              className="flex w-full items-center justify-between gap-2 rounded-2xl px-4 py-3 text-left transition hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
            >
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Truck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                Suppléments transport ({sector.toUpperCase()})
              </h3>
              <div className="flex items-center gap-2">
                {transportTotalBase > 0 && (
                  <span className="rounded-full bg-teal-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                    +{fmtEur(transportTotalAdjusted)}
                  </span>
                )}
                <ChevronDown
                  className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${showTransportList ? "rotate-180" : ""}`}
                />
              </div>
            </button>
            {showTransportList && (
              <div className="border-t border-slate-100 px-4 pb-4 pt-2 dark:border-slate-800">
                {transportTotalBase > 0 && (
                  <div className="mb-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => setTransportCounts({})}
                      className="text-[11px] font-medium text-teal-700 hover:underline dark:text-teal-300"
                    >
                      Réinitialiser (+{fmtEur(transportTotalAdjusted)})
                    </button>
                  </div>
                )}
                <div className="scrollbar-thin max-h-60 divide-y divide-slate-100 overflow-y-auto text-xs dark:divide-slate-800">
                  {(transportList || []).map((t, i) => {
                    const k = `${t.group}-${t.label}`;
                    const cnt = transportCounts[k] || 0;
                    const isSt4 = t.group.toUpperCase().includes("ST4");
                    return (
                      <div
                        key={`${k}-${i}`}
                        className="flex items-center justify-between gap-2 py-2"
                      >
                        <div className="min-w-0">
                          <span className="mr-1.5 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {t.group}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">{t.label}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {fmtEur(t.tarif)}
                          </span>
                          <input
                            type="number"
                            aria-label={`Quantité ${t.group} ${t.label}`}
                            min={0}
                            max={isSt4 ? 1 : 20}
                            value={cnt}
                            onChange={(e) => {
                              const v = Math.max(
                                0,
                                Math.min(isSt4 ? 1 : 20, Number(e.target.value) || 0),
                              );
                              setTransportCounts((prev) => ({ ...prev, [k]: v }));
                            }}
                            className="w-12 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-center font-mono text-xs font-semibold text-slate-900 focus:border-teal-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:focus:bg-slate-800"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
