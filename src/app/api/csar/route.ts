import { NextRequest, NextResponse } from "next/server";
import { normSearch } from "@/lib/normalize";
import { evaluateActGnSpe, getCsarBundle, getGmeRefBundle } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = normSearch(sp.get("q") || "");
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const chapter = (sp.get("chapter") || "").trim();
  const actType = (sp.get("type") || "").trim().toUpperCase();
  const intervenant = (sp.get("intervenant") || "").trim();
  const onlyExpected = sp.get("onlyExpected") === "1";
  const collFilter = (sp.get("coll") || "").trim();
  const gnFilter = (sp.get("gn") || "").trim();
  const onlySpe = sp.get("onlySpe") === "1";
  const onlyExcl = sp.get("exclusions") === "1";
  const only2027 = sp.get("only2027") === "1";
  const includeRefs = sp.get("refs") === "1";

  const bundle = getCsarBundle();
  const filtered = bundle.acts.filter((act) => {
    if (chapter && act.chapter !== chapter) return false;
    if (actType && act.type !== actType) return false;
    if (intervenant && onlyExpected && !act.intervenants.includes(intervenant)) return false;
    if (collFilter === "0" || collFilter === "1" || collFilter === "2") {
      if (act.coll !== collFilter) return false;
    }
    if (gnFilter && onlySpe) {
      const ev = evaluateActGnSpe(act, gnFilter, intervenant, collFilter);
      if (!ev.specialized) return false;
    }
    if (onlyExcl && (!act.exclusions || act.exclusions.length === 0)) return false;
    if (only2027 && !act.note2027) return false;
    if (!tokens.length) return true;
    const csarrText = act.csarr.map((m) => `${m.code} ${m.label}`).join(" ");
    const hay = normSearch(
      `${act.code} ${act.label} ${act.definition} ${act.cif} ${act.description} ${csarrText} ${act.gnSpe.join(" ")}`,
    );
    return tokens.every((t) => hay.includes(t));
  });

  if (gnFilter && !onlySpe) {
    filtered.sort((a, b) => {
      const aEv = evaluateActGnSpe(a, gnFilter, intervenant, collFilter);
      const bEv = evaluateActGnSpe(b, gnFilter, intervenant, collFilter);
      const aRank = aEv.specialized ? 0 : aEv.excludedByIntervenant ? 1 : 2;
      const bRank = bEv.specialized ? 0 : bEv.excludedByIntervenant ? 1 : 2;
      if (aRank !== bRank) return aRank - bRank;
      if (intervenant) {
        const aExp = a.intervenants.includes(intervenant) ? 0 : 1;
        const bExp = b.intervenants.includes(intervenant) ? 0 : 1;
        if (aExp !== bExp) return aExp - bExp;
      }
      return a.code.localeCompare(b.code);
    });
  } else if (intervenant && !onlyExpected) {
    filtered.sort((a, b) => {
      const aExp = a.intervenants.includes(intervenant) ? 0 : 1;
      const bExp = b.intervenants.includes(intervenant) ? 0 : 1;
      if (aExp !== bExp) return aExp - bExp;
      return a.code.localeCompare(b.code);
    });
  }

  const speMatchCount = gnFilter
    ? filtered.filter((a) => evaluateActGnSpe(a, gnFilter, intervenant, collFilter).specialized).length
    : 0;
  const expectedMatchCount = intervenant
    ? filtered.filter((a) => a.intervenants.includes(intervenant)).length
    : 0;

  const payload: Record<string, unknown> = {
    source: bundle.source,
    deadlineCsarr: bundle.deadlineCsarr,
    total: filtered.length,
    speMatchCount,
    expectedMatchCount,
    actsCount: bundle.actsCount,
    updates2027Count: bundle.acts.filter((a) => Boolean(a.note2027)).length,
    exclusionsCount: bundle.acts.filter((a) => a.exclusions && a.exclusions.length > 0).length,
    results: filtered.slice(0, 150),
  };

  if (includeRefs) {
    const gme = getGmeRefBundle();
    const gnLabels: Record<string, string> = {};
    for (const gr of gme.grThresholds) {
      if (gr.gn && gr.label) gnLabels[gr.gn] = gr.label;
    }
    const gnCounts: Record<string, number> = {};
    for (const act of bundle.acts) {
      for (const gn of act.gnSpe) {
        gnCounts[gn] = (gnCounts[gn] || 0) + 1;
      }
    }
    const gnList = Object.keys(gnCounts)
      .sort()
      .map((code) => ({
        code,
        label: gnLabels[code] || "",
        actsCount: gnCounts[code],
      }));

    payload.chapters = bundle.chapters;
    payload.intervenantsList = bundle.intervenantsList;
    payload.intervenants = bundle.intervenants;
    payload.gnList = gnList;
    payload.modulateurs = bundle.modulateurs;
    payload.modulateursTranscodage = bundle.modulateursTranscodage;
  }

  return NextResponse.json(payload);
}
