import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  filterGhmCma,
  filterGhmListEntries,
  searchGhmPages,
  type GhmCmaEntry,
  type GhmDocumentMeta,
  type GhmListEntry,
  type GhmOverviewData,
} from "@/lib/ghmHistory";

interface FullDocPayload {
  id: string;
  year: string;
  volume: number;
  shortTitle: string;
  pageCount: number;
  pages: { page: number; text: string }[];
}

const ROOT = process.cwd();
const OVERVIEW_PATH = path.join(ROOT, "data", "generated", "ghm_overview.json");
const DIAGS_PATH = path.join(ROOT, "data", "generated", "ghm_diags.json");
const ACTES_PATH = path.join(ROOT, "data", "generated", "ghm_actes.json");
const CMA_PATH = path.join(ROOT, "data", "generated", "ghm_cma.json");

let cachedOverview: GhmOverviewData | null = null;
let cachedDiags: GhmListEntry[] | null = null;
let cachedActes: GhmListEntry[] | null = null;
let cachedCma: GhmCmaEntry[] | null = null;
const cachedDocs = new Map<string, FullDocPayload>();

function loadOverview(): GhmOverviewData {
  if (!cachedOverview) {
    cachedOverview = JSON.parse(fs.readFileSync(OVERVIEW_PATH, "utf-8")) as GhmOverviewData;
  }
  return cachedOverview;
}

function loadDiags(): GhmListEntry[] {
  if (!cachedDiags) {
    cachedDiags = JSON.parse(fs.readFileSync(DIAGS_PATH, "utf-8")) as GhmListEntry[];
  }
  return cachedDiags;
}

function loadActes(): GhmListEntry[] {
  if (!cachedActes) {
    cachedActes = JSON.parse(fs.readFileSync(ACTES_PATH, "utf-8")) as GhmListEntry[];
  }
  return cachedActes;
}

function loadCma(): GhmCmaEntry[] {
  if (!cachedCma) {
    cachedCma = JSON.parse(fs.readFileSync(CMA_PATH, "utf-8")) as GhmCmaEntry[];
  }
  return cachedCma;
}

function loadDoc(doc: GhmDocumentMeta): FullDocPayload {
  const hit = cachedDocs.get(doc.id);
  if (hit) return hit;
  const fullPath = path.join(ROOT, doc.jsonFile);
  const resolved = path.resolve(fullPath);
  const allowedBase = path.resolve(ROOT, "data", "input", "GHM");
  if (!resolved.startsWith(allowedBase + path.sep)) {
    throw new Error("Invalid document path");
  }
  const parsed = JSON.parse(fs.readFileSync(resolved, "utf-8")) as FullDocPayload;
  cachedDocs.set(doc.id, parsed);
  return parsed;
}

export async function GET(req: NextRequest) {
  try {
    const overview = loadOverview();
    const { searchParams } = new URL(req.url);

    // 1) Page viewer: ?doc=ghm-2026-vol2&page=7
    const docId = searchParams.get("doc");
    if (docId) {
      const meta = overview.documents.find((d) => d.id === docId);
      if (!meta) {
        return NextResponse.json({ error: "Document introuvable." }, { status: 404 });
      }
      const pageNum = Math.max(1, Math.min(meta.pageCount, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1));
      const full = loadDoc(meta);
      const found = full.pages.find((p) => p.page === pageNum);
      return NextResponse.json({
        docId: meta.id,
        year: meta.year,
        volume: meta.volume,
        shortTitle: meta.shortTitle,
        pageCount: meta.pageCount,
        page: pageNum,
        text: found?.text ?? "",
      });
    }

    // 2) Full-text manual search: ?search=...&vol=all|1|2|3&limit=40
    const search = searchParams.get("search");
    if (search !== null) {
      const volRaw = searchParams.get("vol") ?? "all";
      const volNum = volRaw === "1" || volRaw === "2" || volRaw === "3" ? Number(volRaw) : null;
      const limit = Math.max(1, Math.min(100, Number.parseInt(searchParams.get("limit") ?? "40", 10) || 40));
      const pagesByDoc = overview.documents
        .filter((d) => !volNum || d.volume === volNum)
        .map((doc) => ({ doc, pages: loadDoc(doc).pages }));
      const hits = searchGhmPages(pagesByDoc, search, { vol: volNum, limit });
      return NextResponse.json({ query: search, count: hits.length, hits });
    }

    // 3) Diagnostics / Actes lists: ?kind=diags|actes&cmd=01&q=...&limit=80
    const kind = searchParams.get("kind");
    if (kind === "diags" || kind === "actes") {
      const cmd = searchParams.get("cmd") ?? "";
      const q = searchParams.get("q") ?? "";
      const limit = Math.max(1, Math.min(200, Number.parseInt(searchParams.get("limit") ?? "80", 10) || 80));
      const source = kind === "diags" ? loadDiags() : loadActes();
      const res = filterGhmListEntries(source, { cmd, query: q, limit });
      return NextResponse.json(res);
    }

    // 4) CMA MCO 2026: ?kind=cma&level=2|3|4&q=...&limit=100
    if (kind === "cma") {
      const levelRaw = searchParams.get("level") ?? "";
      const level = levelRaw === "2" || levelRaw === "3" || levelRaw === "4" ? Number(levelRaw) : null;
      const q = searchParams.get("q") ?? "";
      const limit = Math.max(1, Math.min(200, Number.parseInt(searchParams.get("limit") ?? "100", 10) || 100));
      const res = filterGhmCma(loadCma(), { level, query: q, limit });
      return NextResponse.json(res);
    }

    // 5) Default: compact overview
    return NextResponse.json(overview);
  } catch {
    return NextResponse.json({ error: "Impossible de charger les données GHM." }, { status: 500 });
  }
}
