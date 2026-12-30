import type { AvqItemKey, RhsStay } from "./rhsTypes";

export type AvqDeltaFilter = "" | "improved" | "stable" | "worsened";

export interface AvqItemFilter {
  key: AvqItemKey;
  score: 1 | 2 | 3 | 4;
}

export interface IntensityFilter {
  mode: "HC" | "HTP";
  code: string;
}

export interface WeekdayFilter {
  kind: "hcEntry" | "hcExit" | "htpVenue";
  dayIndex: number; // 0 = lundi ... 6 = dimanche
}

export const AVQ_ITEM_LABELS: Record<AvqItemKey, string> = {
  habillage: "Habillage",
  deplacement: "Déplacement",
  alimentation: "Alimentation",
  continence: "Continence",
  comportement: "Comportement",
  relation: "Relation",
};

export const WEEKDAY_LABELS = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
] as const;

export function getIsoWeekdayIndex(isoDate: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!m) return null;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return null;
  const jsDay = d.getUTCDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function getStayAvqDeltaState(stay: RhsStay): "improved" | "stable" | "worsened" | null {
  const coded = stay.records.filter((r) => r.avqPhy !== null && r.avqCog !== null);
  if (coded.length < 2) return null;
  const firstSum = (coded[0].avqPhy as number) + (coded[0].avqCog as number);
  const lastSum =
    (coded[coded.length - 1].avqPhy as number) + (coded[coded.length - 1].avqCog as number);
  if (lastSum < firstSum) return "improved";
  if (lastSum > firstSum) return "worsened";
  return "stable";
}

export function matchesIntensityFilter(stay: RhsStay, filter: IntensityFilter): boolean {
  return (
    stay.typeHosp === filter.mode &&
    stay.cm !== "90" &&
    stay.gr.length >= 5 &&
    stay.gr[4] === filter.code
  );
}

export function matchesAvqItemFilter(stay: RhsStay, filter: AvqItemFilter): boolean {
  return stay.records.some((r) => r.avq[filter.key] === filter.score);
}

export function matchesAvqDeltaFilter(
  stay: RhsStay,
  filter: Exclude<AvqDeltaFilter, "">,
): boolean {
  return getStayAvqDeltaState(stay) === filter;
}

export function matchesWeekdayFilter(stay: RhsStay, filter: WeekdayFilter): boolean {
  if (filter.kind === "hcEntry") {
    return stay.typeHosp === "HC" && Boolean(stay.entryDate) && getIsoWeekdayIndex(stay.entryDate) === filter.dayIndex;
  }
  if (filter.kind === "hcExit") {
    return stay.typeHosp === "HC" && Boolean(stay.exitDate) && getIsoWeekdayIndex(stay.exitDate) === filter.dayIndex;
  }
  return stay.records.some(
    (r) =>
      r.typeHosp === "HTP" &&
      r.presence.length === 7 &&
      r.presence[filter.dayIndex] === "1",
  );
}

export function formatAvqDeltaLabel(filter: Exclude<AvqDeltaFilter, "">): string {
  if (filter === "improved") return "AVQ : En progrès ↓";
  if (filter === "worsened") return "AVQ : Dégradation ↑";
  return "AVQ : Stables =";
}

export function formatWeekdayFilterLabel(filter: WeekdayFilter): string {
  const day = WEEKDAY_LABELS[filter.dayIndex] || `J${filter.dayIndex + 1}`;
  if (filter.kind === "hcEntry") return `Entrée HC : ${day}`;
  if (filter.kind === "hcExit") return `Sortie HC : ${day}`;
  return `Venue HTP : ${day}`;
}
