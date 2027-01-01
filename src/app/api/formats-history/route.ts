import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  searchFormatFields,
  type FormatChamp,
  type FormatDocumentCompanion,
  type FormatFamily,
  type FormatsHistoryData,
} from "@/lib/formatsHistory";

const ROOT = process.cwd();
const HISTORY_PATH = path.join(ROOT, "data", "generated", "formats_history.json");

let cachedHistory: FormatsHistoryData | null = null;
let cachedHistoryMtime = 0;
let cachedDocs: FormatDocumentCompanion[] | null = null;
let cachedDocsMtime = 0;

function loadHistory(): FormatsHistoryData {
  const stat = fs.statSync(HISTORY_PATH);
  if (!cachedHistory || stat.mtimeMs !== cachedHistoryMtime) {
    cachedHistory = JSON.parse(fs.readFileSync(HISTORY_PATH, "utf-8")) as FormatsHistoryData;
    cachedHistoryMtime = stat.mtimeMs;
    cachedDocs = null;
  }
  return cachedHistory;
}

function loadAllCompanions(history: FormatsHistoryData): FormatDocumentCompanion[] {
  if (cachedDocs && cachedDocsMtime === cachedHistoryMtime) return cachedDocs;
  const loaded: FormatDocumentCompanion[] = [];
  for (const d of history.documents) {
    const abs = path.join(ROOT, d.jsonFile);
    if (!fs.existsSync(abs)) continue;
    loaded.push(JSON.parse(fs.readFileSync(abs, "utf-8")) as FormatDocumentCompanion);
  }
  cachedDocs = loaded;
  cachedDocsMtime = cachedHistoryMtime;
  return loaded;
}

export async function GET(request: Request) {
  try {
    const history = loadHistory();
    const { searchParams } = new URL(request.url);

    // Full-text field search across all 16 format workbooks
    const search = searchParams.get("search");
    if (search !== null) {
      const champ = (searchParams.get("champ") || "all") as "all" | FormatChamp;
      const family = (searchParams.get("family") || "all") as "all" | FormatFamily;
      const year = searchParams.get("year") || "all";
      const limit = Math.min(200, Math.max(10, Number(searchParams.get("limit")) || 80));
      const docs = loadAllCompanions(history);
      const hits = searchFormatFields(docs, search, { champ, family, year, limit });
      return NextResponse.json({ query: search, count: hits.length, hits });
    }

    // Load a specific workbook/sheet specification
    const docId = searchParams.get("doc");
    if (docId) {
      const meta = history.documents.find((d) => d.id === docId);
      if (!meta) {
        return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
      }
      const abs = path.join(ROOT, meta.jsonFile);
      if (!fs.existsSync(abs)) {
        return NextResponse.json({ error: "Fichier compagnon manquant." }, { status: 404 });
      }
      const doc = JSON.parse(fs.readFileSync(abs, "utf-8")) as FormatDocumentCompanion;
      const sheetKey = searchParams.get("sheet");
      if (sheetKey) {
        const sheet = doc.sheets.find((s) => s.key === sheetKey || s.name === sheetKey);
        if (!sheet) {
          return NextResponse.json({ error: "Feuille introuvable." }, { status: 404 });
        }
        return NextResponse.json({ docId: doc.id, title: doc.title, sourceFile: doc.sourceFile, sheet });
      }
      return NextResponse.json({ doc });
    }

    return NextResponse.json(history);
  } catch (err) {
    console.error("Erreur API formats-history:", err);
    return NextResponse.json(
      { error: "Impossible de charger le référentiel des formats PMSI." },
      { status: 500 },
    );
  }
}
