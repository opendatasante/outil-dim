export type PmsiSector = "SMR" | "MCO" | "HAD" | "PSY";

export type HospType = "HC" | "HTP" | "SEANCES" | "INCONNU";

export type IssueSeverity = "critique" | "alerte" | "info";

export type ParsedFileFormat = "SMR_RHS_FIXE" | "CSV" | "TSV";

export interface RhsActCsar {
  code: string;
  intervenant: string;
  points: number;
  count: number;
  lieu?: string;
}

export interface RhsActCcam {
  code: string;
  phase?: string;
  activite?: string;
}

export interface RhsRecord {
  lineNumber: number;
  rawLine: string;
  parseError?: string;
  sector: PmsiSector;
  finess: string;
  versionFormat: string;
  numSejour: string;
  /** Format SSAAAA (ex: "042026") */
  numSemaine: string;
  weekSortKey: string; // "2026-W04"
  um: string;
  dateNaissance: string; // ISO YYYY-MM-DD ou ""
  sexe: "1" | "2" | "";
  dateEntree: string; // ISO YYYY-MM-DD ou ""
  modeEntree: string;
  provenance: string;
  dateSortie: string; // ISO YYYY-MM-DD ou ""
  modeSortie: string;
  destination: string;
  typeHospCode: string; // "1"=HC, "2"=HTP, "3"=Séances
  typeHosp: HospType;
  /** 7 caractères "0" ou "1" du lundi au dimanche */
  presence: string;
  presenceDays: number;
  monFriDays: number;
  /** 6 scores AVQ (1–4, 0 si non renseigné) */
  avq: {
    habillage: number;
    deplacement: number;
    alimentation: number;
    continence: number;
    comportement: number;
    relation: number;
  };
  avqPhy: number | null; // somme des 4 physiques (4..16)
  avqCog: number | null; // somme des 2 cognitifs (2..8)
  fppc: string;
  mmp: string;
  ae: string;
  das: string[];
  csarActs: RhsActCsar[];
  ccamActs: RhsActCcam[];
  /** Champs optionnels si RHS groupé */
  gme: string;
  gmt: string;
  codeErreurFg: string;
  postChir: boolean;
}

export interface RhsParseResult {
  sector: PmsiSector;
  fileName: string;
  format: ParsedFileFormat;
  detectedVersion: string;
  encodingHint: string;
  totalLines: number;
  parsedLines: number;
  malformedLines: number;
  records: RhsRecord[];
  sampleRawLines: string[];
  csvHeaders?: string[];
  warnings: string[];
}

export interface RhsIssue {
  id: string;
  ruleId: string;
  ruleLabel: string;
  severity: IssueSeverity;
  category: "Format" | "Exhaustivité" | "CIM-10 / Profil" | "Cohérence GME" | "Actes & AVQ" | "Valorisation";
  numSejour: string;
  numSemaine?: string;
  lineNumber?: number;
  code?: string;
  message: string;
  recommendation: string;
}

export interface RhsStay {
  numSejour: string;
  finess: string;
  um: string;
  typeHosp: HospType;
  mixedModes: boolean;
  entryDate: string;
  exitDate: string;
  inProgress: boolean;
  sexe: "1" | "2" | "";
  age: number | null;
  modeEntree: string;
  modeSortie: string;
  calendarDays: number;
  presenceDays: number;
  monFriDays: number;
  weekCount: number;
  weeks: string[];
  mmp: string;
  mmpChanges: boolean;
  ae: string;
  fppc: string;
  das: string[];
  csarCount: number;
  csarPointsTotal: number;
  csarPointsPerMonFriDay: number | null;
  ccamCount: number;
  ccamCodes: string[];
  avqPhyFirst: number | null;
  avqPhyLast: number | null;
  avqPhyDelta: number | null;
  avqCogFirst: number | null;
  avqCogLast: number | null;
  gme: string;
  gmt: string;
  cm: string;
  gn: string;
  gr: string;
  gl: string;
  gs: string;
  codeErreurFg: string;
  postChir: boolean;
  /** Vrai si le séjour HC comporte ≥ 2 GME distincts sur ses RHS hebdomadaires */
  gmeHeterogeneous?: boolean;
  distinctGmeCount?: number;
  gmeBreakdown?: { gme: string; count: number; weeks: string[] }[];
  /** Comparaison JP (présences) vs nuitées calendaires (sortie - entrée) pour séjours HC complets */
  jpMatchesNights?: boolean | null;
  expectedNights?: number | null;
  /** Actes CSAR(R) par jour ouvré (HC) ou par venue (HTP) */
  csarActsPerDay?: number | null;
  weeksWithoutCsarCount?: number;
  avqTotalFirst?: number | null;
  avqTotalLast?: number | null;
  records: RhsRecord[];
  issues: RhsIssue[];
  worstSeverity: IssueSeverity | "ok";
  estimatedDaf: number | null;
  estimatedOqn: number | null;
}

export interface CimCodeRef {
  code: string;
  displayCode: string;
  short: string;
  ssr: string; // profil 3 car. OOO, ONO, NOO, NNO, NNN...
  cm: string;
  cma: boolean;
  secIntent: boolean;
  usage: "" | "dagger" | "aster";
}

