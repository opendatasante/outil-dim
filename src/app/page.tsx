import { DimApp } from "@/components/DimApp";
import { getChapters, getCimHistory, getStats } from "@/lib/cim10";

export default function HomePage() {
  const stats = getStats();
  const chapters = getChapters();
  const history = getCimHistory();

  return (
    <DimApp
      initialStats={stats}
      initialChapters={chapters}
      initialHistory={history}
    />
  );
}
