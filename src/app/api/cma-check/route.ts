import { NextRequest, NextResponse } from "next/server";
import { getCmaExclusions, getIndexMap, normCode } from "@/lib/cim10";
import type { CmaCheckItem } from "@/lib/types";

interface CmaCheckBody {
  mmp?: string;
  ae?: string;
  das?: string[];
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

  const mmp = body.mmp ? normCode(body.mmp) : "";
  const ae = body.ae ? normCode(body.ae) : "";
  const dasList = Array.isArray(body.das)
    ? Array.from(new Set(body.das.map(normCode).filter(Boolean)))
    : [];

  const contextCodes: { code: string; displayCode: string; role: string }[] = [];
  if (mmp) {
    const e = indexMap.get(mmp);
    contextCodes.push({ code: mmp, displayCode: e?.displayCode || mmp, role: "MMP" });
  }
  if (ae) {
    const e = indexMap.get(ae);
    contextCodes.push({ code: ae, displayCode: e?.displayCode || ae, role: "AE" });
  }
  for (const d of dasList) {
    const e = indexMap.get(d);
    contextCodes.push({ code: d, displayCode: e?.displayCode || d, role: "DAS" });
  }

  const items: CmaCheckItem[] = dasList.map((code) => {
    const entry = indexMap.get(code);
    if (!entry) {
      return {
        code,
        displayCode: code,
        label: "Code inconnu dans le référentiel",
        status: "CODE_INCONNU",
        excludedBy: [],
      };
    }
    if (!entry.cma) {
      return {
        code,
        displayCode: entry.displayCode,
        label: entry.long,
        status: "NON_CMA",
        excludedBy: [],
      };
    }

    const exclKey = alias[code];
    const exclSet = exclKey ? listSets.get(exclKey) : undefined;
    const excludedBy: { code: string; displayCode: string; role: string }[] = [];

    if (exclSet) {
      for (const ctx of contextCodes) {
        if (ctx.role === "DAS" && ctx.code === code) continue;
        if (exclSet.has(ctx.code)) {
          excludedBy.push(ctx);
        }
      }
    }

    return {
      code,
      displayCode: entry.displayCode,
      label: entry.long,
      status: excludedBy.length > 0 ? "CMA_EXCLUE" : "CMA_ACTIVE",
      excludedBy,
      exclusionListSize: exclSet ? exclSet.size : 0,
    };
  });

  const activeCount = items.filter((i) => i.status === "CMA_ACTIVE").length;
  const excludedCount = items.filter((i) => i.status === "CMA_EXCLUE").length;

  return NextResponse.json({
    mmp: mmp ? indexMap.get(mmp) || { code: mmp, displayCode: mmp } : null,
    ae: ae ? indexMap.get(ae) || { code: ae, displayCode: ae } : null,
    summary: {
      totalDas: items.length,
      activeCount,
      excludedCount,
      hasActiveCma: activeCount > 0,
    },
    items,
  });
}
