import { DimApp } from "@/components/DimApp";
import { getChapters, getStats } from "@/lib/cim10";

export default function HomePage() {
  const stats = getStats();
  const chapters = getChapters();

  return <DimApp initialStats={stats} initialChapters={chapters} />;
}
