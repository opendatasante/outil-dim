import { NextRequest, NextResponse } from "next/server";
import { normCode, searchCodes } from "@/lib/cim10";

export async function GET(req: NextRequest) {
  const prefixRaw = req.nextUrl.searchParams.get("prefix") || "";
  const prefix = normCode(prefixRaw);
  if (!prefix || prefix.length < 3) {
    return NextResponse.json({ codes: [] });
  }

  // Utilise searchCodes avec filtre exact sur le préfixe via index en mémoire
  const data = searchCodes({ q: prefix, limit: 150 });
  const codes = data.results
    .filter((r) => r.code !== prefix && r.code.startsWith(prefix))
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((r) => ({
      code: r.code,
      displayCode: r.displayCode,
      short: r.short,
      long: r.long,
      ssr: r.ssr,
      mco: r.mco,
      cma: r.cma,
      secIntent: r.secIntent,
    }));

  return NextResponse.json({ prefix, codes });
}
