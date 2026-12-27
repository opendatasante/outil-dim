import { NextRequest, NextResponse } from "next/server";
import { normSearch } from "@/lib/normalize";
import { getCsarBundle } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = normSearch(sp.get("q") || "");
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const only2027 = sp.get("only2027") === "1";
  const includeRefs = sp.get("refs") === "1";

  const bundle = getCsarBundle();
  const filtered = bundle.acts.filter((act) => {
    if (only2027 && !act.note2027) return false;
    if (!tokens.length) return true;
    const csarrText = act.csarr.map((m) => `${m.code} ${m.label}`).join(" ");
    const hay = normSearch(`${act.code} ${act.label} ${csarrText} ${act.gnSpe.join(" ")}`);
    return tokens.every((t) => hay.includes(t));
  });

  const payload: Record<string, unknown> = {
    deadlineCsarr: bundle.deadlineCsarr,
    total: filtered.length,
    actsCount: bundle.actsCount,
    updates2027Count: bundle.acts.filter((a) => Boolean(a.note2027)).length,
    results: filtered.slice(0, 100),
  };

  if (includeRefs) {
    payload.intervenants = bundle.intervenants;
    payload.modulateurs = bundle.modulateurs;
  }

  return NextResponse.json(payload);
}
