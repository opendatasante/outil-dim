import { NextRequest, NextResponse } from "next/server";
import { getCmaExclusions, getCodeDetail, getIndexMap, normCode } from "@/lib/cim10";
import { getCmaCcamList } from "@/lib/pmsiExtras";
import { extractGnCode, matchCcamEntry, normCcamCode } from "@/lib/pmsiLogic";
import type { CmaCcamCheckItem, CmaCheckItem } from "@/lib/types";

interface CmaCheckBody {
  mmp?: string;
  ae?: string;
  das?: string[];
  ccam?: string[];
  mode?: "HC" | "HTP";
  strictSameGn?: boolean;
}

function getGnSetForCode(code: string): Set<string> {
  const detail = getCodeDetail(code);
  const out = new Set<string>();
  for (const label of detail?.listesGn || []) {
    const gn = extractGnCode(label);
    if (gn) out.add(gn);
  }
  return out;
}

export async function POST(req: NextRequest) {
  let body: CmaCheckBody;
  try {
    body = (await req.json()) as CmaCheckBody;
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const indexMap = getIndexMap();
  const { alias, listSets } = getCmaExclusions();
  const ccamRef = getCmaCcamList();

  const mmp = body.mmp ? normCode(body.mmp) : "";
  const ae = body.ae ? normCode(body.ae) : "";
  const dasList = Array.isArray(body.das)
    ? Array.from(new Set(body.das.map(normCode).filter(Boolean)))
    : [];
  const ccamList = Array.isArray(body.ccam)
    ? Array.from(new Set(body.ccam.map(normCcamCode).filter(Boolean)))
    : [];
  const mode = body.mode === "HTP" ? "HTP" : "HC";
  const strictSameGn = Boolean(body.strictSameGn);

  // GN du séjour approché par la MMP (puis l'AE si la MMP n'a pas de liste GN)
  const stayGnSet = new Set<string>();
  if (mmp) {
    for (const gn of getGnSetForCode(mmp)) stayGnSet.add(gn);
  }
  if (stayGnSet.size === 0 && ae) {
    for (const gn of getGnSetForCode(ae)) stayGnSet.add(gn);
  }

  const contextCodes: {
    code: string;
    displayCode: string;
    role: string;
    sharesStayGn: boolean;
  }[] = [];

  const pushContext = (code: string, role: string) => {
    const e = indexMap.get(code);
    const codeGns = getGnSetForCode(code);
    let sharesStayGn = true;
    if (stayGnSet.size > 0) {
      sharesStayGn =
        role === "MMP" ||
        Array.from(codeGns).some((gn) => stayGnSet.has(gn));
    }
    contextCodes.push({
      code,
      displayCode: e?.displayCode || code,
      role,
      sharesStayGn,
    });
  };

  if (mmp) pushContext(mmp, "MMP");
  if (ae) pushContext(ae, "AE");
  for (const d of dasList) pushContext(d, "DAS");

  const evaluateDiag = (code: string, role: "MMP" | "DAS"): CmaCheckItem => {
    const entry = indexMap.get(code);
    if (!entry) {
      return {
        code,
        displayCode: code,
        label: "Code inconnu dans le référentiel",
        role,
        status: "CODE_INCONNU",
        excludedBy: [],
        excludedOutsideGn: [],
      };
    }
    if (!entry.cma) {
      return {
        code,
        displayCode: entry.displayCode,
        label: entry.long,
        role,
        status: "NON_CMA",
        excludedBy: [],
        excludedOutsideGn: [],
      };
    }

    const exclKey = alias[code];
    const exclSet = exclKey ? listSets.get(exclKey) : undefined;
    const excludedBy: { code: string; displayCode: string; role: string }[] = [];
    const excludedOutsideGn: { code: string; displayCode: string; role: string }[] = [];

    if (exclSet) {
      for (const ctx of contextCodes) {
        if (ctx.role === role && ctx.code === code) continue;
        if (exclSet.has(ctx.code)) {
          if (strictSameGn && stayGnSet.size > 0 && !ctx.sharesStayGn) {
            excludedOutsideGn.push({
              code: ctx.code,
              displayCode: ctx.displayCode,
              role: ctx.role,
            });
          } else {
            excludedBy.push({
              code: ctx.code,
              displayCode: ctx.displayCode,
              role: ctx.role,
            });
          }
        }
      }
    }

    return {
      code,
      displayCode: entry.displayCode,
      label: entry.long,
      role,
      status: excludedBy.length > 0 ? "CMA_EXCLUE" : "CMA_ACTIVE",
      excludedBy,
      excludedOutsideGn,
      exclusionListSize: exclSet ? exclSet.size : 0,
    };
  };

  // Vérifie la MMP elle-même (Manuel GME 2026 Vol. 1 p. 44) puis les DAS
  const mmpItem = mmp ? evaluateDiag(mmp, "MMP") : null;
  const items: CmaCheckItem[] = dasList.map((code) => evaluateDiag(code, "DAS"));

  // Vérifie les actes CCAM (CMA_CCAM.xlsx — 21 actes, liste 9100)
  const ccamItems: CmaCcamCheckItem[] = ccamList.map((raw) => {
    const matched = ccamRef.find((entry) => matchCcamEntry(raw, entry));
    if (matched) {
      return {
        input: raw,
        code: matched.code,
        code7: matched.code7,
        label: matched.label,
        isCma: true,
      };
    }
    return {
      input: raw,
      code: raw,
      code7: raw.slice(0, 7),
      label: "Absent de la liste des 21 actes CCAM CMA (liste 9100)",
      isCma: false,
    };
  });

  // Alertes métier
  const warnings: string[] = [];
  if (mode === "HTP") {
    warnings.push("En HTP, la classification GME ne comporte pas de niveau de sévérité 2 (tous les GME sont de niveau 0).");
  }
  if (stayGnSet.has("2303") || mmp === "Z515" || ae === "Z515") {
    warnings.push("GN 2303 (Soins palliatifs / Z51.5) : absence de niveau de sévérité 2 dans la classification GME.");
  }
  if (mmpItem?.status === "CMA_ACTIVE") {
    warnings.push(`La MMP ${mmpItem.displayCode} est elle-même classée CMA (éligible au niveau 2 si non exclue).`);
  }

  const diagActiveCount =
    items.filter((i) => i.status === "CMA_ACTIVE").length +
    (mmpItem?.status === "CMA_ACTIVE" ? 1 : 0);
  const ccamActiveCount = ccamItems.filter((c) => c.isCma).length;
  const activeCount = diagActiveCount + ccamActiveCount;
  const excludedCount =
    items.filter((i) => i.status === "CMA_EXCLUE").length +
    (mmpItem?.status === "CMA_EXCLUE" ? 1 : 0);

  return NextResponse.json({
    mmp: mmp ? indexMap.get(mmp) || { code: mmp, displayCode: mmp } : null,
    mmpItem,
    ae: ae ? indexMap.get(ae) || { code: ae, displayCode: ae } : null,
    stayGns: Array.from(stayGnSet),
    warnings,
    ccamItems,
    summary: {
      totalDas: items.length,
      totalCcam: ccamItems.length,
      diagActiveCount,
      ccamActiveCount,
      activeCount,
      excludedCount,
      hasActiveCma: activeCount > 0 && mode === "HC" && !stayGnSet.has("2303"),
    },
    items,
  });
}
