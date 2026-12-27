import { NextRequest, NextResponse } from "next/server";
import { getSmrTarifs, searchGmtTarifs } from "@/lib/smrTarifs";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const sector = sp.get("sector") === "oqn" ? "oqn" : "daf";
  const modeParam = sp.get("mode");
  const mode = modeParam === "htp" || modeParam === "hc" ? modeParam : "all";
  const q = sp.get("q") || "";
  const limit = Number(sp.get("limit") || 50);
  const includeRefs = sp.get("refs") === "1";

  const data = searchGmtTarifs({
    sector,
    q,
    mode,
    limit: Number.isFinite(limit) ? limit : 50,
  });

  if (!includeRefs) {
    return NextResponse.json({ sector, mode, ...data });
  }

  const bundle = getSmrTarifs();
  return NextResponse.json({
    year: bundle.year,
    source: bundle.source,
    sector,
    mode,
    ...data,
    refs: {
      coefGeo: bundle.coefGeo,
      coefSegur: bundle.coefSegur,
      pts: bundle.pts,
      transportDaf: bundle.transportDaf,
      transportOqn: bundle.transportOqn,
    },
  });
}
