import { normCode } from "./normalize";
import type {
  HospType,
  ParsedFileFormat,
  RhsActCcam,
  RhsActCsar,
  RhsParseResult,
  RhsRecord,
} from "./rhsTypes";

/**
 * Schéma fixe inspiré du format ATIH RHS SMR (M0C / M0D / M0E — positions 1-indexées).
 * Isolé ici afin de permettre ultérieurement l'ajustement fin à partir de Formats_SMR_2027.xlsx
 * ainsi que l'ajout des autres secteurs (MCO, HAD, PSY).
 */
export const SMR_RHS_FIXED_FIELDS = [
  { name: "finess", start: 1, length: 9, label: "FINESS géographique / e-PMSI" },
  { name: "versionFormat", start: 10, length: 3, label: "Version de format (M0C, M0D…)" },
  { name: "numSejour", start: 13, length: 20, label: "Numéro de séjour SMR" },
  { name: "numSemaine", start: 33, length: 6, label: "Semaine ISO (SSAAAA)" },
  { name: "um", start: 39, length: 5, label: "Code unité médicale (UM)" },
  { name: "dateNaissance", start: 44, length: 8, label: "Date de naissance (JJMMAAAA)" },
  { name: "sexe", start: 52, length: 1, label: "Sexe (1=H, 2=F)" },
  { name: "dateEntree", start: 53, length: 8, label: "Date d'entrée (JJMMAAAA)" },
  { name: "modeEntree", start: 61, length: 2, label: "Mode d'entrée" },
  { name: "provenance", start: 63, length: 1, label: "Provenance" },
  { name: "dateSortie", start: 64, length: 8, label: "Date de sortie (JJMMAAAA)" },
  { name: "modeSortie", start: 72, length: 2, label: "Mode de sortie" },
  { name: "destination", start: 74, length: 1, label: "Destination" },
  { name: "typeHosp", start: 75, length: 1, label: "Type d'hospitalisation (1=HC, 2=HTP, 3=Séances)" },
  { name: "presence", start: 76, length: 7, label: "Indicateurs de présence lun→dim (0/1)" },
  { name: "avq", start: 83, length: 6, label: "Scores AVQ (6×1 car., 1 à 4)" },
  { name: "fppc", start: 89, length: 8, label: "FPPC (CIM-10)" },
  { name: "mmp", start: 97, length: 8, label: "MMP (CIM-10)" },
  { name: "ae", start: 105, length: 8, label: "AE (CIM-10)" },
  { name: "nbDas", start: 113, length: 2, label: "Nombre de DAS" },
  { name: "nbCsar", start: 115, length: 3, label: "Nombre d'actes CSAR(R)" },
  { name: "nbCcam", start: 118, length: 2, label: "Nombre d'actes CCAM" },
  { name: "gme", start: 120, length: 8, label: "GME (optionnel, RHS groupé)" },
  { name: "gmt", start: 128, length: 4, label: "GMT (optionnel, RHS groupé)" },
  { name: "codeErreurFg", start: 132, length: 3, label: "Code erreur FG (optionnel)" },
  { name: "postChir", start: 135, length: 1, label: "Statut post-chirurgical ≤ 90 j (1/0)" },
  { name: "zoneVariable", start: 141, length: 0, label: "Zone variable : DAS (8 car.), CSAR(R) (16 car.), CCAM (10 car.)" },
] as const;

export const SMR_FIXED_MIN_HEADER = 119;
export const SMR_FIXED_VAR_START = 140; // 0-indexed (= position 141)

function slicePos(line: string, start1: number, len: number): string {
  return line.slice(start1 - 1, start1 - 1 + len).trim();
}

function padRight(val: string, len: number): string {
  return val.slice(0, len).padEnd(len, " ");
}

function padNum(val: number, len: number): string {
  const n = Math.max(0, Math.round(val));
  return String(n).slice(0, len).padStart(len, "0");
}

export function cleanCimCode(raw: string): string {
  const s = normCode(raw || "");
  return /^[A-Z][0-9A-Z+]{2,9}$/.test(s) ? s : s.trim();
}

