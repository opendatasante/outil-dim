import { serializeSmrFixedLine } from "./rhsParser";
import type { RhsActCcam, RhsActCsar } from "./rhsTypes";

interface SampleStaySeed {
  numSejour: string;
  um: string;
  birth: string;
  sexe: "1" | "2";
  entry: string;
  exit?: string;
  modeEntree: string;
  modeSortie?: string;
  typeHosp: "1" | "2";
  weeks: { numSemaine: string; presence: string; avq: string; mmp?: string; gme?: string; csar?: RhsActCsar[]; ccam?: RhsActCcam[] }[];
  fppc: string;
  mmp: string;
  ae?: string;
  das?: string[];
  gme?: string;
  gmt?: string;
  codeErreurFg?: string;
  postChir?: boolean;
}

const FINESS = "750100042";

function repeatActs(base: RhsActCsar[], factor = 1): RhsActCsar[] {
  return base.map((a) => ({
    ...a,
    points: Math.round(a.points * factor * 10) / 10,
  }));
}

const NEURO_CSAR: RhsActCsar[] = [
  { code: "01A0101", intervenant: "11", points: 24.5, count: 4, lieu: "1" },
  { code: "02B0301", intervenant: "21", points: 18.0, count: 3, lieu: "1" },
  { code: "04A0201", intervenant: "31", points: 16.5, count: 2, lieu: "1" },
];

const ORTHO_CSAR: RhsActCsar[] = [
  { code: "01A0101", intervenant: "11", points: 22.0, count: 5, lieu: "1" },
  { code: "03A0401", intervenant: "21", points: 14.0, count: 2, lieu: "2" },
];

const CARDIO_CSAR: RhsActCsar[] = [
  { code: "05A0101", intervenant: "11", points: 20.5, count: 4, lieu: "2" },
  { code: "06A0201", intervenant: "41", points: 12.0, count: 2, lieu: "1" },
];

const PALL_CSAR: RhsActCsar[] = [
  { code: "09A0101", intervenant: "51", points: 11.0, count: 2, lieu: "1" },
];

