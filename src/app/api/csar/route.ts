import { NextRequest, NextResponse } from "next/server";
import { normSearch } from "@/lib/normalize";
import { getCsarBundle } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = normSearch(sp.get("q") || "");
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const chapter = (sp.get("chapter") || "").trim();
  const actType = (sp.get("type") || "").trim().toUpperCase();
  const intervenant = (sp.get("intervenant") || "").trim();
  const onlyColl = sp.get("coll") === "1";
  const onlyExcl = sp.get("exclusions") === "1";
  const only2027 = sp.get("only2027") === "1";
  const includeRefs = sp.get("refs") === "1";

  const bundle = getCsarBundle();
  const filtered = bundle.acts.filter((act) => {
    if (chapter && act.chapter !== chapter) return false;
    if (actType && act.type !== actType) return false;
    if (intervenant && !act.intervenants.includes(intervenant)) return false;
    if (onlyColl && !act.mods?.coll) return false;
    if (onlyExcl && (!act.exclusions || act.exclusions.length === 0)) return false;
    if (only2027 && !act.note2027) return false;
    if (!tokens.length) return true;
    const csarrText = act.csarr.map((m) => `${m.code} ${m.label}`).join(" ");
    const hay = normSearch(
      `${act.code} ${act.label} ${act.definition} ${act.cif} ${act.description} ${csarrText} ${act.gnSpe.join(" ")}`,
    );
    return tokens.every((t) => hay.includes(t));
  });

  const payload: Record<string, unknown> = {
    source: bundle.source,
    deadlineCsarr: bundle.deadlineCsarr,
    total: filtered.length,
    actsCount: bundle.actsCount,
    updates2027Count: bundle.acts.filter((a) => Boolean(a.note2027)).length,
    exclusionsCount: bundle.acts.filter((a) => a.exclusions && a.exclusions.length > 0).length,
    results: filtered.slice(0, 150),
  };

  if (includeRefs) {
    payload.chapters = bundle.chapters;
    payload.intervenantsList = bundle.intervenantsList;
    payload.intervenants = bundle.intervenants;
    payload.modulateurs = bundle.modulateurs;
    payload.modulateursTranscodage = bundle.modulateursTranscodage;
  }

  return NextResponse.json(payload);
}