export function mapTypeHosp(raw: string): HospType {
  const v = (raw || "").trim().toUpperCase();
  if (v === "1" || v === "HC" || v.includes("COMPL")) return "HC";
  if (v === "2" || v === "HTP" || v.includes("PARTIEL") || v.includes("JOUR")) return "HTP";
  if (v === "3" || v.includes("SEANCE") || v.includes("SÉANCE")) return "SEANCES";
  return "INCONNU";
}

export function parseDateToIso(raw: string): string {
  const s = (raw || "").trim();
  if (!s || /^0+$/.test(s)) return "";
  // ISO YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return isValidCalendarDate(y, m, d) ? s : "";
  }
  // FR JJ/MM/AAAA
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split("/").map(Number);
    return isValidCalendarDate(y, m, d)
      ? `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
      : "";
  }
  // ATIH JJMMAAAA
  if (/^\d{8}$/.test(s)) {
    const d = Number(s.slice(0, 2));
    const m = Number(s.slice(2, 4));
    const y = Number(s.slice(4, 8));
    if (isValidCalendarDate(y, m, d)) {
      return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    // fallback AAAAMMJJ
    const y2 = Number(s.slice(0, 4));
    const m2 = Number(s.slice(4, 6));
    const d2 = Number(s.slice(6, 8));
    if (isValidCalendarDate(y2, m2, d2)) {
      return `${y2}-${String(m2).padStart(2, "0")}-${String(d2).padStart(2, "0")}`;
    }
  }
  return "";
}

export function isoToAtihDate(iso: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "        ";
  const [y, m, d] = iso.split("-");
  return `${d}${m}${y}`;
}

export function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

export function diffDaysIso(startIso: string, endIso: string): number | null {
  if (!startIso || !endIso) return null;
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return null;
  return Math.round((e - s) / 86_400_000);
}

export function calcAgeYears(birthIso: string, refIso: string): number | null {
  if (!birthIso || !refIso) return null;
  const [by, bm, bd] = birthIso.split("-").map(Number);
  const [ry, rm, rd] = refIso.split("-").map(Number);
  if (!by || !ry) return null;
  let age = ry - by;
  if (rm < bm || (rm === bm && rd < bd)) age -= 1;
  return age >= 0 && age <= 125 ? age : null;
}

export function normalizeWeekKey(raw: string): { numSemaine: string; weekSortKey: string } {
  const s = (raw || "").trim().toUpperCase();
  // SSAAAA
  if (/^\d{6}$/.test(s)) {
    const ww = s.slice(0, 2);
    const yyyy = s.slice(2, 6);
    if (Number(ww) >= 1 && Number(ww) <= 53 && Number(yyyy) >= 2000 && Number(yyyy) <= 2100) {
      return { numSemaine: s, weekSortKey: `${yyyy}-W${ww}` };
    }
  }
  // YYYY-WSS or YYYY-SS or SSS/AAAA
  const mIso = /^(\d{4})-?W(\d{1,2})$/.exec(s);
  if (mIso) {
    const ww = mIso[2].padStart(2, "0");
    return { numSemaine: `${ww}${mIso[1]}`, weekSortKey: `${mIso[1]}-W${ww}` };
  }
  const mFr = /^(\d{1,2})[/\-](\d{4})$/.exec(s);
  if (mFr) {
    const ww = mFr[1].padStart(2, "0");
    return { numSemaine: `${ww}${mFr[2]}`, weekSortKey: `${mFr[2]}-W${ww}` };
  }
  return { numSemaine: s, weekSortKey: s || "INCONNU" };
}

export function countPresence(rawPresence: string): {
  presence: string;
  presenceDays: number;
  monFriDays: number;
} {
  const clean = (rawPresence || "").replace(/\s/g, "");
  if (!/^[01]{7}$/.test(clean)) {
    return { presence: clean.slice(0, 7), presenceDays: 0, monFriDays: 0 };
  }
  let total = 0;
  let monFri = 0;
  for (let i = 0; i < 7; i += 1) {
    if (clean[i] === "1") {
      total += 1;
      if (i < 5) monFri += 1;
    }
  }
  return { presence: clean, presenceDays: total, monFriDays: monFri };
}

function parseAvqScores(raw: string) {
  const digits = (raw || "").padEnd(6, " ");
  const toNum = (ch: string) => (/^[1-4]$/.test(ch) ? Number(ch) : 0);
  const habillage = toNum(digits[0]);
  const deplacement = toNum(digits[1]);
  const alimentation = toNum(digits[2]);
  const continence = toNum(digits[3]);
  const comportement = toNum(digits[4]);
  const relation = toNum(digits[5]);

  const phyComplete = habillage > 0 && deplacement > 0 && alimentation > 0 && continence > 0;
  const cogComplete = comportement > 0 && relation > 0;

  return {
    avq: { habillage, deplacement, alimentation, continence, comportement, relation },
    avqPhy: phyComplete ? habillage + deplacement + alimentation + continence : null,
    avqCog: cogComplete ? comportement + relation : null,
  };
}

/**
 * Parse une ligne RHS SMR fixe (inspirée M0C/M0D/M0E ATIH).
 */
export function parseSmrFixedLine(line: string, lineNumber: number): RhsRecord {
  const rawLine = line.replace(/\r$/, "");
  if (rawLine.length < SMR_FIXED_MIN_HEADER) {
    return {
      lineNumber,
      rawLine,
      parseError: `Ligne trop courte (${rawLine.length} car., minimum attendu : ${SMR_FIXED_MIN_HEADER}).`,
      sector: "SMR",
      finess: "",
      versionFormat: "",
      numSejour: "",
      numSemaine: "",
      weekSortKey: "",
      um: "",
      dateNaissance: "",
      sexe: "",
      dateEntree: "",
      modeEntree: "",
      provenance: "",
      dateSortie: "",
      modeSortie: "",
      destination: "",
      typeHospCode: "",
      typeHosp: "INCONNU",
      presence: "",
      presenceDays: 0,
      monFriDays: 0,
      avq: {
        habillage: 0,
        deplacement: 0,
        alimentation: 0,
        continence: 0,
        comportement: 0,
        relation: 0,
      },
      avqPhy: null,
      avqCog: null,
      fppc: "",
      mmp: "",
      ae: "",
      das: [],
      csarActs: [],
      ccamActs: [],
      gme: "",
      gmt: "",
      codeErreurFg: "",
      postChir: false,
    };
  }

  const finess = slicePos(rawLine, 1, 9);
  const versionFormat = slicePos(rawLine, 10, 3);
  const numSejour = slicePos(rawLine, 13, 20);
  const week = normalizeWeekKey(slicePos(rawLine, 33, 6));
  const um = slicePos(rawLine, 39, 5);
  const dateNaissance = parseDateToIso(slicePos(rawLine, 44, 8));
  const sexeRaw = slicePos(rawLine, 52, 1);
  const sexe: "1" | "2" | "" = sexeRaw === "1" || sexeRaw === "2" ? sexeRaw : "";
  const dateEntree = parseDateToIso(slicePos(rawLine, 53, 8));
  const modeEntree = slicePos(rawLine, 61, 2);
  const provenance = slicePos(rawLine, 63, 1);
  const dateSortie = parseDateToIso(slicePos(rawLine, 64, 8));
  const modeSortie = slicePos(rawLine, 72, 2);
  const destination = slicePos(rawLine, 74, 1);
  const typeHospCode = slicePos(rawLine, 75, 1);
  const typeHosp = mapTypeHosp(typeHospCode);
  const pres = countPresence(rawLine.slice(75, 82));
  const avqParsed = parseAvqScores(rawLine.slice(82, 88));
  const fppc = cleanCimCode(slicePos(rawLine, 89, 8));
  const mmp = cleanCimCode(slicePos(rawLine, 97, 8));
  const ae = cleanCimCode(slicePos(rawLine, 105, 8));
  const nbDas = Math.max(0, Math.min(99, parseInt(slicePos(rawLine, 113, 2), 10) || 0));
  const nbCsar = Math.max(0, Math.min(999, parseInt(slicePos(rawLine, 115, 3), 10) || 0));
  const nbCcam = Math.max(0, Math.min(99, parseInt(slicePos(rawLine, 118, 2), 10) || 0));
  const gme = rawLine.length >= 127 ? slicePos(rawLine, 120, 8).toUpperCase() : "";
  const gmt = rawLine.length >= 131 ? slicePos(rawLine, 128, 4).toUpperCase() : "";
  const codeErreurFg = rawLine.length >= 134 ? slicePos(rawLine, 132, 3) : "";
  const postChirRaw = rawLine.length >= 135 ? slicePos(rawLine, 135, 1).toUpperCase() : "";
  const postChir = postChirRaw === "1" || postChirRaw === "O";

  let cursor = SMR_FIXED_VAR_START;
  const das: string[] = [];
  for (let i = 0; i < nbDas && cursor + 8 <= rawLine.length; i += 1) {
    const code = cleanCimCode(rawLine.slice(cursor, cursor + 8));
    if (code) das.push(code);
    cursor += 8;
  }

  const csarActs: RhsActCsar[] = [];
  for (let i = 0; i < nbCsar && cursor + 16 <= rawLine.length; i += 1) {
    const chunk = rawLine.slice(cursor, cursor + 16);
    const code = chunk.slice(0, 7).trim().toUpperCase();
    const intervenant = chunk.slice(7, 9).trim();
    const ptsRaw = chunk.slice(9, 13).trim();
    const cntRaw = chunk.slice(13, 15).trim();
    const lieu = chunk.slice(15, 16).trim();
    // Points stockés en dixièmes (ex: "0185" = 18.5 pts)
    const points = /^\d+$/.test(ptsRaw) ? Number(ptsRaw) / 10 : Number(ptsRaw.replace(",", ".")) || 0;
    const count = Math.max(1, parseInt(cntRaw, 10) || 1);
    if (code) {
      csarActs.push({ code, intervenant, points, count, lieu });
    }
    cursor += 16;
  }

  const ccamActs: RhsActCcam[] = [];
  for (let i = 0; i < nbCcam && cursor + 10 <= rawLine.length; i += 1) {
    const chunk = rawLine.slice(cursor, cursor + 10);
    const code = chunk.slice(0, 7).trim().toUpperCase();
    const phase = chunk.slice(7, 8).trim();
    const activite = chunk.slice(8, 9).trim();
    if (code) ccamActs.push({ code, phase, activite });
    cursor += 10;
  }

  return {
    lineNumber,
    rawLine,
    sector: "SMR",
    finess,
    versionFormat,
    numSejour,
    numSemaine: week.numSemaine,
    weekSortKey: week.weekSortKey,
    um,
    dateNaissance,
    sexe,
    dateEntree,
    modeEntree,
    provenance,
    dateSortie,
    modeSortie,
    destination,
    typeHospCode,
    typeHosp,
    presence: pres.presence,
    presenceDays: pres.presenceDays,
    monFriDays: pres.monFriDays,
    avq: avqParsed.avq,
    avqPhy: avqParsed.avqPhy,
    avqCog: avqParsed.avqCog,
    fppc,
    mmp,
    ae,
    das,
    csarActs,
    ccamActs,
    gme,
    gmt,
    codeErreurFg,
    postChir,
  };
}

/**
 * Sérialise un enregistrement RHS au format fixe SMR inspiré ATIH M0D (utilisé par le jeu d'exemple).
 */
export function serializeSmrFixedLine(r: {
  finess: string;
  versionFormat?: string;
  numSejour: string;
  numSemaine: string;
  um?: string;
  dateNaissanceIso: string;
  sexe: "1" | "2" | "";
  dateEntreeIso: string;
  modeEntree?: string;
  provenance?: string;
  dateSortieIso?: string;
  modeSortie?: string;
  destination?: string;
  typeHospCode: "1" | "2" | "3";
  presence: string;
  avq: string; // 6 car.
  fppc: string;
  mmp: string;
  ae?: string;
  das?: string[];
  csarActs?: RhsActCsar[];
  ccamActs?: RhsActCcam[];
  gme?: string;
  gmt?: string;
  codeErreurFg?: string;
  postChir?: boolean;
}): string {
  const das = r.das || [];
  const csar = r.csarActs || [];
  const ccam = r.ccamActs || [];

  const header =
    padRight(r.finess, 9) +
    padRight(r.versionFormat || "M0D", 3) +
    padRight(r.numSejour, 20) +
    padRight(r.numSemaine, 6) +
    padRight(r.um || "", 5) +
    isoToAtihDate(r.dateNaissanceIso) +
    padRight(r.sexe, 1) +
    isoToAtihDate(r.dateEntreeIso) +
    padRight(r.modeEntree || "8", 2) +
    padRight(r.provenance || "", 1) +
    isoToAtihDate(r.dateSortieIso || "") +
    padRight(r.modeSortie || "", 2) +
    padRight(r.destination || "", 1) +
    padRight(r.typeHospCode, 1) +
    padRight(r.presence, 7) +
    padRight(r.avq, 6) +
    padRight(r.fppc, 8) +
    padRight(r.mmp, 8) +
    padRight(r.ae || "", 8) +
    padNum(das.length, 2) +
    padNum(csar.length, 3) +
    padNum(ccam.length, 2) +
    padRight(r.gme || "", 8) +
    padRight(r.gmt || "", 4) +
    padRight(r.codeErreurFg || "", 3) +
    (r.postChir ? "1" : "0") +
    "     "; // réserve pos 136..140

  const dasZone = das.map((d) => padRight(d, 8)).join("");
  const csarZone = csar
    .map(
      (a) =>
        padRight(a.code, 7) +
        padRight(a.intervenant || "", 2) +
        padNum(Math.round(a.points * 10), 4) +
        padNum(a.count || 1, 2) +
        padRight(a.lieu || "1", 1),
    )
    .join("");
  const ccamZone = ccam
    .map((c) => padRight(c.code, 7) + padRight(c.phase || "0", 1) + padRight(c.activite || "1", 1) + " ")
    .join("");

  return header + dasZone + csarZone + ccamZone;
}

function splitDelimitedLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function normHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");
}

function findCol(headers: string[], candidates: string[]): number {
  const normed = headers.map(normHeader);
  for (const cand of candidates) {
    const idx = normed.findIndex((h) => h === cand || h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

function parseDelimitedRhs(lines: string[], sep: string, format: ParsedFileFormat): {
  records: RhsRecord[];
  headers: string[];
  warnings: string[];
} {
  const warnings: string[] = [];
  const headers = splitDelimitedLine(lines[0], sep);
  const col = {
    finess: findCol(headers, ["finess", "etanum"]),
    sejour: findCol(headers, ["numsejour", "sejour", "nas", "iep", "nosej", "idsejour"]),
    semaine: findCol(headers, ["numsemaine", "semaine", "week", "numsem"]),
    um: findCol(headers, ["um", "unitemedicale", "codeum"]),
    naissance: findCol(headers, ["datenaissance", "ddn", "naissance"]),
    sexe: findCol(headers, ["sexe", "sex"]),
    entree: findCol(headers, ["dateentree", "entree", "dentree"]),
    sortie: findCol(headers, ["datesortie", "sortie", "dsortie"]),
    modeEntree: findCol(headers, ["modeentree", "mentree"]),
    modeSortie: findCol(headers, ["modesortie", "msortie"]),
    typeHosp: findCol(headers, ["typehosp", "typehospitalisation", "modepec", "hosp"]),
    presence: findCol(headers, ["presence", "indicpres", "indpresence"]),
    avqPhy: findCol(headers, ["avqphy", "depphy", "physique"]),
    avqCog: findCol(headers, ["avqcog", "depcog", "cognitif"]),
    avq: findCol(headers, ["avq"]),
    fppc: findCol(headers, ["fppc", "finalite"]),
    mmp: findCol(headers, ["mmp", "morbidite"]),
    ae: findCol(headers, ["ae", "etiologie", "etiologique"]),
    das: findCol(headers, ["das", "diagsassoc"]),
    csar: findCol(headers, ["csarr", "csar", "actesrr"]),
    ccam: findCol(headers, ["ccam", "actesccam"]),
    gme: findCol(headers, ["gme"]),
    gmt: findCol(headers, ["gmt"]),
    erreur: findCol(headers, ["erreur", "codeerreur", "fgerr"]),
    postChir: findCol(headers, ["postchir", "chir"]),
  };

  if (col.sejour === -1) {
    warnings.push("Colonne « numéro de séjour » non détectée automatiquement ; les numéros de ligne seront utilisés si vide.");
  }

  const get = (row: string[], idx: number) => (idx >= 0 && idx < row.length ? row[idx].trim() : "");

  const records: RhsRecord[] = [];
  for (let i = 1; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const row = splitDelimitedLine(rawLine, sep);
    const numSejour = get(row, col.sejour) || `LIGNE-${i + 1}`;
    const week = normalizeWeekKey(get(row, col.semaine) || "012026");
    const typeRaw = get(row, col.typeHosp);
    const typeHosp = mapTypeHosp(typeRaw);
    const presRaw = get(row, col.presence);
    const pres =
      presRaw && /^[01]{7}$/.test(presRaw)
        ? countPresence(presRaw)
        : typeHosp === "HTP"
          ? { presence: "1000000", presenceDays: 1, monFriDays: 1 }
          : { presence: presRaw, presenceDays: 0, monFriDays: 0 };

    const avqRaw = get(row, col.avq);
    let avqParsed = parseAvqScores(avqRaw);
    if (avqParsed.avqPhy === null && col.avqPhy !== -1) {
      const p = parseInt(get(row, col.avqPhy), 10);
      if (p >= 4 && p <= 16) avqParsed = { ...avqParsed, avqPhy: p };
    }
    if (avqParsed.avqCog === null && col.avqCog !== -1) {
      const c = parseInt(get(row, col.avqCog), 10);
      if (c >= 2 && c <= 8) avqParsed = { ...avqParsed, avqCog: c };
    }

    const das = get(row, col.das)
      .split(/[\s,|/]+/)
      .map(cleanCimCode)
      .filter(Boolean);

    const csarActs: RhsActCsar[] = get(row, col.csar)
      .split(/[\s,|/]+/)
      .map((tok) => tok.trim().toUpperCase())
      .filter(Boolean)
      .map((tok) => {
        const [code, pts] = tok.split(":");
        return {
          code,
          intervenant: "",
          points: pts ? Number(pts.replace(",", ".")) || 0 : 0,
          count: 1,
        };
      });

    const ccamActs: RhsActCcam[] = get(row, col.ccam)
      .split(/[\s,|/]+/)
      .map((tok) => tok.trim().toUpperCase())
      .filter(Boolean)
      .map((tok) => ({ code: tok.slice(0, 7) }));

    const sexeRaw = get(row, col.sexe).toUpperCase();
    const sexe: "1" | "2" | "" =
      sexeRaw === "1" || sexeRaw === "H" || sexeRaw === "M"
        ? "1"
        : sexeRaw === "2" || sexeRaw === "F"
          ? "2"
          : "";

    const postChirRaw = get(row, col.postChir).toUpperCase();

    records.push({
      lineNumber: i + 1,
      rawLine,
      sector: "SMR",
      finess: get(row, col.finess),
      versionFormat: format,
      numSejour,
      numSemaine: week.numSemaine,
      weekSortKey: week.weekSortKey,
      um: get(row, col.um),
      dateNaissance: parseDateToIso(get(row, col.naissance)),
      sexe,
      dateEntree: parseDateToIso(get(row, col.entree)),
      modeEntree: get(row, col.modeEntree),
      provenance: "",
      dateSortie: parseDateToIso(get(row, col.sortie)),
      modeSortie: get(row, col.modeSortie),
      destination: "",
      typeHospCode: typeHosp === "HC" ? "1" : typeHosp === "HTP" ? "2" : typeHosp === "SEANCES" ? "3" : "",
      typeHosp,
      presence: pres.presence,
      presenceDays: pres.presenceDays,
      monFriDays: pres.monFriDays,
      avq: avqParsed.avq,
      avqPhy: avqParsed.avqPhy,
      avqCog: avqParsed.avqCog,
      fppc: cleanCimCode(get(row, col.fppc)),
      mmp: cleanCimCode(get(row, col.mmp)),
      ae: cleanCimCode(get(row, col.ae)),
      das,
      csarActs,
      ccamActs,
      gme: get(row, col.gme).toUpperCase(),
      gmt: get(row, col.gmt).toUpperCase(),
      codeErreurFg: get(row, col.erreur),
      postChir: postChirRaw === "1" || postChirRaw === "O" || postChirRaw === "OUI" || postChirRaw === "TRUE",
    });
  }

  return { records, headers, warnings };
}

/**
 * Détecte automatiquement le format (RHS SMR à largeur fixe vs CSV/TSV) et parse le fichier en local.
 */
export function parseRhsContent(rawText: string, fileName = "rhs.txt"): RhsParseResult {
  const cleaned = rawText.replace(/^\uFEFF/, "");
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.replace(/\r$/, ""))
    .filter((l) => l.trim().length > 0);

  const sampleRawLines = lines.slice(0, 3);
  if (lines.length === 0) {
    return {
      sector: "SMR",
      fileName,
      format: "SMR_RHS_FIXE",
      detectedVersion: "—",
      encodingHint: "UTF-8 / Latin-1",
      totalLines: 0,
      parsedLines: 0,
      malformedLines: 0,
      records: [],
      sampleRawLines: [],
      warnings: ["Le fichier est vide."],
    };
  }

  const first = lines[0];
  const lowerName = fileName.toLowerCase();
  const isDelimited =
    lowerName.endsWith(".csv") ||
    lowerName.endsWith(".tsv") ||
    ((first.match(/;/g) || []).length >= 3 && !/^.{9}M\d[A-Z0-9]/.test(first)) ||
    ((first.match(/\t/g) || []).length >= 3 && !/^.{9}M\d[A-Z0-9]/.test(first));

  if (isDelimited) {
    const tabCount = (first.match(/\t/g) || []).length;
    const semiCount = (first.match(/;/g) || []).length;
    const commaCount = (first.match(/,/g) || []).length;
    const sep = tabCount >= semiCount && tabCount >= commaCount ? "\t" : semiCount >= commaCount ? ";" : ",";
    const fmt: ParsedFileFormat = sep === "\t" ? "TSV" : "CSV";
    const { records, headers, warnings } = parseDelimitedRhs(lines, sep, fmt);
    return {
      sector: "SMR",
      fileName,
      format: fmt,
      detectedVersion: fmt === "TSV" ? "Export TSV" : "Export CSV",
      encodingHint: "Délimité",
      totalLines: Math.max(0, lines.length - 1),
      parsedLines: records.length,
      malformedLines: 0,
      records,
      sampleRawLines,
      csvHeaders: headers,
      warnings,
    };
  }

  const records = lines.map((line, idx) => parseSmrFixedLine(line, idx + 1));
  const malformedLines = records.filter((r) => Boolean(r.parseError)).length;
  const versionCounts = new Map<string, number>();
  for (const r of records) {
    if (r.versionFormat) {
      versionCounts.set(r.versionFormat, (versionCounts.get(r.versionFormat) || 0) + 1);
    }
  }
  let detectedVersion = "SMR fixe";
  let best = 0;
  for (const [v, c] of versionCounts.entries()) {
    if (c > best) {
      best = c;
      detectedVersion = v;
    }
  }

  const warnings: string[] = [];
  if (malformedLines > 0) {
    warnings.push(
      `${malformedLines} ligne(s) ne correspondent pas à la longueur minimale attendue (${SMR_FIXED_MIN_HEADER} car.). Vérifiez le format ou exportez en CSV.`,
    );
  }

  return {
    sector: "SMR",
    fileName,
    format: "SMR_RHS_FIXE",
    detectedVersion,
    encodingHint: "Largeur fixe ATIH",
    totalLines: lines.length,
    parsedLines: records.length - malformedLines,
    malformedLines,
    records,
    sampleRawLines,
    warnings,
  };
}