export interface GnThresholdRef {
  gn: string;
  label?: string;
  hc: {
    P: boolean;
    S: boolean;
    T: boolean;
    U: boolean;
    seuilSejSpe: number | null;
    seuilJourSpe: number | null;
    seuilSejGlob: number | null;
    seuilJourGlob: number | null;
    commentaire?: string;
  } | null;
  hdj: {
    H: boolean;
    I: boolean;
    J: boolean;
    K: boolean;
    L: boolean;
    seuilHaut: number | null;
    seuilBas: number | null;
  } | null;
}

export interface RhsCodeRefMap {
  cim: Record<string, CimCodeRef>;
  cmaCcam: Record<string, string>; // code7 -> label
  ccamLabels?: Record<string, string>; // code7 -> libellé officiel CCAM 2026
  gnThresholds?: Record<string, GnThresholdRef>;
}

export interface DmsStats {
  count: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  p90: number;
  p25?: number;
  p75?: number;
}

export interface DistributionRow {
  key: string;
  label: string;
  count: number;
  pct: number;
  days?: number;
  meanDms?: number;
}

export interface WeeklyActivityPoint {
  weekKey: string;
  label: string;
  rhsCount: number;
  presenceDays: number;
  hcDays: number;
  htpDays: number;
}

export interface WeekdayStat {
  dayIndex: number; // 0 = lundi ... 6 = dimanche
  label: string;
  short: string;
  isWeekend: boolean;
  hcEntries: number;
  hcExits: number;
  htpVenues: number;
}

export type AvqItemKey =
  | "habillage"
  | "deplacement"
  | "alimentation"
  | "continence"
  | "comportement"
  | "relation";

export interface AvqItemDistribution {
  key: AvqItemKey;
  label: string;
  group: "physique" | "cognitif";
  total: number;
  counts: [number, number, number, number]; // scores 1, 2, 3, 4
  pcts: [number, number, number, number];
}

export interface AvqBreakdownSummary {
  items: AvqItemDistribution[];
  evaluatedStays: number;
  improved: number;
  stable: number;
  worsened: number;
}

export interface DiagRankRow {
  code: string;
  displayCode: string;
  short?: string;
  rhsCount: number;
  stayCount: number;
  pctRhs: number;
}

export interface DiagTopSummary {
  mmp: DiagRankRow[];
  ae: DiagRankRow[];
  das: DiagRankRow[];
}

export interface RuleSummaryRow {
  ruleId: string;
  label: string;
  category: RhsIssue["category"];
  severity: IssueSeverity;
  count: number;
  stayCount: number;
  description: string;
}

export interface RhsDashboardSummary {
  totalRhs: number;
  totalStays: number;
  hcStays: number;
  htpStays: number;
  seancesStays: number;
  inProgressStays: number;
  completedStaysCount?: number;
  totalPresenceDays: number;
  totalMonFriDays: number;
  dms: {
    overall: DmsStats;
    hc: DmsStats;
    htp: DmsStats;
  };
  dmsHistogram: { label: string; hc: number; htp: number; total: number }[];
  avgAge: number | null;
  femalePct: number | null;
  malePct: number | null;
  avgAvqPhy: number | null;
  avgAvqCog: number | null;
  avgDasPerRhs: number;
  totalCsarActs: number;
  totalCcamActs: number;
  avgCsarActsPerStay: number;
  avgCsarPointsPerMonFriDay: number | null;
  cmDistribution: DistributionRow[];
  gnDistribution: DistributionRow[];
  grDistribution: DistributionRow[];
  glDistribution: DistributionRow[];
  gsDistribution: DistributionRow[];
  gmeDistribution?: DistributionRow[];
  weeklyActivity: WeeklyActivityPoint[];
  hasGmeData: boolean;
  hasGmtData: boolean;
  valorisation: {
    pricedStays: number;
    totalDaf: number;
    totalOqn: number;
  } | null;
  /** Indicateurs avancés inspirés du pilotage SMR (optionnels pour compatibilité rétroactive) */
  heterogeneousGmeCount?: number;
  entriesCount?: number;
  exitsCount?: number;
  jpMismatchCount?: number;
  hdjWeekendRhsCount?: number;
  weeksWithoutCsarCount?: number;
  weeksWithoutCsarPct?: number | null;
  avgCsarActsPerDay?: number | null;
  avgCsarActsPerHtpVenue?: number | null;
  intensityHcDistribution?: DistributionRow[];
  intensityHtpDistribution?: DistributionRow[];
  weekdayActivity?: WeekdayStat[];
  avqBreakdown?: AvqBreakdownSummary;
  diagTop?: DiagTopSummary;
  rhsVersions?: { version: string; count: number }[];
  quality: {
    cleanStays: number;
    infoOnlyStays: number;
    alertOnlyStays: number;
    criticalStays: number;
    totalIssues: number;
    criticalCount: number;
    alertCount: number;
    infoCount: number;
    byRule: RuleSummaryRow[];
  };
  stays: RhsStay[];
  issues: RhsIssue[];
}
