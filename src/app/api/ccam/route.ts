import { NextRequest, NextResponse } from "next/server";
import { searchCcam2026 } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") || "";
  const includePhases = sp.get("phases") === "1";
  const cmaOnly = sp.get("cma") === "1";
  const limit = Number(sp.get("limit") || 50);
  const offset = Number(sp.get("offset") || 0);

  return NextResponse.json(
    searchCcam2026({
      q,
      includePhases,
      cmaOnly,
      limit: Number.isFinite(limit) ? limit : 50,
      offset: Number.isFinite(offset) ? offset : 0,
    }),
  );
}
