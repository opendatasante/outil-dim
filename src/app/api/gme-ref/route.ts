import { NextRequest, NextResponse } from "next/server";
import { getGmeRefBundle } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const gn = (req.nextUrl.searchParams.get("gn") || "").trim();
  const bundle = getGmeRefBundle();

  if (gn) {
    return NextResponse.json({
      gn,
      speActs: bundle.speActsByGn[gn] || [],
    });
  }

  return NextResponse.json({
    source: bundle.source,
    gnTests: bundle.gnTests,
    grThresholds: bundle.grThresholds,
    glRules: bundle.glRules,
    speActsCountByGn: bundle.speActsCountByGn,
  });
}
