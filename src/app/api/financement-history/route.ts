import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  buildDafOqnComparisonRows,
  filterAddedRemovedGmt,
  filterAndSortCompareRows,
  filterAndSortModifiedGmt,
  toOverview,
  type FinancementCompareRow,
  type FinancementHistoryFull,
  type FinancementHistoryOverview,
  type FinancementSortKey,
} from "@/lib/financementHistory";

const HISTORY_PATH = path.join(
  process.cwd(),
  "data",
  "generated",
  "financement_history.json",
);

let cachedFull: FinancementHistoryFull | null = null;
let cachedOverview: FinancementHistoryOverview | null = null;
const cachedCompare = new Map<string, FinancementCompareRow[]>();

function loadHistory(): FinancementHistoryFull {
  if (cachedFull) return cachedFull;
  cachedFull = JSON.parse(
    fs.readFileSync(HISTORY_PATH, "utf8"),
  ) as FinancementHistoryFull;
  return cachedFull;
}

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const full = loadHistory();
  const transitionId = sp.get("transition");

  // Par défaut : synthèse légère (documents, KPIs, CM, transport, coefs, PTS, notices)
  if (!transitionId) {
    if (!cachedOverview) cachedOverview = toOverview(full);
    return NextResponse.json(cachedOverview);
  }

  const transition = full.transitions.find((t) => t.id === transitionId);
  if (!transition) {
    return NextResponse.json(
      { error: `Transition inconnue : ${transitionId}` },
      { status: 404 },
    );
  }

  const sectorParam = sp.get("sector");
  const sector =
    sectorParam === "oqn" || sectorParam === "compare" ? sectorParam : "daf";
  const kindParam = sp.get("kind");
  const kind =
    kindParam === "added" || kindParam === "removed" ? kindParam : "modified";
  const q = sp.get("q") || "";
  const cm = sp.get("cm") || "";
  const modeParam = sp.get("mode");
  const mode = modeParam === "hc" || modeParam === "htp" ? modeParam : "all";
  const onlyTarif = sp.get("onlyTarif") === "1";
  const sortParam = sp.get("sort");
  const sort: FinancementSortKey =
    sortParam === "deltaDesc" ||
    sortParam === "deltaAsc" ||
    sortParam === "gmt"
      ? sortParam
      : "absDelta";
  const offset = Math.max(0, Number(sp.get("offset") || 0) || 0);
  const limit = Math.min(Math.max(1, Number(sp.get("limit") || 50) || 50), 200);

  if (sector === "compare") {
    let compRows = cachedCompare.get(transition.id);
    if (!compRows) {
      compRows = buildDafOqnComparisonRows(
        transition.sectors.daf.modified,
        transition.sectors.oqn.modified,
      );
      cachedCompare.set(transition.id, compRows);
    }
    const filtered = filterAndSortCompareRows(compRows, { q, cm, mode, sort });
    return NextResponse.json({
      transitionId: transition.id,
      sector: "compare",
      kind: "modified",
      total: filtered.length,
      offset,
      limit,
      rows: filtered.slice(offset, offset + limit),
    });
  }

  const sectorData = transition.sectors[sector];

  if (kind === "added" || kind === "removed") {
    const filtered = filterAddedRemovedGmt(sectorData[kind], { q, cm, mode });
    return NextResponse.json({
      transitionId: transition.id,
      sector,
      kind,
      total: filtered.length,
      offset,
      limit,
      rows: filtered.slice(offset, offset + limit),
    });
  }

  const filtered = filterAndSortModifiedGmt(sectorData.modified, {
    q,
    cm,
    mode,
    onlyTarif,
    sort,
  });
  return NextResponse.json({
    transitionId: transition.id,
    sector,
    kind: "modified",
    total: filtered.length,
    offset,
    limit,
    rows: filtered.slice(offset, offset + limit),
  });
}
