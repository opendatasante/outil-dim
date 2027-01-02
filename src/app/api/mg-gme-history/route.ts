import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  searchMgPages,
  type MgGmeHistoryData,
  type MgGmePageRecord,
} from "@/lib/mgGmeHistory";

const ROOT = process.cwd();
const HISTORY_PATH = path.join(ROOT, "data", "generated", "mg_gme_history.json");

interface CompanionDoc {
  id: string;
  year: string;
  volume: number;
  shortTitle: string;
  pages: MgGmePageRecord[];
}

let cachedHistory: MgGmeHistoryData | null = null;
let cachedHistoryMtime = 0;
const companionCache = new Map<string, { mtime: number; doc: CompanionDoc }>();

function loadHistory(): MgGmeHistoryData {
  const stat = fs.statSync(HISTORY_PATH);
  if (!cachedHistory || stat.mtimeMs !== cachedHistoryMtime) {
    cachedHistory = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf-8")) as MgGmeHistoryData;
    cachedHistoryMtime = stat.mtimeMs;
    companionCache.clear();
  }
  return cachedHistory;
}

function loadCompanion(history: MgGmeHistoryData, docId: string): CompanionDoc | null {
  const meta = history.documents.find((d) => d.id === docId);
  if (!meta) return null;
  const abs = path.join(ROOT, meta.jsonFile);
  if (!fs.existsSync(abs)) return null;
  const stat = fs.statSync(abs);
  const existing = companionCache.get(docId);
  if (existing && existing.mtime === stat.mtimeMs) return existing.doc;
  const doc = JSON.parse(fs.readFileSync(abs, "utf-8")) as CompanionDoc;
  companionCache.set(docId, { mtime: stat.mtimeMs, doc });
  return doc;
}

export async function GET(request: Request) {
  try {
    const history = loadHistory();
    const { searchParams } = new URL(request.url);

    // Search full text across MG-GME companion documents
    const search = searchParams.get("search");
    if (search !== null) {
      const year = searchParams.get("year") || "2026";
      const volParam = searchParams.get("vol") || "all";
      const volume = volParam === "all" ? "all" : Number(volParam);
      const limit = Math.min(100, Math.max(10, Number(searchParams.get("limit")) || 50));

      const targetDocs = history.documents.filter((d) => {
        if (year !== "all" && d.year !== year) return false;
        if (volume !== "all" && d.volume !== volume) return false;
        return true;
      });
      const loaded: CompanionDoc[] = [];
      for (const meta of targetDocs) {
        const doc = loadCompanion(history, meta.id);
        if (doc) loaded.push(doc);
      }

      const hits = searchMgPages(loaded, search, { volume, year, limit });
      return NextResponse.json({ query: search, count: hits.length, hits });
    }

    // Read a single page from any MG-GME volume
    const docId = searchParams.get("doc");
    const pageNum = Number(searchParams.get("page"));
    if (docId && Number.isFinite(pageNum) && pageNum >= 1) {
      const doc = loadCompanion(history, docId);
      if (!doc) {
        return NextResponse.json({ error: "Volume introuvable." }, { status: 404 });
      }
      const pg = doc.pages.find((p) => p.page === pageNum);
      if (!pg) {
        return NextResponse.json({ error: "Page introuvable." }, { status: 404 });
      }
      return NextResponse.json({
        docId: doc.id,
        year: doc.year,
        volume: doc.volume,
        shortTitle: doc.shortTitle,
        pageCount: doc.pages.length,
        page: pg.page,
        text: pg.text,
      });
    }

    return NextResponse.json(history);
  } catch (err) {
    console.error("Erreur API mg-gme-history:", err);
    return NextResponse.json(
      { error: "Impossible de charger le référentiel des manuels GME." },
      { status: 500 },
    );
  }
}
