import { NextRequest, NextResponse } from "next/server";
import { normSearch } from "@/lib/normalize";
import { getFgErrors } from "@/lib/pmsiExtras";

export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const q = normSearch(sp.get("q") || "");
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const sev = sp.get("severity") || "all";

  const all = getFgErrors();
  const filtered = all.filter((item) => {
    if (sev === "blocking" && !item.blocking) return false;
    if (sev === "nonblocking" && item.blocking) return false;
    if (!tokens.length) return true;
    const hay = normSearch(`${item.code} ${item.label} ${item.severity}`);
    return tokens.every((t) => hay.includes(t));
  });

  return NextResponse.json({
    total: filtered.length,
    allCount: all.length,
    blockingCount: all.filter((x) => x.blocking).length,
    nonBlockingCount: all.filter((x) => !x.blocking).length,
    results: filtered,
  });
}
