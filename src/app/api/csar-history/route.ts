import { NextResponse } from "next/server";
import { getCsarHistory } from "@/lib/pmsiExtras";

export async function GET() {
  return NextResponse.json(getCsarHistory());
}
