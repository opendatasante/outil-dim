export interface CsarGnSpeRule {
  gnListLabel: string;
  acteColl: string;
  gns: string[];
  includeAll: boolean;
  includeIntervenants: string[];
  excludeIntervenants: string[];
}

export function evaluateActGnSpe(
  act: { gnSpe: string[]; gnSpeRules?: CsarGnSpeRule[] },
  gn: string,
  intervenant = "",
  collFilter = "",
): { specialized: boolean; excludedByIntervenant: boolean; matchedLists: string[] } {
  if (!gn) return { specialized: false, excludedByIntervenant: false, matchedLists: [] };
  const rules = act.gnSpeRules;
  if (!rules || rules.length === 0) {
    return {
      specialized: act.gnSpe.includes(gn),
      excludedByIntervenant: false,
      matchedLists: [],
    };
  }

  let specialized = false;
  let excludedByIntervenant = false;
  const matchedLists: string[] = [];

  for (const r of rules) {
    if (collFilter && r.acteColl && r.acteColl !== collFilter) continue;
    const gnMatches =
      r.gns.includes(gn) ||
      (r.gns.includes("tous_04") && gn.startsWith("04")) ||
      (r.gns.includes("tous_05") && gn.startsWith("05"));
    if (!gnMatches) continue;

    if (r.includeAll) {
      if (intervenant && r.excludeIntervenants.includes(intervenant)) {
        excludedByIntervenant = true;
      } else {
        specialized = true;
        if (!matchedLists.includes(r.gnListLabel)) matchedLists.push(r.gnListLabel);
      }
    } else if (intervenant) {
      if (r.includeIntervenants.includes(intervenant)) {
        specialized = true;
        if (!matchedLists.includes(r.gnListLabel)) matchedLists.push(r.gnListLabel);
      }
    } else if (r.includeIntervenants.length > 0) {
      specialized = true;
      if (!matchedLists.includes(r.gnListLabel)) matchedLists.push(r.gnListLabel);
    }
  }

  return {
    specialized,
    excludedByIntervenant: !specialized && excludedByIntervenant,
    matchedLists,
  };
}
