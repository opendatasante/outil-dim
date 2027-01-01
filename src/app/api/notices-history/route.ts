import { promises as fs } from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import {
  searchNoticesPages,
  toNoticesOverview,
  type NoticesHistoryData,
} from "@/lib/noticesHistory";

let cachedData: NoticesHistoryData | null = null;
let cachedMtime = 0;

async function loadNoticesData(): Promise<NoticesHistoryData> {
  const filePath = path.join(process.cwd(), "data", "generated", "notices_history.json");
  const stat = await fs.stat(filePath);
  if (cachedData && cachedMtime === stat.mtimeMs) {
    return cachedData;
  }
  const raw = await fs.readFile(filePath, "utf-8");
  cachedData = JSON.parse(raw) as NoticesHistoryData;
  cachedMtime = stat.mtimeMs;
  return cachedData;
}

export async function GET(req: NextRequest) {
  try {
    const data = await loadNoticesData();
    const sp = req.nextUrl.searchParams;
    const search = sp.get("search");

    if (search !== null) {
      const docId = sp.get("doc") ?? "all";
      const limit = Number.parseInt(sp.get("limit") ?? "40", 10);
      const res = searchNoticesPages(data.searchIndex, search, {
        docId,
        limit: Number.isFinite(limit) ? limit : 40,
      });
      return NextResponse.json(res);
    }

    return NextResponse.json(toNoticesOverview(data));
  } catch (err) {
    console.error("notices-history API error:", err);
    return NextResponse.json(
      { error: "Impossible de charger l'historique des notices techniques." },
      { status: 500 },
    );
  }
}
