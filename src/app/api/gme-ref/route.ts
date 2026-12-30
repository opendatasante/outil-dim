import { NextRequest, NextResponse } from "next/server";
import { getGmeRefBundle, getOfficialGmeMeta } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const gn = (req.nextUrl.searchParams.get("gn") || "").trim();
  const bundle = getGmeRefBundle();

  if (gn) {
    return NextResponse.json({
      gn,
      speActs: bundle.speActsByGn[gn] || [],
    });
  }

  const meta = getOfficialGmeMeta();
  const grThresholds = bundle.grThresholds.map((row) => ({
    ...row,
    ...(meta.hcCommentsByGn[row.gn] ? { hcComment: meta.hcCommentsByGn[row.gn] } : {}),
  }));

  return NextResponse.json({
    source: bundle.source,
    cmLabels: meta.cm,
    gnTests: bundle.gnTests,
    grThresholds,
    glRules: bundle.glRules,
    speActsCountByGn: bundle.speActsCountByGn,
  });
}