const SEEDS: SampleStaySeed[] = [
  // === NEUROLOGIE HC (AVC / hémiplégie) ===
  {
    numSejour: "SMR20260001", um: "NEU01", birth: "1958-04-12", sexe: "1",
    entry: "2026-01-05", exit: "2026-02-15", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "G811", ae: "I633", das: ["I10", "E1190", "R4700"],
    gme: "0109TC2", gmt: "0042", postChir: false,
    weeks: [
      { numSemaine: "022026", presence: "1111111", avq: "443322", csar: NEURO_CSAR },
      { numSemaine: "032026", presence: "1111111", avq: "433222", csar: NEURO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "332221", csar: repeatActs(NEURO_CSAR, 1.1) },
      { numSemaine: "052026", presence: "1111111", avq: "322211", csar: repeatActs(NEURO_CSAR, 1.1) },
      { numSemaine: "062026", presence: "1111111", avq: "222111", csar: NEURO_CSAR },
      { numSemaine: "072026", presence: "1111110", avq: "221111", csar: repeatActs(NEURO_CSAR, 0.8) },
    ],
  },
  {
    numSejour: "SMR20260002", um: "NEU01", birth: "1964-09-23", sexe: "2",
    entry: "2026-01-08", exit: "2026-02-02", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "G819", ae: "I639", das: ["I10", "N390"],
    gme: "0109SB2", gmt: "0034",
    weeks: [
      { numSemaine: "022026", presence: "0001111", avq: "332221", csar: repeatActs(NEURO_CSAR, 0.6) },
      { numSemaine: "032026", presence: "1111111", avq: "322221", csar: NEURO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "222111", csar: NEURO_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "221111", csar: NEURO_CSAR },
      { numSemaine: "062026", presence: "1000000", avq: "211111", csar: repeatActs(NEURO_CSAR, 0.4) },
    ],
  },
  {
    numSejour: "SMR20260003", um: "NEU01", birth: "1949-02-14", sexe: "1",
    entry: "2026-01-12", exit: "2026-01-29", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "G811", ae: "I634", das: ["E1190", "J189"],
    gme: "0109SB1", gmt: "0033", // CMA potentielle (J189)
    weeks: [
      { numSemaine: "032026", presence: "1111111", avq: "333222", csar: NEURO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "322221", csar: NEURO_CSAR },
      { numSemaine: "052026", presence: "1111000", avq: "222111", csar: repeatActs(NEURO_CSAR, 0.7) },
    ],
  },
  // Anomalie : changement de MMP + AVQ identiques sur 3 semaines
  {
    numSejour: "SMR20260004", um: "NEU01", birth: "1972-11-05", sexe: "2",
    entry: "2026-01-05", exit: "2026-01-26", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "G8100", ae: "I610", das: ["I10", "G409"],
    gme: "0109SC2", gmt: "0036",
    weeks: [
      { numSemaine: "022026", presence: "1111111", avq: "333222", csar: NEURO_CSAR },
      { numSemaine: "032026", presence: "1111111", avq: "333222", mmp: "R4700", csar: NEURO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "333222", csar: NEURO_CSAR },
    ],
  },
  // Anomalie : Patient pédiatrique avec GR adulte
  {
    numSejour: "SMR20260005", um: "PED01", birth: "2016-06-18", sexe: "1",
    entry: "2026-01-12", exit: "2026-01-30", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "G800", ae: "P112", das: ["R268"],
    gme: "0109SB1", gmt: "0033",
    weeks: [
      { numSemaine: "032026", presence: "1111111", avq: "332222", csar: NEURO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "322211", csar: NEURO_CSAR },
      { numSemaine: "052026", presence: "1111100", avq: "222111", csar: NEURO_CSAR },
    ],
  },
  // === ORTHOPÉDIE HC ===
  {
    numSejour: "SMR20260006", um: "ORT01", birth: "1945-07-03", sexe: "2",
    entry: "2026-01-05", exit: "2026-01-25", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "Z966", ae: "S7200", das: ["I10", "M810"],
    gme: "0840TB1", gmt: "0757", postChir: true,
    weeks: [
      { numSemaine: "022026", presence: "1111111", avq: "332211", csar: ORTHO_CSAR },
      { numSemaine: "032026", presence: "1111111", avq: "222111", csar: ORTHO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "211111", csar: ORTHO_CSAR },
    ],
  },
  // Anomalie : Z966 sans AE
  {
    numSejour: "SMR20260007", um: "ORT01", birth: "1951-01-29", sexe: "2",
    entry: "2026-01-12", exit: "2026-02-01", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "Z966", ae: "", das: ["I10"],
    gme: "0840SA1", gmt: "0749", postChir: true,
    weeks: [
      { numSemaine: "032026", presence: "1111111", avq: "332111", csar: ORTHO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "221111", csar: ORTHO_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "111111", csar: ORTHO_CSAR },
    ],
  },
  {
    numSejour: "SMR20260008", um: "ORT01", birth: "1953-08-19", sexe: "1",
    entry: "2026-01-19", exit: "2026-02-08", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "Z966", ae: "M161", das: ["E6603", "I10"],
    gme: "0840SA1", gmt: "0749", postChir: true,
    weeks: [
      { numSemaine: "042026", presence: "1111111", avq: "222111", csar: ORTHO_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "211111", csar: ORTHO_CSAR },
      { numSemaine: "062026", presence: "1111111", avq: "111111", csar: ORTHO_CSAR },
    ],
  },
  // Anomalie : séjour court HC (< 8 j)
  {
    numSejour: "SMR20260009", um: "ORT01", birth: "1968-03-11", sexe: "1",
    entry: "2026-01-19", exit: "2026-01-23", modeEntree: "8", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "S8220", ae: "", das: ["I10"],
    gme: "0837SA1", gmt: "0698", postChir: true,
    weeks: [
      { numSemaine: "042026", presence: "1111100", avq: "221111", csar: ORTHO_CSAR },
    ],
  },
  // Anomalie : aucun acte CSAR
  {
    numSejour: "SMR20260010", um: "ORT01", birth: "1939-12-02", sexe: "2",
    entry: "2026-01-26", exit: "2026-02-12", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "S7200", ae: "", das: ["F03", "I10"],
    gme: "0837SC1", gmt: "0702",
    weeks: [
      { numSemaine: "052026", presence: "1111111", avq: "443332", csar: [] },
      { numSemaine: "062026", presence: "1111111", avq: "433332", csar: [] },
      { numSemaine: "072026", presence: "1111000", avq: "333222", csar: [] },
    ],
  },
  // Anomalie : Séjour HC > 90 jours (bascule GMT 7xxx à vérifier)
  {
    numSejour: "SMR20260011", um: "NEU01", birth: "1960-05-07", sexe: "1",
    entry: "2025-11-10", exit: "2026-02-18", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "G822", ae: "S141", das: ["N319", "L892"],
    gme: "0147TC2", gmt: "0245",
    weeks: [
      { numSemaine: "022026", presence: "1111111", avq: "444322", csar: NEURO_CSAR },
      { numSemaine: "032026", presence: "1111111", avq: "443322", csar: NEURO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "433311", csar: NEURO_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "333211", csar: NEURO_CSAR },
      { numSemaine: "062026", presence: "1111111", avq: "332211", csar: NEURO_CSAR },
      { numSemaine: "072026", presence: "1111111", avq: "322211", csar: NEURO_CSAR },
      { numSemaine: "082026", presence: "1110000", avq: "322111", csar: repeatActs(NEURO_CSAR, 0.5) },
    ],
  },
  // === CARDIO & PNEUMO HC ===
  {
    numSejour: "SMR20260012", um: "CAR01", birth: "1957-10-14", sexe: "1",
    entry: "2026-01-12", exit: "2026-02-01", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "I2140", ae: "", das: ["I10", "E785", "Z951"],
    gme: "0506SB1", gmt: "0407",
    weeks: [
      { numSemaine: "032026", presence: "1111111", avq: "221111", csar: CARDIO_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "111111", csar: CARDIO_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "111111", csar: CARDIO_CSAR },
    ],
  },
  {
    numSejour: "SMR20260013", um: "CAR01", birth: "1942-03-30", sexe: "2",
    entry: "2026-01-19", exit: "2026-02-09", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "I5000", ae: "", das: ["I489", "N183"],
    gme: "0506SA2", gmt: "0406",
    weeks: [
      { numSemaine: "042026", presence: "1111111", avq: "332221", csar: CARDIO_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "322211", csar: CARDIO_CSAR },
      { numSemaine: "062026", presence: "1111111", avq: "221111", csar: CARDIO_CSAR },
    ],
  },
  {
    numSejour: "SMR20260014", um: "PNE01", birth: "1955-08-22", sexe: "1",
    entry: "2026-01-05", exit: "2026-01-24", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "J441", ae: "", das: ["F172", "J961"],
    gme: "0406SB2", gmt: "0320",
    weeks: [
      { numSemaine: "022026", presence: "1111111", avq: "322211", csar: CARDIO_CSAR },
      { numSemaine: "032026", presence: "1111111", avq: "221111", csar: CARDIO_CSAR },
      { numSemaine: "042026", presence: "1111110", avq: "211111", csar: CARDIO_CSAR },
    ],
  },
  // === SOINS PALLIATIFS ===
  {
    numSejour: "SMR20260015", um: "PAL01", birth: "1938-11-12", sexe: "2",
    entry: "2026-01-12", exit: "2026-01-26", modeEntree: "6", modeSortie: "9", typeHosp: "1",
    fppc: "Z515", mmp: "C349", ae: "", das: ["R522", "Z515"],
    gme: "2303TA1", gmt: "1267",
    weeks: [
      { numSemaine: "032026", presence: "1111111", avq: "444432", csar: PALL_CSAR },
      { numSemaine: "042026", presence: "1111111", avq: "444443", csar: PALL_CSAR },
    ],
  },
  // Anomalie critique : GN 2303 avec sévérité 2 impossible !
  {
    numSejour: "SMR20260016", um: "PAL01", birth: "1946-02-05", sexe: "1",
    entry: "2026-01-19", exit: "2026-02-02", modeEntree: "6", modeSortie: "9", typeHosp: "1",
    fppc: "Z515", mmp: "Z515", ae: "C189", das: ["R64", "E43"],
    gme: "2303TB2", gmt: "1270",
    weeks: [
      { numSemaine: "042026", presence: "1111111", avq: "444433", csar: PALL_CSAR },
      { numSemaine: "052026", presence: "1111111", avq: "444444", csar: PALL_CSAR },
    ],
  },
  // === ANOMALIES CRITIQUES FORMAT / COHÉRENCE ===
  // Anomalie critique : MMP manquante + AVQ invalide
  {
    numSejour: "SMR20260017", um: "ORT01", birth: "1962-04-17", sexe: "1",
    entry: "2026-01-26", exit: "2026-02-08", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "", mmp: "", ae: "", das: ["I10"],
    gme: "9001UA0", gmt: "", codeErreurFg: "028",
    weeks: [
      { numSemaine: "052026", presence: "1111111", avq: "000000", csar: ORTHO_CSAR },
      { numSemaine: "062026", presence: "1111111", avq: "221111", csar: ORTHO_CSAR },
    ],
  },
  // Anomalie critique : doublon de semaine
  {
    numSejour: "SMR20260018", um: "CAR01", birth: "1961-09-09", sexe: "2",
    entry: "2026-02-02", exit: "2026-02-15", modeEntree: "6", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "I5000", ae: "", das: ["I10"],
    gme: "0506SB1", gmt: "0407",
    weeks: [
      { numSemaine: "062026", presence: "1111111", avq: "222111", csar: CARDIO_CSAR },
      { numSemaine: "062026", presence: "1111111", avq: "222111", csar: CARDIO_CSAR },
    ],
  },
  // Anomalie critique : sortie < entrée
  {
    numSejour: "SMR20260019", um: "ORT01", birth: "1970-01-15", sexe: "1",
    entry: "2026-02-10", exit: "2026-02-05", modeEntree: "8", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "S7200", ae: "", das: ["I10"],
    gme: "0837SA1", gmt: "0698",
    weeks: [
      { numSemaine: "062026", presence: "1111100", avq: "221111", csar: ORTHO_CSAR },
    ],
  },
  // Anomalie critique : code CIM-10 parent NNN (S69) + code inconnu (ZZ99)
  {
    numSejour: "SMR20260020", um: "ORT01", birth: "1978-07-24", sexe: "1",
    entry: "2026-01-26", exit: "2026-02-09", modeEntree: "8", modeSortie: "8", typeHosp: "1",
    fppc: "Z501", mmp: "S69", ae: "", das: ["ZZ99"],
    gme: "0837SA1", gmt: "0698",
    weeks: [
      { numSemaine: "052026", presence: "1111111", avq: "211111", csar: ORTHO_CSAR },
      { numSemaine: "062026", presence: "1111111", avq: "111111", csar: ORTHO_CSAR },
    ],
  },
  // === HTP (Hospitalisation à Temps Partiel) ===
  {
    numSejour: "HTP20260001", um: "HTP01", birth: "1969-05-12", sexe: "1",
    entry: "2026-01-06", exit: "2026-02-20", modeEntree: "8", modeSortie: "8", typeHosp: "2",
    fppc: "Z501", mmp: "I251", ae: "", das: ["I10", "E785"],
    gme: "0506JA0", gmt: "0403",
    weeks: [
      { numSemaine: "022026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.5) },
      { numSemaine: "032026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.5) },
      { numSemaine: "042026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.5) },
      { numSemaine: "052026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.5) },
      { numSemaine: "062026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.5) },
    ],
  },
  {
    numSejour: "HTP20260002", um: "HTP01", birth: "1974-08-30", sexe: "2",
    entry: "2026-01-12", exit: "2026-02-13", modeEntree: "8", modeSortie: "8", typeHosp: "2",
    fppc: "Z501", mmp: "G811", ae: "I633", das: ["R4700"],
    gme: "0109KA0", gmt: "0026",
    weeks: [
      { numSemaine: "032026", presence: "1010100", avq: "221111", csar: repeatActs(NEURO_CSAR, 0.7) },
      { numSemaine: "042026", presence: "1010100", avq: "221111", csar: repeatActs(NEURO_CSAR, 0.7) },
      { numSemaine: "052026", presence: "1010100", avq: "111111", csar: repeatActs(NEURO_CSAR, 0.7) },
      { numSemaine: "062026", presence: "1010100", avq: "111111", csar: repeatActs(NEURO_CSAR, 0.7) },
    ],
  },
  // Anomalie critique : HTP avec GME non A0 !
  {
    numSejour: "HTP20260003", um: "HTP01", birth: "1966-12-01", sexe: "1",
    entry: "2026-01-19", exit: "2026-02-06", modeEntree: "8", modeSortie: "8", typeHosp: "2",
    fppc: "Z501", mmp: "M545", ae: "", das: [],
    gme: "0840SA1", gmt: "0749",
    weeks: [
      { numSemaine: "042026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.6) },
      { numSemaine: "052026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.6) },
      { numSemaine: "062026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.6) },
    ],
  },
  // HTP Téléréadaptation
  {
    numSejour: "HTP20260004", um: "HTP01", birth: "1981-03-19", sexe: "2",
    entry: "2026-01-19", exit: "2026-02-19", modeEntree: "8", modeSortie: "8", typeHosp: "2",
    fppc: "Z753", mmp: "J449", ae: "", das: ["F172"],
    gme: "0406HA0", gmt: "0311",
    weeks: [
      { numSemaine: "042026", presence: "1010000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.4) },
      { numSemaine: "052026", presence: "1010000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.4) },
      { numSemaine: "062026", presence: "1010000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.4) },
      { numSemaine: "072026", presence: "1010000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.4) },
    ],
  },
  // Séjour en cours (sans date de sortie)
  {
    numSejour: "SMR20260021", um: "NEU01", birth: "1954-06-25", sexe: "2",
    entry: "2026-02-02", modeEntree: "6", typeHosp: "1",
    fppc: "Z501", mmp: "G811", ae: "I635", das: ["I10", "F329"],
    gme: "0109SB1", gmt: "0033",
    weeks: [
      { numSemaine: "062026", presence: "1111111", avq: "333222", csar: NEURO_CSAR },
      { numSemaine: "072026", presence: "1111111", avq: "332221", csar: NEURO_CSAR },
      { numSemaine: "082026", presence: "1111100", avq: "322211", csar: NEURO_CSAR },
    ],
  },
];

function buildExpandedSeeds(): SampleStaySeed[] {
  const extra: SampleStaySeed[] = [
    {
      numSejour: "SMR20260022", um: "ORT01", birth: "1948-04-08", sexe: "2",
      entry: "2026-01-05", exit: "2026-01-31", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "Z966", ae: "S7210", das: ["I10", "E1190", "D649"],
      gme: "0840SB1", gmt: "0751", postChir: true,
      weeks: [
        { numSemaine: "022026", presence: "1111111", avq: "332211", csar: ORTHO_CSAR },
        { numSemaine: "032026", presence: "1111111", avq: "322111", csar: ORTHO_CSAR },
        { numSemaine: "042026", presence: "1111111", avq: "221111", csar: ORTHO_CSAR },
        { numSemaine: "052026", presence: "1111110", avq: "211111", csar: ORTHO_CSAR },
      ],
    },
    {
      numSejour: "SMR20260023", um: "ORT01", birth: "1941-10-12", sexe: "2",
      entry: "2026-01-12", exit: "2026-02-07", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "S7200", ae: "", das: ["M810", "I10", "N390"],
      gme: "0837SC2", gmt: "0703",
      weeks: [
        { numSemaine: "032026", presence: "1111111", avq: "433221", csar: ORTHO_CSAR },
        { numSemaine: "042026", presence: "1111111", avq: "332211", csar: ORTHO_CSAR },
        { numSemaine: "052026", presence: "1111111", avq: "322111", csar: ORTHO_CSAR },
        { numSemaine: "062026", presence: "1111110", avq: "222111", csar: ORTHO_CSAR },
      ],
    },
    {
      numSejour: "SMR20260024", um: "CAR01", birth: "1959-01-20", sexe: "1",
      entry: "2026-01-19", exit: "2026-02-06", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "I2100", ae: "", das: ["I10", "E1190", "E785"],
      gme: "0506SA1", gmt: "0405",
      weeks: [
        { numSemaine: "042026", presence: "1111111", avq: "211111", csar: CARDIO_CSAR },
        { numSemaine: "052026", presence: "1111111", avq: "111111", csar: CARDIO_CSAR },
        { numSemaine: "062026", presence: "1111100", avq: "111111", csar: CARDIO_CSAR },
      ],
    },
    {
      numSejour: "SMR20260025", um: "PNE01", birth: "1952-07-15", sexe: "1",
      entry: "2026-01-26", exit: "2026-02-14", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "J440", ae: "", das: ["J961", "I10", "F172"],
      gme: "0406SB1", gmt: "0319",
      weeks: [
        { numSemaine: "052026", presence: "1111111", avq: "322211", csar: CARDIO_CSAR },
        { numSemaine: "062026", presence: "1111111", avq: "221111", csar: CARDIO_CSAR },
        { numSemaine: "072026", presence: "1111110", avq: "211111", csar: CARDIO_CSAR },
      ],
    },
    {
      numSejour: "SMR20260026", um: "NEU01", birth: "1963-11-02", sexe: "2",
      entry: "2026-01-19", exit: "2026-02-22", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "G811", ae: "I633", das: ["I10", "E1190"],
      gme: "0109TC1", gmt: "0041",
      weeks: [
        { numSemaine: "042026", presence: "1111111", avq: "433221", csar: NEURO_CSAR },
        { numSemaine: "052026", presence: "1111111", avq: "332221", csar: NEURO_CSAR },
        { numSemaine: "062026", presence: "1111111", avq: "322211", csar: NEURO_CSAR },
        { numSemaine: "072026", presence: "1111111", avq: "222111", csar: NEURO_CSAR },
        { numSemaine: "082026", presence: "1111111", avq: "221111", csar: NEURO_CSAR },
      ],
    },
    {
      numSejour: "HTP20260005", um: "HTP01", birth: "1977-02-28", sexe: "1",
      entry: "2026-01-20", exit: "2026-02-20", modeEntree: "8", modeSortie: "8", typeHosp: "2",
      fppc: "Z501", mmp: "M171", ae: "", das: ["E6603"],
      gme: "0840IA0", gmt: "0746",
      weeks: [
        { numSemaine: "042026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.7) },
        { numSemaine: "052026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.7) },
        { numSemaine: "062026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.7) },
        { numSemaine: "072026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.7) },
        { numSemaine: "082026", presence: "0101000", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.7) },
      ],
    },
    {
      numSejour: "HTP20260006", um: "HTP01", birth: "1965-09-14", sexe: "2",
      entry: "2026-01-13", exit: "2026-02-12", modeEntree: "8", modeSortie: "8", typeHosp: "2",
      fppc: "Z501", mmp: "I5000", ae: "", das: ["I10", "E1190"],
      gme: "0506JA0", gmt: "0403",
      weeks: [
        { numSemaine: "032026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.6) },
        { numSemaine: "042026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.6) },
        { numSemaine: "052026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.6) },
        { numSemaine: "062026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.6) },
        { numSemaine: "072026", presence: "0101000", avq: "111111", csar: repeatActs(CARDIO_CSAR, 0.6) },
      ],
    },
    {
      numSejour: "SMR20260027", um: "NEU01", birth: "1943-06-01", sexe: "1",
      entry: "2026-01-05", exit: "2026-01-18", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "G20", ae: "", das: ["F023", "I10", "R268"],
      gme: "0147SB1", gmt: "0236",
      weeks: [
        { numSemaine: "022026", presence: "1111111", avq: "333222", csar: NEURO_CSAR },
        { numSemaine: "032026", presence: "1111111", avq: "332222", csar: NEURO_CSAR },
      ],
    },
    {
      numSejour: "SMR20260028", um: "ORT01", birth: "1956-03-22", sexe: "2",
      entry: "2026-02-02", exit: "2026-02-21", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "Z966", ae: "M171", das: ["I10"],
      gme: "0840SA1", gmt: "0749", postChir: true,
      weeks: [
        { numSemaine: "062026", presence: "1111111", avq: "322111", csar: ORTHO_CSAR },
        { numSemaine: "072026", presence: "1111111", avq: "221111", csar: ORTHO_CSAR },
        { numSemaine: "082026", presence: "1111110", avq: "111111", csar: ORTHO_CSAR },
      ],
    },
    {
      numSejour: "HTP20260007", um: "HTP01", birth: "1971-04-14", sexe: "1",
      entry: "2026-01-27", exit: "2026-02-20", modeEntree: "8", modeSortie: "8", typeHosp: "2",
      fppc: "Z501", mmp: "G819", ae: "I639", das: ["I10"],
      gme: "0109JA0", gmt: "0025",
      weeks: [
        { numSemaine: "052026", presence: "1010100", avq: "221111", csar: repeatActs(NEURO_CSAR, 0.8) },
        { numSemaine: "062026", presence: "1010100", avq: "211111", csar: repeatActs(NEURO_CSAR, 0.8) },
        { numSemaine: "072026", presence: "1010100", avq: "111111", csar: repeatActs(NEURO_CSAR, 0.8) },
        { numSemaine: "082026", presence: "1010100", avq: "111111", csar: repeatActs(NEURO_CSAR, 0.8) },
      ],
    },
    // Démo : séjour HC à GME hétérogènes + écart JP vs nuitées (permission week-end)
    {
      numSejour: "SMR20260029", um: "NEU01", birth: "1960-02-18", sexe: "1",
      entry: "2026-01-05", exit: "2026-01-25", modeEntree: "6", modeSortie: "8", typeHosp: "1",
      fppc: "Z501", mmp: "G811", ae: "I633", das: ["I10", "E1190"],
      gme: "0109TC2", gmt: "0042",
      weeks: [
        { numSemaine: "022026", presence: "1111111", avq: "433221", gme: "0109TC2", csar: NEURO_CSAR },
        { numSemaine: "032026", presence: "1111100", avq: "332211", gme: "0109SB2", csar: repeatActs(NEURO_CSAR, 0.7) },
        { numSemaine: "042026", presence: "1111100", avq: "222111", gme: "0109SB1", csar: repeatActs(NEURO_CSAR, 0.6) },
      ],
    },
    // Démo : séjour HTP avec venue samedi (HDJ_WEEKEND) + 1 semaine à 0 venue
    {
      numSejour: "HTP20260008", um: "HTP01", birth: "1967-08-11", sexe: "2",
      entry: "2026-01-12", exit: "2026-01-31", modeEntree: "8", modeSortie: "8", typeHosp: "2",
      fppc: "Z501", mmp: "M545", ae: "", das: ["I10"],
      gme: "0840KA0", gmt: "0748",
      weeks: [
        { numSemaine: "032026", presence: "1010010", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.6) },
        { numSemaine: "042026", presence: "0000000", avq: "111111", csar: [] },
        { numSemaine: "052026", presence: "1010100", avq: "111111", csar: repeatActs(ORTHO_CSAR, 0.6) },
      ],
    },
    // Démo : séjour HC en cours proche du seuil spécialisé S (0840 : 300 pts / 45 pts/j)
    {
      numSejour: "SMR20260030", um: "ORT01", birth: "1957-09-12", sexe: "2",
      entry: "2026-02-09", modeEntree: "6", typeHosp: "1",
      fppc: "Z501", mmp: "Z966", ae: "M161", das: ["I10", "E1190"],
      gme: "0840TA1", gmt: "0750", postChir: true,
      weeks: [
        {
          numSemaine: "072026", presence: "1111100", avq: "322111",
          csar: [
            { code: "07S0301", intervenant: "22", points: 135, count: 4, lieu: "1" },
            { code: "11S0101", intervenant: "27", points: 130, count: 3, lieu: "1" },
          ],
        },
      ],
    },
    // Démo : séjour HC en cours déjà au palier optimal S (0840 : >= 300 pts et >= 45 pts/j)
    {
      numSejour: "SMR20260031", um: "ORT01", birth: "1964-03-27", sexe: "1",
      entry: "2026-02-02", modeEntree: "6", typeHosp: "1",
      fppc: "Z501", mmp: "Z966", ae: "M161", das: ["I10"],
      gme: "0840SA1", gmt: "0749", postChir: true,
      weeks: [
        {
          numSemaine: "062026", presence: "1111111", avq: "321111",
          csar: [
            { code: "07S0301", intervenant: "22", points: 165, count: 5, lieu: "1" },
            { code: "11S0101", intervenant: "27", points: 110, count: 3, lieu: "1" },
          ],
        },
        {
          numSemaine: "072026", presence: "1111100", avq: "211111",
          csar: [
            { code: "07S0301", intervenant: "22", points: 140, count: 4, lieu: "1" },
            { code: "11S0101", intervenant: "27", points: 95, count: 3, lieu: "1" },
          ],
        },
      ],
    },
    // Démo : séjour HTP en cours proche du palier I très intensif (0841 : 120 pts/venue)
    {
      numSejour: "HTP20260009", um: "HTP01", birth: "1969-11-05", sexe: "2",
      entry: "2026-02-03", modeEntree: "8", typeHosp: "2",
      fppc: "Z501", mmp: "M171", ae: "", das: ["I10"],
      gme: "0841JA0", gmt: "0756",
      weeks: [
        {
          numSemaine: "062026", presence: "0101000", avq: "111111",
          csar: [
            { code: "07S0301", intervenant: "22", points: 130, count: 4, lieu: "1" },
            { code: "11S0101", intervenant: "27", points: 80, count: 2, lieu: "1" },
          ],
        },
        {
          numSemaine: "072026", presence: "0101000", avq: "111111",
          csar: [
            { code: "07S0301", intervenant: "22", points: 120, count: 3, lieu: "1" },
            { code: "11S0101", intervenant: "27", points: 80, count: 2, lieu: "1" },
          ],
        },
      ],
    },
  ];

  return [...SEEDS, ...extra];
}

/**
 * Génère un fichier texte RHS SMR réaliste au format fixe M0D avec codes CIM-10 2027
 * et couples GME/GMT 2026 exacts (plus des anomalies métier intentionnelles pour démonstration).
 */
export function generateSampleRhsFile(): { fileName: string; content: string; staysCount: number } {
  const allSeeds = buildExpandedSeeds();
  const lines: string[] = [];

  for (const s of allSeeds) {
    for (const w of s.weeks) {
      lines.push(
        serializeSmrFixedLine({
          finess: FINESS,
          versionFormat: "M0D",
          numSejour: s.numSejour,
          numSemaine: w.numSemaine,
          um: s.um,
          dateNaissanceIso: s.birth,
          sexe: s.sexe,
          dateEntreeIso: s.entry,
          modeEntree: s.modeEntree,
          dateSortieIso: s.exit,
          modeSortie: s.modeSortie,
          typeHospCode: s.typeHosp,
          presence: w.presence,
          avq: w.avq,
          fppc: s.fppc,
          mmp: w.mmp ?? s.mmp,
          ae: s.ae,
          das: s.das,
          csarActs: w.csar,
          ccamActs: w.ccam,
          gme: w.gme ?? s.gme,
          gmt: s.gmt,
          codeErreurFg: s.codeErreurFg,
          postChir: s.postChir,
        }),
      );
    }
  }

  return {
    fileName: "RHS_SMR_EXEMPLE_M0D_2026.txt",
    content: lines.join("\n"),
    staysCount: allSeeds.length,
  };
}
