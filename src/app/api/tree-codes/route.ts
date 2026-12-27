import { NextRequest, NextResponse } from "next/server";
import { getCodesByPrefix, normCode } from "@/lib/cim10";

export async function GET(req: NextRequest) {
  const prefixRaw = req.nextUrl.searchParams.get("prefix") || "";
  const prefix = normCode(prefixRaw);
  if (!prefix || prefix.length < 3) {
    return NextResponse.json({ prefix: "", codes: [], total: 0 });
  }

  const codes = getCodesByPrefix(prefix);
  return NextResponse.json({ prefix, total: codes.length, codes });
}
