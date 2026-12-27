import { NextResponse } from "next/server";
import { getChapters, getStats } from "@/lib/cim10";

export async function GET() {
  return NextResponse.json({
    stats: getStats(),
    chapters: getChapters(),
  });
}
