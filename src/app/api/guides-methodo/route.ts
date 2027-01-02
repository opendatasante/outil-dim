import fs from "node:fs";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  searchGuidePages,
  type GuideChamp,
  type GuideDocumentMeta,
  type GuidesMethodoOverview,
} from "@/lib/guidesMethodo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ROOT = process.cwd();
const OVERVIEW_PATH = path.join(ROOT, "data", "generated", "guides_methodo_history.json");

interface FullGuideDoc extends GuideDocumentMeta {
  pages: Array<{ page: number; text: string }>;
}

let cachedOverview: GuidesMethodoOverview | null = null;
const cachedPages = new Map<string, FullGuideDoc>();

function getOverview(): GuidesMethodoOverview {
  if (!cachedOverview) {
    cachedOverview = JSON.parse(fs.readFileSync(OVERVIEW_PATH, "utf-8")) as GuidesMethodoOverview;
  }
  return cachedOverview;
}

function getFullDoc(docId: string): FullGuideDoc | null {
  const existing = cachedPages.get(docId);
  if (existing) return existing;
  const meta = getOverview().documents.find((d) => d.id === docId);
  if (!meta) return null;
  const fullPath = path.join(ROOT, meta.jsonFile);
  if (!fs.existsSync(fullPath)) return null;
  const parsed = JSON.parse(fs.readFileSync(fullPath, "utf-8")) as FullGuideDoc;
  cachedPages.set(docId, parsed);
  return parsed;
}

export async function GET(req: Request) {
  try {
    const overview = getOverview();
    const { searchParams } = new URL(req.url);

    // Lecture d'une page précise
    const docId = searchParams.get("doc");
    const pageParam = searchParams.get("page");
    if (docId && pageParam) {
      const doc = getFullDoc(docId);
      if (!doc) {
        return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
      }
      const pageNum = Math.max(1, Math.min(doc.pageCount, Number.parseInt(pageParam, 10) || 1));
      const found = doc.pages.find((p) => p.page === pageNum);
      return NextResponse.json({
        docId: doc.id,
        champ: doc.champ,
        year: doc.year,
        shortTitle: doc.shortTitle,
        title: doc.title,
        pageCount: doc.pageCount,
        page: pageNum,
        text: found?.text ?? "",
      });
    }

    // Recherche plein texte
    const search = (searchParams.get("search") ?? "").trim();
    if (search.length >= 2) {
      const champParam = (searchParams.get("champ") ?? "all").toUpperCase();
      const champ: GuideChamp | "all" =
        champParam === "SMR" || champParam === "MCO" || champParam === "HAD" ? champParam : "all";
      const filterDocId = searchParams.get("docId") ?? "all";
      const limit = Math.max(1, Math.min(100, Number.parseInt(searchParams.get("limit") ?? "40", 10) || 40));

      const targetMetas = overview.documents.filter((d) => {
        if (champ !== "all" && d.champ !== champ) return false;
        if (filterDocId !== "all" && d.id !== filterDocId) return false;
        return true;
      });
      const loaded = targetMetas
        .map((m) => {
          const full = getFullDoc(m.id);
          return full ? { doc: m, pages: full.pages } : null;
        })
        .filter((x): x is { doc: GuideDocumentMeta; pages: Array<{ page: number; text: string }> } => x !== null);

      const hits = searchGuidePages(loaded, search, { champ, docId: filterDocId, limit });
      return NextResponse.json({ query: search, champ, total: hits.length, hits });
    }

    // Vue synthétique éventuellement filtrée par champ
    const champFilter = (searchParams.get("champ") ?? "all").toUpperCase();
    if (champFilter === "SMR" || champFilter === "MCO" || champFilter === "HAD") {
      return NextResponse.json({
        ...overview,
        documents: overview.documents.filter((d) => d.champ === champFilter),
        transitions: overview.transitions.filter((t) => t.champ === champFilter),
      });
    }

    return NextResponse.json(overview);
  } catch (err) {
    console.error("/api/guides-methodo error:", err);
    return NextResponse.json(
      { error: "Impossible de charger les guides méthodologiques." },
      { status: 500 },
    );
  }
}
