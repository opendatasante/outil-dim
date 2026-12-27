import { NextResponse } from "next/server";
import { getCodeDetail } from "@/lib/cim10";

export async function GET(
  _req: Request,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const decoded = decodeURIComponent(code);
  const detail = getCodeDetail(decoded);
  if (!detail) {
    return NextResponse.json({ error: "Code CIM-10 introuvable" }, { status: 404 });
  }
  return NextResponse.json(detail);
}
