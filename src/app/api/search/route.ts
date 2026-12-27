import { NextRequest, NextResponse } from "next/server";
import { searchCodes } from "@/lib/cim10";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") || "";
  const mco = sp.get("mco") || undefined;
  const ssr = sp.get("ssr") || undefined;
  const psy = sp.get("psy") || undefined;
  const cm = sp.get("cm") || undefined;
  const cma = sp.get("cma") === "1" || sp.get("cma") === "true";
  const sec = sp.get("sec") === "1" || sp.get("sec") === "true";
  const chapter = sp.get("chapter") || undefined;
  const limit = Number(sp.get("limit") || 40);
  const offset = Number(sp.get("offset") || 0);

  const data = searchCodes({
    q,
    mco,
    ssr,
    psy,
    cm,
    cma,
    sec,
    chapter,
    limit: Number.isFinite(limit) ? limit : 40,
    offset: Number.isFinite(offset) ? offset : 0,
  });

  return NextResponse.json(data);
}
