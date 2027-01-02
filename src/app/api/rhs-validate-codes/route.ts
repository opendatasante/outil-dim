import { NextRequest, NextResponse } from "next/server";
import { getIndexMap, normCode } from "@/lib/cim10";
import { getCcam2026Map, getCmaCcamList, getGnThresholdsMap } from "@/lib/pmsiExtras";
import { normCcamCode } from "@/lib/pmsiLogic";
import { getSmrTarifs } from "@/lib/smrTarifs";
import type { CimCodeRef, GnThresholdRef, RhsCodeRefMap } from "@/lib/rhsTypes";

interface ValidateCodesBody {
  cimCodes?: string[];
  ccamCodes?: string[];
  gmtCodes?: string[];
  gnCodes?: string[];
}

/**
 * Route strictement sans données patient : reçoit uniquement des listes dédupliquées
 * de codes nomenclatures (CIM-10, CCAM, GMT) et renvoie leurs profils SMR / statuts CMA / tarifs indicatifs.
 */
export async function POST(req: NextRequest) {
  let body: ValidateCodesBody;
  try {
    body = (await req.json()) as ValidateCodesBody;
  } catch {
    return NextResponse.json({ error: "JSON invalide" }, { status: 400 });
  }

  const indexMap = getIndexMap();
  const ccamList = getCmaCcamList();
  const ccam2026Map = getCcam2026Map();

  const cimInput = Array.isArray(body.cimCodes)
    ? Array.from(new Set(body.cimCodes.map((c) => normCode(String(c || ""))).filter(Boolean))).slice(0, 5000)
    : [];

  const ccamInput = Array.isArray(body.ccamCodes)
    ? Array.from(new Set(body.ccamCodes.map((c) => normCcamCode(String(c || "")).slice(0, 7)).filter(Boolean))).slice(0, 2000)
    : [];

  const gmtInput = Array.isArray(body.gmtCodes)
    ? Array.from(new Set(body.gmtCodes.map((c) => String(c || "").trim().toUpperCase()).filter(Boolean))).slice(0, 1000)
    : [];

  const gnInput = Array.isArray(body.gnCodes)
    ? Array.from(
        new Set(
          body.gnCodes
            .map((c) => String(c || "").trim().replace(/\D/g, "").slice(0, 4))
            .filter((c) => c.length === 4),
        ),
      ).slice(0, 500)
    : [];

  const cim: Record<string, CimCodeRef> = {};
  for (const code of cimInput) {
    const entry = indexMap.get(code);
    if (!entry) continue;
    cim[code] = {
      code: entry.code,
      displayCode: entry.displayCode,
      short: entry.short,
      ssr: entry.ssr,
      cm: entry.cm,
      cma: entry.cma,
      secIntent: entry.secIntent,
      usage: entry.usage,
    };
  }

  const cmaCcam: Record<string, string> = {};
  const ccamLabels: Record<string, string> = {};
  if (ccamInput.length > 0) {
    const refBy7 = new Map<string, string>();
    for (const item of ccamList) {
      refBy7.set(item.code7, item.label);
    }
    for (const code7 of ccamInput) {
      const label = refBy7.get(code7);
      if (label) cmaCcam[code7] = label;

      const entry2026 = ccam2026Map.get(code7) || ccam2026Map.get(`${code7}-P0`);
      if (entry2026) {
        ccamLabels[code7] = entry2026.label;
      }
    }
  }

  const gmtTarifs: {
    dafByGmt: Record<string, import("@/lib/smrCalc").GmtRow>;
    oqnByGmt: Record<string, import("@/lib/smrCalc").GmtRow>;
  } = { dafByGmt: {}, oqnByGmt: {} };

  if (gmtInput.length > 0) {
    const bundle = getSmrTarifs();
    const wanted = new Set(gmtInput);
    for (const row of bundle.daf) {
      if (wanted.has(row.gmt)) {
        gmtTarifs.dafByGmt[row.gmt] = {
          gmt: row.gmt,
          gme: row.gme,
          label: row.label,
          dzf: row.dzf,
          fzf: row.fzf,
          tzb: row.tzb,
          szb: row.szb,
          tzf1: row.tzf1,
          tzf2: row.tzf2,
          tzf3: row.tzf3,
          szh: row.szh,
        };
      }
    }
    for (const row of bundle.oqn) {
      if (wanted.has(row.gmt)) {
        gmtTarifs.oqnByGmt[row.gmt] = {
          gmt: row.gmt,
          gme: row.gme,
          label: row.label,
          dzf: row.dzf,
          fzf: row.fzf,
          tzb: row.tzb,
          szb: row.szb,
          tzf1: row.tzf1,
          tzf2: row.tzf2,
          tzf3: row.tzf3,
          szh: row.szh,
        };
      }
    }
  }

  const gnThresholds: Record<string, GnThresholdRef> = {};
  if (gnInput.length > 0) {
    const allThresholds = getGnThresholdsMap();
    for (const gn of gnInput) {
      if (allThresholds[gn]) gnThresholds[gn] = allThresholds[gn];
    }
  }

  const payload: RhsCodeRefMap & { gmtTarifs: typeof gmtTarifs } = {
    cim,
    cmaCcam,
    ccamLabels,
    gnThresholds,
    gmtTarifs,
  };
  return NextResponse.json(payload);
}
