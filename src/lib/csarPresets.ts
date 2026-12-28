import type { CsarFreq, CsarLieuMod, CsarTimeMod } from "./csarLogic";
import type { CsarAct } from "./pmsiExtras";

export interface SimLine {
  id: string;
  code: string;
  intervenant: string;
  coll: "0" | "1";
  timeMod: CsarTimeMod;
  lieuMod: CsarLieuMod;
  qty: number;
  freq: CsarFreq;
}

export interface SimPreset {
  id: string;
  name: string;
  mode: "hc" | "htp";
  stayDays: number;
  selectedGn: string;
  lines: Omit<SimLine, "id">[];
}

export interface BuildSimLineOptions {
  id?: string;
  intervenant?: string;
  collFilter?: "" | "0" | "1" | "2";
}

export function createSimLineId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Construit une ligne de simulateur à partir d'un acte CSAR, en réutilisant
 * les filtres actifs du catalogue (intervenant, modalité ind./coll.) lorsqu'ils
 * sont compatibles avec l'acte.
 */
export function buildSimLineFromAct(
  act: Pick<CsarAct, "code" | "type" | "coll" | "intervenants" | "ponderations">,
  options: BuildSimLineOptions = {},
): SimLine {
  let defaultColl: "0" | "1";
  if (options.collFilter === "1" && (act.coll === "1" || act.coll === "2")) {
    defaultColl = "1";
  } else if (options.collFilter === "0" && (act.coll === "0" || act.coll === "2")) {
    defaultColl = "0";
  } else {
    defaultColl = act.coll === "1" ? "1" : "0";
  }

  const requestedInt = options.intervenant?.trim() || "";
  const isRequestedCompatible = Boolean(
    requestedInt &&
      (act.intervenants.includes(requestedInt) ||
        act.ponderations.some((p) => p.intervenant === requestedInt)),
  );

  const defaultInt = isRequestedCompatible
    ? requestedInt
    : act.intervenants.length > 0
      ? act.intervenants[0]
      : act.ponderations[0]?.intervenant || "00";

  return {
    id: options.id ?? createSimLineId(),
    code: act.code,
    intervenant: defaultInt,
    coll: defaultColl,
    timeMod: "",
    lieuMod: "",
    qty: 1,
    freq: act.type === "E" || act.type === "M" ? "total" : "week",
  };
}

export const SIM_PRESETS_KEY = "dim:csar:sim:presets";
export const SIM_LINES_KEY = "dim:csar:sim:lines";
export const SIM_STAY_DAYS_KEY = "dim:csar:sim:stayDays";
export const SIM_MODE_KEY = "dim:csar:sim:mode";
export const SIM_GN_KEY = "dim:csar:sim:gn";
export const SIM_ACTIVE_PRESET_KEY = "dim:csar:sim:activePreset";

export const DEFAULT_PRESETS: SimPreset[] = [
  {
    id: "preset-avc",
    name: "AVC · 21 j",
    mode: "hc",
    stayDays: 21,
    selectedGn: "0147",
    lines: [
      { code: "07E04", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "07S06", intervenant: "22", coll: "0", timeMod: "T1", lieuMod: "", qty: 5, freq: "week" },
      { code: "01E01", intervenant: "24", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "11S01", intervenant: "27", coll: "0", timeMod: "", lieuMod: "", qty: 3, freq: "week" },
      { code: "07S08", intervenant: "70", coll: "1", timeMod: "", lieuMod: "", qty: 2, freq: "week" },
    ],
  },
  {
    id: "preset-ortho",
    name: "Ortho hanche · 21 j",
    mode: "hc",
    stayDays: 21,
    selectedGn: "0840",
    lines: [
      { code: "07E03", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "07S03", intervenant: "22", coll: "0", timeMod: "T0", lieuMod: "", qty: 5, freq: "week" },
      { code: "07S07", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 5, freq: "week" },
      { code: "11S01", intervenant: "27", coll: "0", timeMod: "", lieuMod: "", qty: 2, freq: "week" },
    ],
  },
  {
    id: "preset-neuro",
    name: "Neuro · 28 j",
    mode: "hc",
    stayDays: 28,
    selectedGn: "0109",
    lines: [
      { code: "07E04", intervenant: "22", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "07S06", intervenant: "22", coll: "0", timeMod: "T1", lieuMod: "", qty: 5, freq: "week" },
      { code: "01E01", intervenant: "33", coll: "0", timeMod: "", lieuMod: "", qty: 1, freq: "total" },
      { code: "01S01", intervenant: "24", coll: "0", timeMod: "", lieuMod: "", qty: 3, freq: "week" },
      { code: "11S01", intervenant: "27", coll: "0", timeMod: "", lieuMod: "", qty: 3, freq: "week" },
    ],
  },
];
